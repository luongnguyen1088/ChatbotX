// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest"
import { bulkUpdateConversationsAction } from "../src/features/conversations/actions/bulk-update-conversations.action"

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  assign: vi.fn(),
  archive: vi.fn(),
  read: vi.fn(),
  members: vi.fn(),
  tag: vi.fn(),
  attach: vi.fn(),
  detach: vi.fn(),
  findTag: vi.fn(),
}))
vi.mock("@/lib/safe-action", () => ({
  workspaceActionClient: {
    bindArgsSchemas: () => ({
      inputSchema: () => ({ action: (handler: unknown) => handler }),
    }),
  },
}))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: {
    findManyByIds: mocks.find,
    updateAssignment: mocks.assign,
    updateArchived: mocks.archive,
    updateReadStatus: mocks.read,
  },
  workspaceMemberService: { listByWorkspaceId: mocks.members },
  ensureInboxTag: mocks.tag,
  findInboxTagByName: mocks.findTag,
  tagService: {
    attachToContact: mocks.attach,
    detachFromContact: mocks.detach,
    findByKey: mocks.findTag,
  },
}))
vi.mock("@chatbotx.io/business/errors", () => ({
  ChatbotXException: class extends Error {},
}))

const invoke = bulkUpdateConversationsAction as unknown as (props: {
  bindArgsParsedInputs: string[]
  parsedInput: {
    conversationIds: string[]
    action: string
    assignedUserId?: string | null
    tagName?: string
  }
  ctx: { user: { id: string } }
}) => Promise<{ updatedCount: number }>
const run = (input: {
  action: string
  assignedUserId?: string | null
  tagName?: string
}) =>
  invoke({
    bindArgsParsedInputs: ["10"],
    parsedInput: { conversationIds: ["1", "2", "2"], ...input },
    ctx: { user: { id: "100" } },
  })
beforeEach(() => {
  mocks.find.mockResolvedValue([{ id: "1", contactId: "contact" }])
  mocks.members.mockResolvedValue([{ userId: "100" }])
  mocks.tag.mockResolvedValue({ id: "tag" })
  mocks.findTag.mockResolvedValue({ id: "tag" })
})

test("reads only requested workspace rows and archives only returned IDs", async () => {
  expect(await run({ action: "archive" })).toEqual({ updatedCount: 1 })
  expect(mocks.find).toHaveBeenCalledWith({
    workspaceId: "10",
    ids: ["1", "2"],
  })
  expect(mocks.archive).toHaveBeenCalledWith(
    expect.objectContaining({
      workspaceId: "10",
      conversations: [{ id: "1", contactId: "contact" }],
    }),
  )
})
test("no matching workspace rows causes no writes", async () => {
  mocks.find.mockResolvedValue([])
  expect(await run({ action: "archive" })).toEqual({ updatedCount: 0 })
  expect(mocks.archive).not.toHaveBeenCalled()
})
test("rejects assignees from other workspaces", async () => {
  await expect(
    run({ action: "assign", assignedUserId: "outsider" }),
  ).rejects.toThrow("Assignee must belong to workspace")
  expect(mocks.assign).not.toHaveBeenCalled()
})
test("permits unassignment and carries workspace and actor through service", async () => {
  await run({ action: "assign", assignedUserId: null })
  expect(mocks.assign).toHaveBeenCalledWith(
    expect.objectContaining({
      workspaceId: "10",
      assignedUserId: null,
      assignedBy: "100",
    }),
  )
})
test.each([
  "mark_read",
  "mark_unread",
])("%s updates scoped IDs only", async (action) => {
  await run({ action })
  expect(mocks.read).toHaveBeenCalledWith({
    workspaceId: "10",
    id: "1",
    agentLastReadAt: action === "mark_read" ? expect.any(Date) : null,
  })
})
test.each([
  "add_tag",
  "remove_tag",
])("%s deduplicates contacts and scopes tag application", async (action) => {
  mocks.find.mockResolvedValue([
    { id: "1", contactId: "contact" },
    { id: "2", contactId: "contact" },
  ])
  await run({ action, tagName: "Paid" })
  const write = action === "add_tag" ? mocks.attach : mocks.detach
  expect(write).toHaveBeenCalledExactlyOnceWith({
    workspaceId: "10",
    contactId: "contact",
    tagIds: ["tag"],
  })
})
