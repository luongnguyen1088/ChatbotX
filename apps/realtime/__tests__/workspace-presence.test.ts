import type * as Party from "partykit/server"
import { expect, test, vi } from "vitest"
import WorkspaceParty from "../src/parties/workspaces"

vi.mock("../src/env", () => ({ env: { REALTIME_BROADCAST_SECRET: "test" } }))
vi.mock("../src/lib/auth", () => ({ getAuthSession: vi.fn() }))
vi.mock("../src/lib/realtime-auth", () => ({ verifyBroadcastRequest: vi.fn() }))

function setup() {
  const broadcast = vi.fn()
  const party = new WorkspaceParty({ broadcast } as unknown as Party.Room)
  const connect = (id: string, userId: string) => {
    const connection = { id, send: vi.fn(), close: vi.fn() }
    party.onConnect(
      connection as unknown as Party.Connection,
      {
        request: new Request("https://example.com", {
          headers: { "X-User-ID": userId },
        }),
      } as Party.ConnectionContext,
    )
    return connection as typeof connection & Party.Connection
  }
  const snapshot = () => JSON.parse(broadcast.mock.calls.at(-1)?.[0] ?? "{}")
  return { party, broadcast, connect, snapshot }
}

test("connection receives an immediate snapshot and peers see the online user", () => {
  const { connect, snapshot } = setup()
  const connection = connect("tab", "agent")
  expect(JSON.parse(connection.send.mock.calls[0][0])).toMatchObject({
    eventType: "presence:updated",
    data: { onlineUserIds: ["agent"], viewersByConversation: {} },
  })
  expect(snapshot().data.onlineUserIds).toEqual(["agent"])
})
test("deduplicates multiple tabs and retains online status until last tab closes", () => {
  const { party, connect, snapshot } = setup()
  const first = connect("tab1", "agent")
  const second = connect("tab2", "agent")
  for (const tab of [first, second]) {
    party.onMessage(
      JSON.stringify({
        type: "presence:view",
        conversationId: "1",
        name: "Alice",
        userId: "spoofed",
      }),
      tab,
    )
  }
  expect(snapshot().data).toEqual({
    onlineUserIds: ["agent"],
    viewersByConversation: {
      "1": [{ userId: "agent", name: "Alice", image: null }],
    },
  })
  party.onClose(first)
  expect(snapshot().data.onlineUserIds).toEqual(["agent"])
  party.onClose(second)
  expect(snapshot().data).toEqual({
    onlineUserIds: [],
    viewersByConversation: {},
  })
})
test("changing active conversation and clearing it removes previous viewers", () => {
  const { party, connect, snapshot } = setup()
  const tab = connect("tab", "agent")
  party.onMessage(
    JSON.stringify({
      type: "presence:view",
      conversationId: "1",
      name: "Alice",
    }),
    tab,
  )
  party.onMessage(
    JSON.stringify({ type: "presence:view", conversationId: "2" }),
    tab,
  )
  expect(Object.keys(snapshot().data.viewersByConversation)).toEqual(["2"])
  party.onMessage(
    JSON.stringify({ type: "presence:view", conversationId: null }),
    tab,
  )
  expect(snapshot().data.viewersByConversation).toEqual({})
})
test("ignores malformed, oversized and unauthenticated messages", () => {
  const { party, connect, broadcast } = setup()
  const tab = connect("tab", "agent")
  broadcast.mockClear()
  for (const message of [
    "bad JSON",
    "null",
    "{}",
    "x".repeat(5000),
    JSON.stringify({ type: "presence:view", conversationId: "x".repeat(101) }),
  ]) {
    party.onMessage(message, tab)
  }
  party.onMessage(new ArrayBuffer(2), tab)
  party.onMessage(
    JSON.stringify({ type: "presence:view", conversationId: "1" }),
    { id: "unknown" } as Party.Connection,
  )
  expect(broadcast).not.toHaveBeenCalled()
})
test("bounds display metadata and rejects non-HTTP avatar URLs", () => {
  const { party, connect, snapshot } = setup()
  const tab = connect("tab", "agent")
  party.onMessage(
    JSON.stringify({
      type: "presence:view",
      conversationId: "1",
      name: "a".repeat(300),
      image: "javascript:alert(1)",
    }),
    tab,
  )
  expect(snapshot().data.viewersByConversation["1"][0]).toEqual({
    userId: "agent",
    name: "a".repeat(200),
    image: null,
  })
})
