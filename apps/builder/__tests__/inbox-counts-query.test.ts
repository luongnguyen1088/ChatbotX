// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({ access: vi.fn(), counts: vi.fn() }))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: { getInboxCounts: mocks.counts },
}))
vi.mock("@/lib/auth/utils", () => ({
  assertCurrentUserCanAccessChatbot: mocks.access,
}))
const { getConversationCounts } = await import(
  "../src/features/conversations/queries/get-conversation-counts.query"
)
beforeEach(() => {
  vi.clearAllMocks()
})
test("authorizes the requested workspace and uses the authenticated user's ID", async () => {
  mocks.access.mockResolvedValue({ user: { id: "42" } })
  mocks.counts.mockResolvedValue({ all: 0 })
  expect(await getConversationCounts("10")).toEqual({ all: 0 })
  expect(mocks.access).toHaveBeenCalledWith("10")
  expect(mocks.counts).toHaveBeenCalledWith({ workspaceId: "10", userId: "42" })
})
test("does not read counts when workspace authorization fails", async () => {
  mocks.access.mockRejectedValue(new Error("Forbidden"))
  await expect(getConversationCounts("11")).rejects.toThrow("Forbidden")
  expect(mocks.counts).not.toHaveBeenCalled()
})
