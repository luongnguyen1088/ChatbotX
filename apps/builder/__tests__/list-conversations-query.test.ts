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
