import { beforeEach, describe, expect, test, vi } from "vitest"

const { findManyQuery, assertAccess } = vi.hoisted(() => ({
  findManyQuery: vi.fn(),
  assertAccess: vi.fn(),
}))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: { findManyQuery },
}))
vi.mock("@chatbotx.io/business/errors", () => ({ notFoundException: vi.fn() }))
vi.mock("@chatbotx.io/database/client", () => ({ sql: vi.fn() }))
vi.mock("@chatbotx.io/database/queries", () => ({
  applyContactFilter: vi.fn(),
}))
vi.mock("@chatbotx.io/database/repositories", () => ({
  createMessageRepository: vi
    .fn()
    .mockResolvedValue({ findLastByConversation: vi.fn() }),
}))
vi.mock("@/lib/auth/utils", () => ({
  assertCurrentUserCanAccessChatbot: assertAccess,
}))

const { listConversations } = await import(
  "../src/features/conversations/queries/list-conversations.query"
)

describe("conversation inbox query filters", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    assertAccess.mockResolvedValue({ user: { id: "42" } })
    findManyQuery.mockResolvedValue([])
  })

  test.each([
    [{ channel: "omnichannel" }, undefined],
    [
      { channel: "messenger", inboxId: "123" },
      { channel: "messenger", inboxId: "123" },
    ],
    [{ inboxId: "123" }, { inboxId: "123" }],
    [{ channel: "omnichannel", inboxId: "123" }, { inboxId: "123" }],
  ] as const)("builds relation filters for %j", async (filters, expected) => {
    await listConversations({ workspaceId: "1", ...filters })
    expect(assertAccess).toHaveBeenCalledWith("1")
    const where = findManyQuery.mock.calls[0][0].where
    expect(where.workspaceId).toBe("1")
    expect(where.contactInboxes).toEqual(expected)
    if (!expected) {
      expect(where).not.toHaveProperty("contactInboxes")
    }
  })
})

test.each([
  ["mine", "42", undefined],
  ["unassigned", { isNull: true }, { isNull: true }],
  ["all", undefined, undefined],
])("normalizes assignee filter %s within authorized workspace", async (assignedId, assignedUserId, assignedInboxTeamId) => {
  assertAccess.mockResolvedValue({ user: { id: "42" } })
  findManyQuery.mockResolvedValue([])
  await listConversations({
    workspaceId: "1",
    assignedId: assignedId as string,
  })
  expect(findManyQuery.mock.lastCall?.[0].where).toMatchObject({
    workspaceId: "1",
  })
  expect(findManyQuery.mock.lastCall?.[0].where.assignedUserId).toEqual(
    assignedUserId,
  )
  expect(findManyQuery.mock.lastCall?.[0].where.assignedInboxTeamId).toEqual(
    assignedInboxTeamId,
  )
})
