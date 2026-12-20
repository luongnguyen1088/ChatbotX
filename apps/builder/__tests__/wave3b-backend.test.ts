// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  scope: vi.fn(),
  preview: vi.fn(),
  create: vi.fn(),
  createRule: vi.fn(),
  rules: vi.fn(),
  update: vi.fn(),
  toggle: vi.fn(),
  remove: vi.fn(),
  deliveries: vi.fn(),
  broadcasts: vi.fn(),
  add: vi.fn(),
}))
vi.mock("@chatbotx.io/business", () => ({
  previewQuickBroadcastAudience: mocks.preview,
  createQuickBroadcast: mocks.create,
  createTagFollowupRule: mocks.createRule,
  listTagFollowupRules: mocks.rules,
  updateTagFollowupRule: mocks.update,
  toggleTagFollowupRule: mocks.toggle,
  deleteTagFollowupRule: mocks.remove,
  listTagFollowupDeliveries: mocks.deliveries,
  listQuickBroadcasts: mocks.broadcasts,
}))
vi.mock("@/features/conversations/queries/member-inbox-scope", () => ({
  getCurrentMemberInboxScope: mocks.scope,
}))
vi.mock("@chatbotx.io/worker-config", () => ({
  ScheduleJobData: { processQuickBroadcast: "processQuickBroadcast" },
  scheduleQueue: { add: mocks.add },
}))
vi.mock("@/lib/safe-action", async () => {
  const { createSafeActionClient } = await import("next-safe-action")
  return {
    workspaceActionClient: createSafeActionClient({
      handleServerError: (error) => error.message,
    }),
  }
})

import { listQuickBroadcastsAction } from "../src/features/quick-broadcast/actions/list-quick-broadcasts.action"
import { previewQuickBroadcastAction } from "../src/features/quick-broadcast/actions/preview-quick-broadcast.action"
import { sendQuickBroadcastAction } from "../src/features/quick-broadcast/actions/send-quick-broadcast.action"
import { createFollowupRuleAction } from "../src/features/tag-followups/actions/create-followup-rule.action"
import { deleteFollowupRuleAction } from "../src/features/tag-followups/actions/delete-followup-rule.action"
import { listFollowupDeliveriesAction } from "../src/features/tag-followups/actions/list-followup-deliveries.action"
import { toggleFollowupRuleAction } from "../src/features/tag-followups/actions/toggle-followup-rule.action"
import { updateFollowupRuleAction } from "../src/features/tag-followups/actions/update-followup-rule.action"

const audience = { inboxIds: ["10"], includeTagIds: [], excludeTagIds: [] }
const rule = {
  name: "Quote",
  tagId: "30",
  inboxIds: ["10"],
  delayMinutes: 360,
  messageText: "Hi {{contact.name}}",
  stopOnOrder: true,
  enabled: true,
}
const campaign = {
  ...audience,
  name: "Campaign",
  messageText: "Hello",
  imageUrls: [],
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.scope.mockResolvedValue({
    scope: { allowedInboxIds: ["10"] },
    user: { id: "9" },
  })
  mocks.preview.mockResolvedValue({
    totalCount: 2,
    inboxBreakdown: [],
    sampleContacts: [],
  })
  mocks.create.mockResolvedValue({ id: "100" })
  mocks.createRule.mockResolvedValue({ id: "40" })
  mocks.rules.mockResolvedValue([{ id: "40", inboxIds: ["10"] }])
  mocks.update.mockResolvedValue({ id: "40" })
  mocks.toggle.mockResolvedValue({ id: "40" })
  mocks.remove.mockResolvedValue([{ id: "40" }])
  mocks.add.mockResolvedValue({ id: "job" })
})
describe("quick broadcast boundaries", () => {
  test("passes restricted inbox scope to audience preview", async () => {
    const result = await previewQuickBroadcastAction("1", audience)
    expect(result?.data?.totalCount).toBe(2)
    expect(mocks.preview).toHaveBeenCalledWith({
      ...audience,
      workspaceId: "1",
      allowedInboxIds: ["10"],
    })
  })
  test("creates within scope and enqueues the initial job after creation", async () => {
    await sendQuickBroadcastAction("1", campaign)
    expect(mocks.create).toHaveBeenCalledWith({
      ...campaign,
      workspaceId: "1",
      createdByUserId: "9",
      allowedInboxIds: ["10"],
    })
    expect(mocks.add).toHaveBeenCalledWith(
      "processQuickBroadcast",
      { type: "processQuickBroadcast", data: { quickBroadcastId: "100" } },
      { jobId: "quick-broadcast-100-init" },
    )
    expect(mocks.create.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.add.mock.invocationCallOrder[0] ?? 0,
    )
  })
  test("does not enqueue if creation fails", async () => {
    mocks.create.mockRejectedValue(new Error("Denied"))
    expect((await sendQuickBroadcastAction("1", campaign))?.serverError).toBe(
      "Denied",
    )
    expect(mocks.add).not.toHaveBeenCalled()
  })
  test("rejects blank messages and more than four images before creation", async () => {
    expect(
      (await sendQuickBroadcastAction("1", { ...campaign, messageText: " " }))
        ?.validationErrors,
    ).toBeDefined()
    expect(
      (
        await sendQuickBroadcastAction("1", {
          ...campaign,
          imageUrls: new Array(5).fill("https://example.com/image.png"),
        })
      )?.validationErrors,
    ).toBeDefined()
    expect(mocks.create).not.toHaveBeenCalled()
  })
  test("does not expose history targeting another inbox", async () => {
    mocks.broadcasts.mockResolvedValue([
      { id: "1", inboxIds: ["10"] },
      { id: "2", inboxIds: ["11"] },
      { id: "3", inboxIds: [] },
    ])
    expect((await listQuickBroadcastsAction("1"))?.data).toEqual([
      { id: "1", inboxIds: ["10"] },
    ])
  })
  test("stops before services when workspace access is denied", async () => {
    mocks.scope.mockRejectedValue(new Error("Forbidden"))
    expect(
      (await previewQuickBroadcastAction("1", audience))?.serverError,
    ).toBe("Forbidden")
    expect(mocks.preview).not.toHaveBeenCalled()
  })
})
describe("follow-up inbox scope", () => {
  test.each([
    undefined,
    [],
    ["11"],
    ["10", "11"],
  ])("rejects unrestricted or unauthorized targeting: %j", async (inboxIds) => {
    expect(
      (await createFollowupRuleAction("1", { ...rule, inboxIds }))?.serverError,
    ).toBe("Inbox access denied")
    expect(mocks.createRule).not.toHaveBeenCalled()
  })
  test("allows a restricted member to create within the permitted inbox", async () => {
    expect((await createFollowupRuleAction("1", rule))?.data).toEqual({
      id: "40",
    })
    expect(mocks.createRule).toHaveBeenCalledWith({ ...rule, workspaceId: "1" })
  })
  test("allows an owner to create an unrestricted rule", async () => {
    mocks.scope.mockResolvedValue({
      scope: { allowedInboxIds: null },
      user: { id: "9" },
    })
    expect(
      (await createFollowupRuleAction("1", { ...rule, inboxIds: [] }))?.data,
    ).toBeDefined()
  })
  test.each([
    29, 1381, 120.5,
  ])("validates delay bounds: %s", async (delayMinutes) => {
    expect(
      (await createFollowupRuleAction("1", { ...rule, delayMinutes }))
        ?.validationErrors,
    ).toBeDefined()
    expect(mocks.createRule).not.toHaveBeenCalled()
  })
  test("prevents updating another inbox rule into one's own scope", async () => {
    mocks.rules.mockResolvedValue([{ id: "40", inboxIds: ["11"] }])
    expect(
      (await updateFollowupRuleAction("1", { ...rule, id: "40" }))?.serverError,
    ).toBe("Inbox access denied")
    expect(mocks.update).not.toHaveBeenCalled()
  })
  test("prevents changing an accessible rule to unrestricted targeting", async () => {
    expect(
      (await updateFollowupRuleAction("1", { ...rule, id: "40", inboxIds: [] }))
        ?.serverError,
    ).toBe("Inbox access denied")
    expect(mocks.update).not.toHaveBeenCalled()
  })
  test("prevents toggling and deleting an unrestricted rule", async () => {
    mocks.rules.mockResolvedValue([{ id: "40", inboxIds: [] }])
    expect(
      (await toggleFollowupRuleAction("1", { id: "40", enabled: false }))
        ?.serverError,
    ).toBe("Inbox access denied")
    expect(
      (await deleteFollowupRuleAction("1", { id: "40" }))?.serverError,
    ).toBe("Inbox access denied")
    expect(mocks.toggle).not.toHaveBeenCalled()
    expect(mocks.remove).not.toHaveBeenCalled()
  })
  test("filters deliveries using visible rules", async () => {
    mocks.deliveries.mockResolvedValue([
      { id: "1", ruleId: "40" },
      { id: "2", ruleId: "41" },
    ])
    expect((await listFollowupDeliveriesAction("1"))?.data).toEqual([
      { id: "1", ruleId: "40" },
    ])
  })
})
