import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  onMessage: (_event: { data: string }) => undefined,
  update: vi.fn(),
  updates: vi.fn(),
  find: vi.fn(),
}))
vi.mock("partysocket/react", () => ({
  default: (options: { onMessage: typeof mocks.onMessage }) => {
    mocks.onMessage = options.onMessage
  },
}))
vi.mock("@/hooks/routing", () => ({ useWorkspaceId: () => "1" }))
vi.mock("@/features/tenant", () => ({
  useTenantSettings: () => ({ wsUrl: "localhost" }),
}))
vi.mock("@/lib/auth/auth-client", () => ({ authClient: {} }))
vi.mock("@/lib/orpc/orpc", () => ({
  client: {
    conversationsAPI: { findConversationAuthenticatedAPI: mocks.find },
  },
}))
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (select: (s: unknown) => unknown) =>
    select({
      updateConversation: mocks.update,
      updateConversations: mocks.updates,
    }),
}))
const { ChatRealtime } = await import("../src/features/chat/chat-realtime")
test("assignment events immediately update IDs and stale detail responses cannot overwrite later assignment", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const container = document.createElement("div")
  const root = createRoot(container)
  let resolveFirst: (value: unknown) => void = () => undefined
  mocks.find
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve
        }),
    )
    .mockResolvedValueOnce({
      data: {
        assignedUserId: "5",
        assignedInboxTeamId: null,
        assignedUser: { name: "New Agent" },
        assignedInboxTeam: null,
      },
    })
  try {
    await act(async () => root.render(<ChatRealtime />))
    mocks.onMessage({
      data: JSON.stringify({
        eventType: "conversationAssigned",
        data: {
          conversationIds: ["10"],
          assignedUserId: "4",
          assignedInboxTeamId: null,
        },
      }),
    })
    mocks.onMessage({
      data: JSON.stringify({
        eventType: "conversationAssigned",
        data: {
          conversationIds: ["10"],
          assignedUserId: "5",
          assignedInboxTeamId: null,
        },
      }),
    })
    await Promise.resolve()
    resolveFirst({
      data: { assignedUserId: "4", assignedUser: { name: "Old Agent" } },
    })
    await Promise.resolve()
    expect(mocks.updates).toHaveBeenLastCalledWith(["10"], {
      assignedUserId: "5",
      assignedInboxTeamId: null,
      assignedUser: null,
      assignedInboxTeam: null,
    })
    expect(mocks.find).toHaveBeenCalledWith({ id: "10", workspaceId: "1" })
    expect(mocks.update).toHaveBeenCalledTimes(1)
    expect(mocks.update).toHaveBeenCalledWith(
      "10",
      expect.objectContaining({
        assignedUserId: "5",
        assignedUser: { name: "New Agent" },
      }),
    )
  } finally {
    await act(async () => root.unmount())
  }
})
