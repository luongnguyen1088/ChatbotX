import { act, StrictMode, version } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useFormContext } from "react-hook-form"
import { VirtuosoMockContext } from "react-virtuoso"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { ChatLayout } from "../src/features/chat/chat-layout"
import { createChatStore } from "../src/features/chat/store/chat-store"

vi.mock("../src/features/conversations/bulk-conversation-bar", () => ({
  BulkConversationBar: () => null,
}))
vi.mock("../src/features/conversations/actions/mark-all-read.action", () => ({
  markAllReadAction: vi.fn(),
}))
vi.mock(
  "../src/features/conversations/actions/set-conversation-reminder.action",
  () => ({
    setConversationReminderAction: vi.fn(),
  }),
)
vi.mock("../src/features/workspaces/actions/seed-inbox-presets.action", () => ({
  seedInboxPresetsAction: vi.fn(),
}))
vi.mock("@/features/inboxes/provider/inbox-store-context", async () => {
  const { createContext } = await import("react")
  return {
    InboxStoreContext: createContext({}),
    useInboxStore: (selector: (state: { inboxes: unknown[] }) => unknown) =>
      selector({ inboxes: [] }),
  }
})
vi.mock(
  "@/features/saved-replies/provider/saved-reply-store-context",
  async () => {
    const { createContext } = await import("react")
    return {
      SavedReplyStoreContext: createContext({}),
      useSavedReplyStore: (
        selector: (state: {
          savedReplies: unknown[]
          isLoading: boolean
          getAllSavedReplies: () => void
        }) => unknown,
      ) =>
        selector({
          savedReplies: [],
          isLoading: false,
          getAllSavedReplies: vi.fn(),
        }),
    }
  },
)
const UPDATE_DEPTH_ERROR = /Maximum update depth|Minified React error #185/
const mocks = vi.hoisted(() => ({
  loadConversations: vi.fn(),
  loadMessages: vi.fn(),
  execute: vi.fn(),
  virtuosoProps: [] as Record<string, unknown>[],
  router: { replace: vi.fn() },
  params: new URLSearchParams(),
}))
vi.mock("react-virtuoso", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-virtuoso")>()
  return {
    ...actual,
    Virtuoso: (props: React.ComponentProps<typeof actual.Virtuoso>) => {
      mocks.virtuosoProps.push(props as Record<string, unknown>)
      return <actual.Virtuoso {...props} />
    },
  }
})
vi.mock("@chatbotx.io/ui/components/ui/resizable", () => ({
  ResizablePanelGroup: ({
    children,
    className,
  }: {
    children: React.ReactNode
    className?: string
  }) => (
    <div className={className} data-panel-group="true">
      {children}
    </div>
  ),
  ResizablePanel: ({
    children,
    className,
  }: {
    children: React.ReactNode
    className?: string
  }) => <div className={className}>{children}</div>,
  ResizableHandle: ({ className }: { className?: string }) => (
    <div className={className} data-resize-handle="true" />
  ),
}))
vi.mock("@/lib/orpc/orpc", () => ({ client: {} }))
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))
vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => mocks.params,
}))
vi.mock("@/hooks/routing", () => ({ useWorkspaceId: () => "1" }))
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: mocks.execute }),
}))
vi.mock("../src/features/messages/actions/delete-message.action", () => ({
  deleteMessageAction: vi.fn(),
}))
vi.mock("../src/features/messages/actions/edit-message.action", () => ({
  editMessageAction: vi.fn(),
}))
vi.mock(
  "../src/features/messages/actions/change-message-attributes.action",
  () => ({ changeMessageAttributesAction: vi.fn() }),
)
vi.mock("../src/features/conversations/components/conversation-info", () => ({
  ConversationInfo: () => null,
}))
vi.mock("../src/features/messages/components/message-item", () => ({
  MessageItem: () => <div>message</div>,
}))
vi.mock("../src/features/conversations/conversation-item", () => ({
  default: () => <div>conversation</div>,
}))
vi.mock("../src/features/contacts/create-contact-dialog", () => ({
  CreateContactDialog: () => null,
}))
vi.mock("../src/features/tags/provider/tag-store-context", () => ({
  useTagStore: (
    selector: (state: {
      tags: { id: string; name: string; color: string }[]
    }) => unknown,
  ) => selector({ tags: [{ id: "12", name: "VIP", color: "#DBEAFE" }] }),
  TagStoreProvider: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock("../src/features/inboxes/provider/inbox-hook", () => ({
  useInboxOptionsByChannel: () => [],
}))
vi.mock("../src/features/conversations/conversation-inbox-filter", () => ({
  ConversationInboxFilter: () => null,
}))
vi.mock("../src/features/conversations/conversation-quick-rail", () => ({
  ConversationQuickRail: () => <nav aria-label="quickFilters" />,
  InboxUtilityActions: () => null,
}))
vi.mock("../src/features/conversations/conversation-filter", () => ({
  ConversationFilter: () => {
    const form = useFormContext()
    return (
      <button onClick={() => form.setValue("keyword", "edited")} type="button">
        edit filter
      </button>
    )
  },
}))
vi.mock("../src/features/chat/hooks/use-inbox-shortcuts", () => ({
  useInboxShortcuts: () => undefined,
}))
vi.mock("../src/features/chat/chat-realtime", () => ({
  ChatRealtime: () => null,
}))
vi.mock("../src/features/contacts/contact-inbox-panel", () => ({
  ContactInboxPanel: () => null,
}))
vi.mock("../src/features/messages/message-head", () => ({
  default: () => null,
}))
vi.mock("../src/features/messages/components/message-input", () => ({
  MessageInput: () => null,
}))
vi.mock("../src/features/tags/components/quick-tag-bar", () => ({
  QuickTagBar: () => null,
}))
vi.mock("../src/features/conversations/actions/disable-bot.action", () => ({
  disableBotAction: vi.fn(),
}))
let store = createChatStore()
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    selector: (state: ReturnType<typeof store.getState>) => unknown,
  ) => useStore(store, selector),
}))
const { default: ConversationList } = await import(
  "../src/features/conversations/conversation-list"
)

const { MessageList } = await import("../src/features/messages/message-list")
let container: HTMLDivElement
let root: Root
let errors: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  mocks.virtuosoProps.length = 0
  store = createChatStore()
  store.setState({
    loadMoreConversations: mocks.loadConversations,
    loadMoreMessages: mocks.loadMessages,
  })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  errors = vi.spyOn(console, "error")
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  errors.mockRestore()
  vi.useRealTimers()
})
function render() {
  return act(async () =>
    root.render(
      <StrictMode>
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 600, itemHeight: 60 }}
        >
          <ConversationList workspaceId="1" />
          <MessageList />
        </VirtuosoMockContext.Provider>
      </StrictMode>,
    ),
  )
}
test("React 19 StrictMode settles across rapid renders, filters and conversation switches", async () => {
  expect(version.startsWith("19.")).toBe(true)
  store.setState({
    conversations: [{ id: "1" }] as ReturnType<
      typeof store.getState
    >["conversations"],
    messages: [
      {
        id: "m1",
        messageType: "outgoing",
        type: "text",
        createdAt: new Date(),
      },
    ] as unknown as ReturnType<typeof store.getState>["messages"],
    hasNextMessagePage: false,
    nextCursorConversation: null,
  })
  await render()
  const initialProps = [...mocks.virtuosoProps]
  mocks.virtuosoProps.length = 0
  await render()
  for (const props of mocks.virtuosoProps) {
    const initial = initialProps.find((item) => item.data === props.data)
    expect(initial).toBeDefined()
    for (const key of [
      "components",
      "itemContent",
      "rangeChanged",
      "startReached",
      "initialTopMostItemIndex",
    ]) {
      expect(props[key]).toBe(initial?.[key])
    }
  }
  for (let index = 0; index < 20; index++) {
    await act(async () =>
      store.setState({
        activeConversationId: `conversation-${index}`,
        filters: { keyword: `search-${index}`, kind: "all", tags: [] },
      }),
    )
    await render()
  }
  await act(async () => vi.advanceTimersByTime(500))
  // Store-driven rail/tag changes coalesce into a single reload without watch feedback.
  expect(mocks.loadConversations).toHaveBeenCalledTimes(3)
  expect(mocks.loadMessages).toHaveBeenCalledTimes(20)
  expect(errors.mock.calls.flat().join(" ")).not.toMatch(UPDATE_DEPTH_ERROR)
})
test("filter equality ignores object key order and local edits reload exactly once", async () => {
  store.setState({ filters: { keyword: "before", kind: "all", tags: [] } })
  await render()
  await act(async () =>
    store.setState({ filters: { tags: [], kind: "all", keyword: "before" } }),
  )
  await act(async () => vi.advanceTimersByTime(500))
  expect(mocks.loadConversations).toHaveBeenCalledTimes(2)
  const button = Array.from(container.querySelectorAll("button")).find(
    (item) => item.textContent === "edit filter",
  )
  expect(button).toBeDefined()
  await act(async () => button?.click())
  expect(store.getState().filters.keyword).toBe("edited")
  await act(async () => vi.advanceTimersByTime(500))
  expect(mocks.loadConversations).toHaveBeenCalledTimes(3)
  expect(errors.mock.calls.flat().join(" ")).not.toMatch(UPDATE_DEPTH_ERROR)
})

test("search is always visible and the quick tag strip filters in one click and resets", async () => {
  await render()
  expect(container.querySelector('[data-inbox-search="true"]')).not.toBeNull()
  const tag = Array.from(container.querySelectorAll("button")).find(
    (item) => item.textContent === "VIP",
  )
  await act(async () => tag?.click())
  expect(store.getState().filters.contactTagIds).toEqual(["12"])
  await act(async () => vi.advanceTimersByTime(500))
  expect(mocks.loadConversations).toHaveBeenCalledTimes(3)
  const reset = Array.from(container.querySelectorAll("button")).find(
    (item) => item.textContent === "inboxUpgrade.resetFilters",
  )
  await act(async () => reset?.click())
  expect(store.getState().filters).toEqual({})
})

test("empty filtered conversations show guidance and a working body reset", async () => {
  store.setState({
    conversations: [],
    isLoadingConversation: false,
    filters: { keyword: "missing" },
  })
  await render()
  const empty = container.querySelector('[aria-live="polite"]')
  expect(empty?.textContent).toContain("inboxUpgrade.emptyTitle")
  expect(empty?.textContent).toContain("inboxUpgrade.emptyDescription")
  const reset = empty?.querySelector("button")
  expect(reset).not.toBeNull()
  await act(async () => reset?.click())
  expect(store.getState().filters).toEqual({})
  expect(empty?.querySelector("button")).toBeNull()
})

test("ChatLayout contains one list filter strip and no duplicate outer rail", async () => {
  store.setState({
    isFirstLoadConversation: false,
    isLoadingConversation: false,
  })
  await act(async () => root.render(<ChatLayout workspaceId="1" />))
  expect(
    container.querySelectorAll('nav[aria-label="quickFilters"]'),
  ).toHaveLength(1)
  expect(container.querySelector("form nav")).not.toBeNull()
  expect(container.querySelectorAll("[data-panel-group] > nav")).toHaveLength(0)
  expect(container.querySelector('[class*="bg-slate-900"]')).toBeNull()
  expect(container.textContent).toContain("messages.selectConversationTitle")
  expect(container.textContent).toContain(
    "messages.selectConversationContactTitle",
  )
})
