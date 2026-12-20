// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  counts: vi.fn(),
  scope: vi.fn(),
}))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: { getInboxCounts: mocks.counts },
  resolveMemberInboxScope: mocks.scope,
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
  const scope = {
    isFullAccess: true,
    allowedInboxIds: null,
    onlyAssignedToUserId: null,
    allowedTeamIds: [],
    canViewContactPii: true,
  }
  mocks.scope.mockReturnValue(scope)
  mocks.access.mockResolvedValue({
    user: { id: "42" },
    targetWorkspaceMember: { role: "owner" },
  })
  mocks.counts.mockResolvedValue({ all: 0 })
  expect(await getConversationCounts("10")).toEqual({ all: 0 })
  expect(mocks.access).toHaveBeenCalledWith("10")
  expect(mocks.counts).toHaveBeenCalledWith({
    workspaceId: "10",
    userId: "42",
    scope,
  })
})
test("does not read counts when workspace authorization fails", async () => {
  mocks.access.mockRejectedValue(new Error("Forbidden"))
  await expect(getConversationCounts("11")).rejects.toThrow("Forbidden")
  expect(mocks.counts).not.toHaveBeenCalled()
})
