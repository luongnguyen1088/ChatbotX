import { beforeEach, describe, expect, test, vi } from "vitest"

const { mockFindConversationAuthenticatedAPI, mockKyPost } = vi.hoisted(() => ({
  mockFindConversationAuthenticatedAPI: vi.fn(),
  mockKyPost: vi.fn(),
}))

vi.mock("@/lib/orpc/orpc", () => ({
  client: {
    conversationsAPI: {
      findConversationAuthenticatedAPI: mockFindConversationAuthenticatedAPI,
    },
  },
}))

vi.mock("ky", () => ({
  default: {
    post: mockKyPost,
  },
}))

const { createChatStore } = await import(
  "../src/features/chat/store/chat-store"
)

type TestConversation = {
  id: string
  workspaceId: string
  contactId: string
  messages: unknown[]
  contactInboxes?: { inboxId: string; channel: string }[]
  lastActivityAt: Date | null
  agentLastReadAt?: Date
}

type TestMessage = {
  id: string
  workspaceId: string
  conversationId: string
  createdAt: Date
  messageType: string
}

const makeConversation = (id: string, lastActivityAt: Date) =>
  ({
    id,
    workspaceId: "ws-1",
    contactId: `contact-${id}`,
    messages: [],
    lastActivityAt,
  }) as TestConversation

const makeMessage = (conversationId: string, createdAt: Date) =>
  ({
    id: `msg-${conversationId}`,
    workspaceId: "ws-1",
    conversationId,
    createdAt,
    messageType: "incoming",
  }) as TestMessage

describe("chat store conversation updates", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test("loadMoreConversations appends only conversations not already present", async () => {
    const store = createChatStore()
    const existing = makeConversation(
      "conv-1",
      new Date("2026-01-01T00:00:00Z"),
    )
    const duplicate = {
      ...existing,
      messages: [{ id: "fresh-message" }],
    }
    const next = makeConversation("conv-2", new Date("2026-01-01T01:00:00Z"))
    store.setState({
      conversations: [existing] as never,
      nextCursorConversation: "cursor-1",
    })
    mockKyPost.mockReturnValue({
      json: vi.fn().mockResolvedValue({
        data: [duplicate, next],
        nextCursor: null,
      }),
    })

    await store.getState().loadMoreConversations("ws-1")

    expect(store.getState().conversations.map((c) => c.id)).toEqual([
      "conv-1",
      "conv-2",
    ])
    expect(store.getState().conversations[0]).toBe(existing)
  })

  test("loadMoreConversations resets loading state on failure so subsequent filter fetches run", async () => {
    const store = createChatStore()
    mockKyPost.mockReturnValueOnce({
      json: vi.fn().mockRejectedValue(new Error("network failed")),
    })

    await store.getState().loadMoreConversations("ws-1")
    expect(store.getState().isLoadingConversation).toBe(false)
    expect(store.getState().isFirstLoadConversation).toBe(false)

    const recovered = makeConversation(
      "conv-ok",
      new Date("2026-01-03T00:00:00Z"),
    )
    mockKyPost.mockReturnValueOnce({
      json: vi.fn().mockResolvedValue({ data: [recovered], nextCursor: null }),
    })

    await store.getState().loadMoreConversations("ws-1")
    expect(store.getState().conversations.map((c) => c.id)).toEqual(["conv-ok"])
  })

  test("loadMoreConversations ignores stale responses after resetState", async () => {
    const store = createChatStore()
    let resolveStale!: (value: { data: unknown[]; nextCursor: null }) => void
    mockKyPost.mockReturnValueOnce({
      json: () =>
        new Promise((resolve) => {
          resolveStale = resolve
        }),
    })

    const stalePromise = store.getState().loadMoreConversations("ws-1")
    store.getState().resetState()

    const fresh = makeConversation(
      "conv-fresh",
      new Date("2026-01-04T00:00:00Z"),
    )
    mockKyPost.mockReturnValueOnce({
      json: vi.fn().mockResolvedValue({ data: [fresh], nextCursor: null }),
    })
    await store.getState().loadMoreConversations("ws-1")

    resolveStale({
      data: [makeConversation("conv-stale", new Date("2026-01-01T00:00:00Z"))],
      nextCursor: null,
    })
    await stalePromise

    expect(store.getState().conversations.map((c) => c.id)).toEqual([
      "conv-fresh",
    ])
  })

  test("updateConversationViaMessage moves an existing conversation to the top and refreshes lastActivityAt", async () => {
    const store = createChatStore()
    const oldFirst = makeConversation(
      "conv-1",
      new Date("2026-01-01T00:00:00Z"),
    )
    const target = makeConversation("conv-2", new Date("2026-01-01T01:00:00Z"))
    const originalList = [oldFirst, target]
    store.setState({ conversations: originalList as never })

    const message = makeMessage("conv-2", new Date("2026-01-02T00:00:00Z"))
    await store.getState().updateConversationViaMessage(message as never)

    const conversations = store.getState().conversations
    expect(conversations).not.toBe(originalList)
    expect(conversations.map((c) => c.id)).toEqual(["conv-2", "conv-1"])
    expect(conversations[0].messages).toEqual([message])
    expect(conversations[0].lastActivityAt).toBe(message.createdAt)
    expect(conversations[1]).toBe(oldFirst)
  })

  test("updateConversationViaMessage fetches and prepends a missing conversation", async () => {
    const store = createChatStore()
    const existing = makeConversation(
      "conv-1",
      new Date("2026-01-01T00:00:00Z"),
    )
    const fetched = makeConversation(
      "conv-new",
      new Date("2026-01-01T02:00:00Z"),
    )
    store.setState({ conversations: [existing] as never })
    mockFindConversationAuthenticatedAPI.mockResolvedValue({ data: fetched })

    const message = makeMessage("conv-new", new Date("2026-01-02T00:00:00Z"))
    await store.getState().updateConversationViaMessage(message as never)

    expect(mockFindConversationAuthenticatedAPI).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      id: "conv-new",
    })
    expect(store.getState().conversations).toEqual([
      { ...fetched, messages: [message] },
      existing,
    ])
  })

  test("updateConversation merges partial data without touching other conversations", () => {
    const store = createChatStore()
    const first = makeConversation("conv-1", new Date("2026-01-01T00:00:00Z"))
    const second = makeConversation("conv-2", new Date("2026-01-01T01:00:00Z"))
    store.setState({ conversations: [first, second] as never })

    store.getState().updateConversation("conv-2", {
      agentLastReadAt: new Date("2026-01-02T00:00:00Z"),
    })

    const conversations = store.getState().conversations
    expect(conversations[0]).toBe(first)
    expect(conversations[1]).toEqual({
      ...second,
      agentLastReadAt: new Date("2026-01-02T00:00:00Z"),
    })
  })
})

describe("chat store inbox filters", () => {
  beforeEach(() => vi.clearAllMocks())

  test.each([
    [
      { inboxId: "123", channel: "messenger" },
      { inboxId: "123", channel: "messenger" },
    ],
    [{ inboxId: "all", channel: "omnichannel" }, {}],
    [{ inboxId: "" }, {}],
  ] as const)("sanitizes list request filters %j", async (filters, expected) => {
    const store = createChatStore()
    store.setState({ filters })
    mockKyPost.mockReturnValue({
      json: vi.fn().mockResolvedValue({ data: [], nextCursor: null }),
    })
    await store.getState().loadMoreConversations("ws-1")
    expect(mockKyPost).toHaveBeenCalledWith(
      "/api/workspaces/ws-1/conversations/list",
      {
        json: { perPage: "20", cursor: "", ...expected },
      },
    )
  })

  test.each([
    ["123", "messenger", true],
    ["456", "messenger", false],
    ["123", "telegram", false],
    ["all", "omnichannel", true],
  ] as const)("respects realtime filters inbox=%s channel=%s", async (inboxId, channel, shouldPrepend) => {
    const store = createChatStore()
    store.setState({ filters: { inboxId, channel } })
    const fetched = {
      ...makeConversation("new", new Date()),
      contactInboxes: [{ inboxId: "123", channel: "messenger" }],
    }
    mockFindConversationAuthenticatedAPI.mockResolvedValue({ data: fetched })
    const message = makeMessage("new", new Date())
    await store.getState().updateConversationViaMessage(message as never)
    expect(store.getState().conversations).toEqual(
      shouldPrepend ? [{ ...fetched, messages: [message] }] : [],
    )
  })

  test("uses current filters after the realtime fetch resolves", async () => {
    const store = createChatStore()
    const fetched = {
      ...makeConversation("new", new Date()),
      contactInboxes: [{ inboxId: "123", channel: "messenger" }],
    }
    mockFindConversationAuthenticatedAPI.mockImplementation(async () => {
      await Promise.resolve()
      store.setState({ filters: { inboxId: "456" } })
      return { data: fetched }
    })
    await store
      .getState()
      .updateConversationViaMessage(makeMessage("new", new Date()) as never)
    expect(store.getState().conversations).toEqual([])
  })
})
