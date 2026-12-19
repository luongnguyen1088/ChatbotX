import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  onMessage: (_event: { data: string }) => undefined,
  presence: vi.fn(),
  heartbeat: vi.fn(async () => ({ data: { success: true } })),
  socketSend: vi.fn(),
  activeId: "10",
  update: vi.fn(),
  updates: vi.fn(),
  find: vi.fn(),
}))
vi.mock("partysocket/react", () => ({
  default: (options: { onMessage: typeof mocks.onMessage }) => {
    mocks.onMessage = options.onMessage
    return { readyState: 1, send: mocks.socketSend }
  },
}))
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}))
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))
vi.mock("@/hooks/routing", () => ({ useWorkspaceId: () => "1" }))
vi.mock("@/features/tenant", () => ({
  useTenantSettings: () => ({ wsUrl: "localhost" }),
}))
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "3", name: "Me" } } }),
  },
}))
vi.mock("@/lib/orpc/orpc", () => ({
  client: {
    conversationsAPI: { findConversationAuthenticatedAPI: mocks.find },
  },
}))
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (select: (s: unknown) => unknown) =>
    select({
      conversations: [],
      setActiveConversationId: vi.fn(),
      activeConversationId: mocks.activeId,
      setPresence: mocks.presence,
      updateConversation: mocks.update,
      updateConversations: mocks.updates,
    }),
}))
vi.mock("../src/features/chat/actions/presence-heartbeat.action", () => ({
  heartbeatInboxPresenceAction: mocks.heartbeat,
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

test("presence updates viewers, sends active view changes and heartbeats only while visible", async () => {
  vi.useFakeTimers()
  const container = document.createElement("div")
  const root = createRoot(container)
  let visible = "visible"
  const descriptor = Object.getOwnPropertyDescriptor(
    document,
    "visibilityState",
  )
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visible,
  })
  mocks.heartbeat.mockClear()
  mocks.socketSend.mockClear()
  try {
    await act(async () => root.render(<ChatRealtime />))
    expect(JSON.parse(mocks.socketSend.mock.calls.at(-1)?.[0])).toEqual({
      type: "presence:view",
      conversationId: "10",
      name: "Me",
    })
    expect(mocks.heartbeat).toHaveBeenCalledWith("1")
    const payload = {
      onlineUserIds: ["3"],
      viewersByConversation: { "10": [{ userId: "3", name: "Me" }] },
    }
    mocks.onMessage({
      data: JSON.stringify({ eventType: "presence:updated", data: payload }),
    })
    expect(mocks.presence).toHaveBeenCalledWith(payload)
    mocks.activeId = "11"
    await act(async () => root.render(<ChatRealtime />))
    expect(
      JSON.parse(mocks.socketSend.mock.calls.at(-1)?.[0]).conversationId,
    ).toBe("11")
    visible = "hidden"
    await act(async () => vi.advanceTimersByTimeAsync(30_000))
    expect(mocks.heartbeat).toHaveBeenCalledTimes(1)
    visible = "visible"
    await act(async () => document.dispatchEvent(new Event("visibilitychange")))
    expect(mocks.heartbeat).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => root.unmount())
    if (descriptor) {
      Object.defineProperty(document, "visibilityState", descriptor)
    } else {
      Reflect.deleteProperty(document, "visibilityState")
    }
    vi.useRealTimers()
  }
})
