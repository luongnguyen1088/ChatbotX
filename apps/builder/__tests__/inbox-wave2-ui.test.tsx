import { RealtimeEventType } from "@chatbotx.io/partysocket-config"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { createStore } from "zustand/vanilla"
import messages from "../messages/vi.json"
import { ChatRealtime } from "../src/features/chat/chat-realtime"
import { createChatStore } from "../src/features/chat/store/chat-store"
import { notifyDesktop } from "../src/features/chat/utils/desktop-notifications"
import ConversationItem from "../src/features/conversations/conversation-item"
import {
  ConversationQuickRail,
  InboxUtilityActions,
} from "../src/features/conversations/conversation-quick-rail"
import { MarkAllReadMenu } from "../src/features/conversations/mark-all-read-menu"
import type { ListConversationItemResource } from "../src/features/conversations/schema/resource"
import { SearchScope } from "../src/features/conversations/search-scope"
import {
  StarterPresetsBanner,
  StarterPresetsButton,
} from "../src/features/conversations/starter-presets"
import { InboxStoreProvider } from "../src/features/inboxes/provider/inbox-store-context"
import {
  ConversationReminder,
  reminderPreset,
} from "../src/features/messages/components/conversation-reminder"
import {
  SourceAttributionCard,
  safeAttributionUrl,
} from "../src/features/messages/components/source-attribution-card"
import { createSavedReplyStore } from "../src/features/saved-replies/provider/saved-reply-store"
import { SavedReplyStoreContext } from "../src/features/saved-replies/provider/saved-reply-store-context"
import { createTagStore } from "../src/features/tags/provider/tag-store"
import { TagStoreContext } from "../src/features/tags/provider/tag-store-context"

const actions = vi.hoisted(() => ({
  reminder: vi.fn(),
  notify: vi.fn(),
  sound: vi.fn(),
  socket: { readyState: 0, send: vi.fn() },
  socketOptions: undefined as
    | { onMessage: (event: { data: string }) => void }
    | undefined,
  read: vi.fn(),
  seed: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock("@/hooks/routing", () => ({ useWorkspaceId: () => "1" }))
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "user1", name: "Agent" } } }),
  },
}))
vi.mock("../src/features/tenant", () => ({
  useTenantSettings: () => ({ wsUrl: "localhost" }),
}))
vi.mock("../src/features/chat/actions/presence-heartbeat.action", () => ({
  heartbeatInboxPresenceAction: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("../src/features/chat/utils/notification-sound", () => ({
  playIncomingMessageSound: actions.sound,
}))
vi.mock("partysocket/react", () => ({
  default: (options: typeof actions.socketOptions) => {
    actions.socketOptions = options
    return actions.socket
  },
}))
vi.mock("@/lib/orpc/orpc", () => ({ client: {} }))
vi.mock("next-intl", () => ({
  useTranslations:
    (namespace: string) => (key: string, values?: Record<string, unknown>) => {
      let node: unknown = messages
      for (const part of `${namespace}.${key}`.split(".")) {
        node = (node as Record<string, unknown>)?.[part]
      }
      return String(node ?? key).replace(/\{(\w+)\}/g, (_, name) =>
        String(values?.[name] ?? ""),
      )
    },
}))
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: vi.fn() }),
}))
vi.mock("sonner", () => ({
  toast: Object.assign(actions.notify, {
    success: actions.success,
    error: actions.error,
  }),
}))
vi.mock(
  "../src/features/conversations/actions/set-conversation-reminder.action",
  () => ({ setConversationReminderAction: actions.reminder }),
)
vi.mock("../src/features/conversations/actions/mark-all-read.action", () => ({
  markAllReadAction: actions.read,
}))
vi.mock("../src/features/workspaces/actions/seed-inbox-presets.action", () => ({
  seedInboxPresetsAction: actions.seed,
}))
vi.mock(
  "../src/features/conversations/actions/read-conversation.action",
  () => ({ readConversationAction: vi.fn() }),
)
vi.mock("../src/features/contacts/utils", () => ({
  useAvatarUrl: () => undefined,
  getContactInitials: () => "AL",
  getContactAvatarColor: () => "bg-blue-100",
}))
vi.mock("../src/features/inboxes/components/inbox-icon", () => ({
  InboxIcon: () => null,
}))
vi.mock("../src/features/inboxes/provider/inbox-store", () => ({
  createInboxStore: () =>
    createStore(() => ({
      inboxes: [{ id: "page1", name: "Shop Fanpage", channel: "messenger" }],
      initialize: vi.fn(),
    })),
}))
// Keep the actual dropdown content and selection callbacks; a plain trigger avoids pointer-event differences in jsdom.
vi.mock("@chatbotx.io/ui/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => children,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => children,
  DropdownMenuContent: ({ children }: { children: ReactNode }) => children,
  DropdownMenuItem: ({
    children,
    onSelect,
  }: {
    children: ReactNode
    onSelect: () => void
  }) => (
    <button onClick={onSelect} type="button">
      {children}
    </button>
  ),
}))
let store = createChatStore()
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    selector: (state: ReturnType<typeof store.getState>) => unknown,
  ) => useStore(store, selector),
}))
let container: HTMLDivElement
let root: Root
const fixture = (overrides = {}) =>
  ({
    id: "1",
    workspaceId: "1",
    contactId: "c1",
    contact: { id: "c1", fullName: "Alice", tags: [] },
    contactInboxes: [{ id: "ci1", inboxId: "page1", channel: "messenger" }],
    messages: [],
    ...overrides,
  }) as unknown as ListConversationItemResource
async function render(node: ReactNode) {
  await act(() => root.render(node))
}
async function click(text: string) {
  const button = Array.from(document.querySelectorAll("button")).find(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  )
  expect(button, text).toBeTruthy()
  await act(() => {
    button?.click()
  })
}
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.clearAllMocks()
  localStorage.clear()
  store = createChatStore()
  store.setState({
    loadInboxCounts: vi.fn().mockResolvedValue(undefined),
    loadMoreConversations: vi.fn().mockResolvedValue(undefined),
    resetState: vi.fn(),
  })
  actions.reminder.mockImplementation((_workspaceId, input) =>
    Promise.resolve({ data: input }),
  )
  actions.seed.mockResolvedValue({
    data: { tagsCreated: 3, savedRepliesCreated: 4 },
  })
  actions.read.mockResolvedValue({ data: { updatedCount: 7 } })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("conversation row", () => {
  test.each([
    ["image", "[Hình ảnh]"],
    ["video", "[Video]"],
    ["audio", "[Âm thanh]"],
    ["file", "[Tệp đính kèm]"],
  ])("shows Fanpage and %s attachment preview", async (fileType, preview) => {
    await render(
      <InboxStoreProvider autoInitialize={false} workspaceId="1">
        <ConversationItem
          conversation={fixture({
            messages: [
              { text: "  ", contentType: "text", attachments: [{ fileType }] },
            ],
          })}
          onSelect={vi.fn()}
        />
      </InboxStoreProvider>,
    )
    expect(container.textContent).toContain("Shop Fanpage")
    expect(container.textContent).toContain(preview)
  })
  test("shows internal note fallback", async () => {
    await render(
      <ConversationItem
        conversation={fixture({
          messages: [{ text: "", contentAttributes: { internalNote: true } }],
        })}
        onSelect={vi.fn()}
      />,
    )
    expect(container.textContent).toContain("[Ghi chú nội bộ]")
  })
  test.each([
    [-60_000, "Đến hạn nhắc", "bg-red-50"],
    [60_000, "Nhắc hẹn sắp tới", "bg-amber-50"],
  ])("shows reminder status %s", async (offset, label, color) => {
    await render(
      <ConversationItem
        conversation={fixture({
          reminderAt: new Date(Date.now() + Number(offset)),
          reminderNote: "Call Alice",
        })}
        onSelect={vi.fn()}
      />,
    )
    const pill = container.querySelector(`[aria-label="${label}"]`)
    expect(pill?.className).toContain(color)
    expect(pill?.getAttribute("title")).toBe("Call Alice")
  })
})
describe("attribution", () => {
  test("renders ad title, thumbnail, safe external link", async () => {
    await render(
      <SourceAttributionCard
        conversation={fixture({
          additionalAttributes: {
            sourceAttribution: {
              adTitle: "Summer sale",
              postUrl: "https://facebook.com/post/1",
              photoUrl: "https://example.com/a.jpg",
            },
          },
        })}
      />,
    )
    expect(container.textContent).toContain("Summer sale")
    expect(container.querySelector("a")?.rel).toBe("noopener noreferrer")
    expect(container.querySelector("a")?.target).toBe("_blank")
    expect(container.querySelector("img")?.getAttribute("referrerpolicy")).toBe(
      "no-referrer",
    )
    await act(() =>
      container.querySelector("img")?.dispatchEvent(new Event("error")),
    )
    expect(container.querySelector("img")?.hidden).toBe(true)
  })
  test.each([
    "javascript:alert(1)",
    "data:text/html,evil",
    "https://user:pass@example.com/a",
  ])("rejects unsafe URL %s", async (url) => {
    expect(safeAttributionUrl(url)).toBeUndefined()
    await render(
      <SourceAttributionCard
        conversation={fixture({
          additionalAttributes: {
            sourceAttribution: { adTitle: "Ad", postUrl: url, photoUrl: url },
          },
        })}
      />,
    )
    expect(container.querySelector("a, img")).toBeNull()
  })
  test("returns null for empty attribution and falls back to latest", async () => {
    await render(
      <SourceAttributionCard
        conversation={fixture({ additionalAttributes: {} })}
      />,
    )
    expect(container.innerHTML).toBe("")
    await render(
      <SourceAttributionCard
        conversation={fixture({
          additionalAttributes: {
            sourceAttribution: {},
            latestAttribution: { ref: "Latest campaign" },
          },
        })}
      />,
    )
    expect(container.textContent).toContain("Latest campaign")
  })
})
describe("reminders and scope", () => {
  test.each([
    [30, "30 phút"],
    [120, "2 giờ"],
    ["tomorrow", "Ngày mai 09:00"],
  ] as const)("preset %s saves the selected time", async (preset, label) => {
    const now = new Date(2026, 11, 19, 14, 0, 0)
    vi.spyOn(Date, "now").mockReturnValue(now.getTime())
    // The pure preset also verifies tomorrow uses local 09:00 across month boundaries.
    const expected = reminderPreset(preset)
    const conversation = fixture()
    store.setState({ conversations: [conversation] })
    await render(
      <ConversationReminder conversation={conversation} workspaceId="1" />,
    )
    await click("Hẹn nhắc")
    await click(label)
    const value = document.querySelector<HTMLInputElement>(
      'input[type="datetime-local"]',
    )?.value
    expect(value).toBeTruthy()
    if (preset === "tomorrow") {
      expect(value).toContain("T09:00")
    }
    await click("Lưu nhắc hẹn")
    expect(actions.reminder).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({
        conversationId: "1",
        reminderAt: new Date(value ?? ""),
      }),
    )
    expect(store.getState().conversations[0]?.reminderAt).toEqual(
      new Date(value ?? ""),
    )
    expect(
      Math.abs(new Date(value ?? "").getTime() - expected.getTime()),
    ).toBeLessThan(60_000)
    vi.restoreAllMocks()
  })
  test("tomorrow preset rolls over year and sets 09:00", () => {
    expect(
      reminderPreset("tomorrow", new Date(2026, 11, 31, 22)).getFullYear(),
    ).toBe(2027)
    expect(
      reminderPreset("tomorrow", new Date(2026, 11, 31, 22)).getHours(),
    ).toBe(9)
  })
  test("search pills and reminder filter update the store", async () => {
    store.setState({
      filters: { keyword: "Alice" },
      inboxCounts: { reminderDue: 2 } as never,
    })
    await render(
      <>
        <SearchScope visible />
        <ConversationQuickRail />
      </>,
    )
    await click("Nội dung tin")
    expect(store.getState().filters.searchScope).toBe("message")
    await click("Đến hạn nhắc")
    expect(store.getState().filters.tags).toContain("reminderDue")
    expect(
      container.querySelector('[aria-label="Đến hạn nhắc"]')?.textContent,
    ).toContain("2")
  })
})
test.each([
  ["Đọc tất cả chưa đọc", "all"],
  ["Đọc tin cũ > 7 ngày", "older_than_7d"],
])("mark all read %s requires confirmation and respects page", async (label, scope) => {
  store.setState({
    filters: { inboxId: "page1" },
    inboxCounts: { unread: 7 } as never,
  })
  await render(<MarkAllReadMenu inboxName="Shop Fanpage" workspaceId="1" />)
  await click(label)
  expect(actions.read).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Shop Fanpage")
  await click("Xác nhận")
  expect(actions.read).toHaveBeenCalledWith("1", { scope, inboxId: "page1" })
  expect(store.getState().loadInboxCounts).toHaveBeenCalledWith("1")
})
test("starter presets uses a bound action with no input and refreshes", async () => {
  const refresh = vi.fn().mockResolvedValue(undefined)
  await render(<StarterPresetsButton onCreated={refresh} workspaceId="1" />)
  await click("Tạo nhanh")
  expect(actions.seed).toHaveBeenCalledWith("1")
  expect(refresh).toHaveBeenCalledOnce()
  expect(actions.success).toHaveBeenCalledWith("Đã tạo 3 nhãn và 4 mẫu tin")
})
test("desktop notifications honor opt-in and click navigation", () => {
  const close = vi.fn()
  const notification = { onclick: undefined as (() => void) | undefined, close }
  const factory = vi.fn(function MockNotification() {
    return notification
  })
  Object.assign(factory, { permission: "granted" })
  vi.stubGlobal("Notification", factory)
  const focus = vi.spyOn(window, "focus").mockImplementation(() => undefined)
  const open = vi.fn()
  notifyDesktop("Title", "Body", open)
  expect(factory).not.toHaveBeenCalled()
  localStorage.setItem("chatbotx:desktop-notifications", "true")
  notifyDesktop("Title", "Body", open)
  notification.onclick?.()
  expect(focus).toHaveBeenCalledOnce()
  expect(open).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
})
test("desktop toggle handles unavailable browsers", async () => {
  vi.stubGlobal("Notification", undefined)
  await render(<InboxUtilityActions workspaceId="1" />)
  await click("Thông báo trình duyệt")
  expect(actions.error).toHaveBeenCalledWith(
    "Trình duyệt không hỗ trợ thông báo",
  )
  expect(container.querySelector("a")?.getAttribute("href")).toBe(
    "/space/1/settings/inbox-settings",
  )
})

test("cancel reminder clears local state and refreshes counts", async () => {
  const conversation = fixture({
    reminderAt: new Date(Date.now() + 3_600_000),
    reminderNote: "Call",
    reminderUserId: "user1",
  })
  store.setState({ conversations: [conversation] })
  await render(
    <ConversationReminder conversation={conversation} workspaceId="1" />,
  )
  await click(messages.inboxWave2.reminder)
  expect(
    document.querySelector("input[maxlength]")?.getAttribute("maxlength"),
  ).toBe("500")
  await click(messages.inboxWave2.cancelReminder)
  expect(actions.reminder).toHaveBeenCalledWith("1", {
    conversationId: "1",
    reminderAt: null,
    reminderNote: null,
    reminderUserId: null,
  })
  expect(store.getState().conversations[0]?.reminderAt).toBeNull()
  expect(store.getState().loadInboxCounts).toHaveBeenCalledWith("1")
})
test("starter banner waits for both stores, refreshes both, and persists dismissal", async () => {
  const tags = createTagStore({ initialized: true, workspaceId: "1" })
  const replies = createSavedReplyStore({
    initialized: false,
    workspaceId: "1",
  })
  const refreshTags = vi.fn().mockResolvedValue(undefined)
  const refreshReplies = vi.fn().mockResolvedValue(undefined)
  tags.setState({ getAllActiveTags: refreshTags })
  replies.setState({ getAllSavedReplies: refreshReplies })
  await render(
    <TagStoreContext.Provider value={tags}>
      <SavedReplyStoreContext.Provider value={replies}>
        <StarterPresetsBanner workspaceId="1" />
      </SavedReplyStoreContext.Provider>
    </TagStoreContext.Provider>,
  )
  expect(container.querySelector("aside")).toBeNull()
  await act(() => replies.setState({ initialized: true }))
  await click(messages.inboxWave2.quickCreate)
  expect(refreshTags).toHaveBeenCalledOnce()
  expect(refreshReplies).toHaveBeenCalledOnce()
  await click(messages.inboxWave2.dismiss)
  expect(container.querySelector("aside")).toBeNull()
  expect(localStorage.getItem("chatbotx:dismiss-starter-banner:1")).toBe("true")
})
test("existing starter presets show the idempotent success message", async () => {
  actions.seed.mockResolvedValue({
    data: { tagsCreated: 0, savedRepliesCreated: 0 },
  })
  await render(<StarterPresetsButton workspaceId="1" />)
  await click(messages.inboxWave2.quickCreate)
  expect(actions.success).toHaveBeenCalledWith(messages.inboxWave2.presetsExist)
})
test.each([
  "granted",
  "denied",
])("desktop toggle handles %s permission", async (permission) => {
  const requestPermission = vi.fn().mockResolvedValue(permission)
  vi.stubGlobal("Notification", { permission: "default", requestPermission })
  await render(<InboxUtilityActions workspaceId="1" />)
  await click(messages.inboxWave2.desktopNotifications)
  expect(requestPermission).toHaveBeenCalledOnce()
  if (permission === "granted") {
    expect(localStorage.getItem("chatbotx:desktop-notifications")).toBe("true")
    await click(messages.inboxWave2.desktopNotifications)
    expect(localStorage.getItem("chatbotx:desktop-notifications")).toBe("false")
  } else {
    expect(localStorage.getItem("chatbotx:desktop-notifications")).toBeNull()
    expect(actions.error).toHaveBeenCalledWith(
      messages.inboxWave2.notificationsDenied,
    )
  }
})
test("due reminder interval deduplicates, respects assignment and sound, and cleans up", async () => {
  vi.useFakeTimers()
  const now = Date.now()
  store.setState({
    soundEnabled: true,
    conversations: [
      fixture({ reminderAt: new Date(now - 1) }),
      fixture({
        id: "2",
        reminderAt: new Date(now - 1),
        reminderUserId: "other",
      }),
      fixture({ id: "3", reminderAt: new Date(now + 3_600_000) }),
    ],
  })
  await render(<ChatRealtime />)
  await act(() => vi.advanceTimersByTime(60_000))
  expect(actions.notify).toHaveBeenCalledOnce()
  expect(actions.sound).toHaveBeenCalledOnce()
  await act(() =>
    store.getState().updateConversation("1", { reminderAt: new Date(now - 2) }),
  )
  await act(() => vi.advanceTimersByTime(30_000))
  expect(actions.notify).toHaveBeenCalledTimes(2)
  await render(null)
  expect(vi.getTimerCount()).toBe(0)
})
test("incoming desktop notifications fire only for hidden or inactive customer messages", async () => {
  const notification = {
    onclick: undefined as (() => void) | undefined,
    close: vi.fn(),
  }
  const factory = vi.fn(function MockNotification() {
    return notification
  })
  Object.assign(factory, { permission: "granted" })
  vi.stubGlobal("Notification", factory)
  localStorage.setItem("chatbotx:desktop-notifications", "true")
  const handleNewMessage = vi.fn()
  store.setState({ activeConversationId: "1", handleNewMessage })
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: false,
  })
  await render(<ChatRealtime />)
  const receive = (
    conversationId: string,
    messageType = "incoming",
    contentAttributes = {},
  ) =>
    actions.socketOptions?.onMessage({
      data: JSON.stringify({
        eventType: RealtimeEventType.messageCreated,
        data: {
          id: "m1",
          conversationId,
          text: "Hello",
          messageType,
          contentAttributes,
        },
      }),
    })
  await act(() => receive("1"))
  expect(factory).not.toHaveBeenCalled()
  await act(() => receive("2", "outgoing"))
  expect(factory).not.toHaveBeenCalled()
  await act(() => receive("2", "incoming", { internalNote: true }))
  expect(factory).not.toHaveBeenCalled()
  await act(() => receive("2"))
  expect(factory).toHaveBeenCalledOnce()
  vi.spyOn(window, "focus").mockImplementation(() => undefined)
  await act(() => notification.onclick?.())
  expect(store.getState().activeConversationId).toBe("2")
  Object.defineProperty(document, "hidden", { configurable: true, value: true })
  await act(() => receive("2"))
  expect(factory).toHaveBeenCalledTimes(2)
})
