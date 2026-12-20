import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { createChatStore } from "../src/features/chat/store/chat-store"

const mocks = vi.hoisted(() => ({
  params: new URLSearchParams("conversationId=1"),
  replace: vi.fn(),
  read: vi.fn(),
  archive: vi.fn(),
  follow: vi.fn(),
  unfollow: vi.fn(),
  unread: vi.fn(),
  enable: vi.fn(),
  disable: vi.fn(),
  updatePhone: vi.fn(),
  updateTags: vi.fn(),
  copy: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  tags: [
    { id: "12", name: "VIP", color: null },
    { id: "13", name: "New", color: null },
  ],
}))
vi.mock("@/lib/orpc/orpc", () => ({ client: {} }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => mocks.params,
}))
vi.mock("next-intl", () => {
  const translate = Object.assign((key: string) => key, {
    has: () => true,
  })
  return { useTranslations: () => translate }
})
vi.mock("@/hooks/routing", () => ({ useWorkspaceId: () => "10" }))
vi.mock("sonner", () => ({
  toast: { success: mocks.success, error: mocks.error },
}))
vi.mock(
  "../src/features/conversations/actions/follow-conversation.action",
  () => ({ followConversationAction: mocks.follow }),
)
vi.mock(
  "../src/features/conversations/actions/unfollow-conversation.action",
  () => ({ unfollowConversationAction: mocks.unfollow }),
)
vi.mock(
  "../src/features/conversations/actions/unread-conversation.action",
  () => ({ unreadConversationAction: mocks.unread }),
)
vi.mock("../src/features/conversations/actions/enable-bot.action", () => ({
  enableBotAction: mocks.enable,
}))
vi.mock("../src/features/conversations/actions/disable-bot.action", () => ({
  disableBotAction: mocks.disable,
}))
vi.mock("../src/features/contacts/actions/update-contact-field.action", () => ({
  updateContactFieldAction: mocks.updatePhone,
}))
vi.mock("../src/features/contacts/actions/update-contact-tag.action", () => ({
  updateContactTagAction: mocks.updateTags,
}))
vi.mock("../src/features/messages/components/message-actions", () => ({
  MessageActions: () => null,
  MessageActionsEditor: () => null,
}))
vi.mock("../src/features/attachments/utils", () => ({
  useAttachmentUrl: () => undefined,
}))
vi.mock("../src/features/contacts/utils", () => ({
  useAvatarUrl: () => undefined,
  getContactInitials: () => "AL",
}))
vi.mock(
  "../src/features/conversations/components/update-conversation-assignee",
  () => ({ UpdateConversationAssignee: () => null }),
)
vi.mock("../src/features/conversations/conversation-action", () => ({
  ConversationAction: () => null,
}))
vi.mock("../src/features/tags/provider/tag-store-context", () => ({
  useTagStore: (selector: (state: { tags: typeof mocks.tags }) => unknown) =>
    selector({ tags: mocks.tags }),
}))
vi.mock("@chatbotx.io/ui/components/ui/tooltip", () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
  TooltipTrigger: ({ children }: { children: ReactNode }) => children,
  TooltipContent: () => null,
}))
vi.mock("next-safe-action/hooks", () => ({
  useAction: (
    action: (...args: unknown[]) => Promise<unknown>,
    options: { onSuccess?: (result: unknown) => void },
  ) => ({
    execute: async (...args: unknown[]) => {
      const data = await action(...args)
      options.onSuccess?.({ data })
    },
    isExecuting: false,
  }),
}))
let store = createChatStore()
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    selector: (state: ReturnType<typeof store.getState>) => unknown,
  ) => useStore(store, selector),
}))
vi.mock(
  "../src/features/messages/actions/private-reply-comment.action",
  () => ({ privateReplyCommentAction: vi.fn() }),
)
vi.mock(
  "../src/features/conversations/actions/read-conversation.action",
  () => ({ readConversationAction: mocks.read }),
)
vi.mock(
  "../src/features/conversations/actions/archive-conversation.action",
  () => ({ archiveConversationAction: mocks.archive }),
)
vi.mock(
  "../src/features/conversations/actions/set-conversation-reminder.action",
  () => ({ setConversationReminderAction: vi.fn() }),
)
vi.mock("../src/features/conversations/actions/mark-all-read.action", () => ({
  markAllReadAction: vi.fn(),
}))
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
vi.mock("@/features/saved-replies/provider/saved-reply-store-context", () => ({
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
}))
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "3", name: "Me" } } }),
  },
}))
const { default: MessageHead } = await import(
  "../src/features/messages/message-head"
)
const { MessageItem } = await import(
  "../src/features/messages/components/message-item"
)
const { IncomingPhoneText } = await import(
  "../src/features/messages/components/incoming-phone-text"
)
const { useInboxShortcuts } = await import(
  "../src/features/chat/hooks/use-inbox-shortcuts"
)
function Shortcuts() {
  useInboxShortcuts("10")
  return <input data-inbox-search="true" />
}
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  store = createChatStore()
  store.setState({
    activeConversationId: "1",
    loadInboxCounts: vi.fn(),
    conversations: [
      {
        id: "1",
        workspaceId: "10",
        contactId: "20",
        botEnabled: false,
        followed: false,
        sourceId: null,
        contact: { id: "20", fullName: "Alice", phoneNumber: "", tags: [] },
        contactInboxes: [{ channel: "messenger" }],
      },
      {
        id: "2",
        workspaceId: "10",
        contactId: "21",
        contact: { id: "21", tags: [] },
        contactInboxes: [],
      },
    ] as never,
  })
  mocks.updatePhone.mockResolvedValue({ data: {} })
  mocks.updateTags.mockResolvedValue({ data: [mocks.tags[1]] })
  mocks.unread.mockResolvedValue({ agentLastReadAt: null })
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: mocks.copy.mockResolvedValue(undefined) },
  })
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})
async function click(label: string) {
  const button = Array.from(document.querySelectorAll("button")).find(
    (item) =>
      item.getAttribute("aria-label") === label || item.textContent === label,
  )
  expect(button).toBeDefined()
  await act(async () => button?.click())
}
test("header has clean subtitle and bound no-input follow/unread actions, with panel toggle", async () => {
  await act(async () => root.render(<MessageHead />))
  expect(container.textContent).not.toContain("?")
  expect(container.textContent).toContain("messenger")
  const header = container.firstElementChild
  expect(header?.className).toContain("min-h-[56px]")
  expect(header?.className).toContain("dark:bg-zinc-900")
  expect(
    container.querySelector('[aria-label="inboxUpgrade.unread"]')?.className,
  ).toContain("rounded-lg")
  await click("inboxUpgrade.followUp")
  expect(mocks.follow).toHaveBeenCalledWith("10", "1")
  expect(store.getState().conversations[0].followed).toBe(true)
  await click("inboxUpgrade.unread")
  expect(mocks.unread).toHaveBeenCalledWith("10", "1")
  expect(store.getState().conversations[0].unreadCount).toBe(1)
  expect(store.getState().loadInboxCounts).toHaveBeenCalledWith("10")
  await click("inboxUpgrade.togglePanel")
  expect(store.getState().isRightPanelOpen).toBe(false)
})
test("phone chip copies and saves the normalized phone before opening create order", async () => {
  await act(async () =>
    root.render(
      <IncomingPhoneText
        contactId="20"
        text="Call +84 912 345 678"
        workspaceId="10"
      />,
    ),
  )
  await click("+84 912 345 678")
  await click("copyPhone")
  expect(mocks.copy).toHaveBeenCalledWith("0912345678")
  const saveActions = Array.from(document.querySelectorAll("button")).filter(
    (item) => item.textContent === "savePhoneOrder",
  )
  await act(async () => saveActions.at(-1)?.click())
  expect(mocks.updatePhone).toHaveBeenCalledWith("10", "20", {
    phoneNumber: "0912345678",
  })
  expect(store.getState().pendingOrderPhone).toBe("0912345678")
  expect(store.getState().rightPanelTab).toBe("create")
  expect(store.getState().isRightPanelOpen).toBe(true)
})
test("shortcuts sync navigation URL, focus search, toggle sorted tags and ignore IME", async () => {
  await act(async () => root.render(<Shortcuts />))
  async function key(key: string, options: KeyboardEventInit = {}) {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...options,
    })
    await act(async () => window.dispatchEvent(event))
    return event
  }
  await key("ArrowDown", { altKey: true, isComposing: true })
  await key("Process", { altKey: true })
  expect(store.getState().activeConversationId).toBe("1")
  await key("ArrowDown", { altKey: true })
  expect(store.getState().activeConversationId).toBe("2")
  expect(mocks.replace).toHaveBeenCalledWith("?conversationId=2")
  await key("ArrowUp", { altKey: true })
  await key("1", { altKey: true })
  expect(mocks.updateTags).toHaveBeenCalledWith("10", {
    contactId: "20",
    tags: ["New"],
  })
  expect((await key("k", { ctrlKey: true })).defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(container.querySelector("input"))
  await key("]", { altKey: true })
  expect(store.getState().isRightPanelOpen).toBe(false)
  await key("o", { altKey: true })
  expect(store.getState().rightPanelTab).toBe("create")
  expect(store.getState().isRightPanelOpen).toBe(true)
})

test("only live incoming customer text gets interactive phone highlights", async () => {
  const message = {
    id: "m1",
    conversationId: "1",
    workspaceId: "10",
    contact: { id: "20" },
    senderType: "contact",
    messageType: "incoming",
    text: "Call 0912345678",
    createdAt: new Date(),
    deletedAt: null,
  } as never
  await act(async () => root.render(<MessageItem message={message} />))
  expect(
    container.querySelector('button[data-slot="popover-trigger"]'),
  ).not.toBeNull()
  await act(async () =>
    root.render(
      <MessageItem
        message={{ ...(message as object), messageType: "outgoing" } as never}
      />,
    ),
  )
  expect(
    container.querySelector('button[data-slot="popover-trigger"]'),
  ).toBeNull()
  await act(async () =>
    root.render(
      <MessageItem
        message={{ ...(message as object), deletedAt: new Date() } as never}
      />,
    ),
  )
  expect(container.textContent).not.toContain("0912345678")
})

test("Alt+N focuses composer and Alt+R/S/E dispatch bound actions and update local state", async () => {
  mocks.read.mockResolvedValue({})
  mocks.unread.mockResolvedValue({ data: { agentLastReadAt: null } })
  mocks.follow.mockResolvedValue({})
  mocks.unfollow.mockResolvedValue({})
  mocks.archive.mockResolvedValue({})
  await act(async () =>
    root.render(
      <>
        <Shortcuts />
        <textarea data-inbox-composer="true" />
      </>,
    ),
  )
  async function press(key: string) {
    await act(async () =>
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    )
  }
  await press("n")
  expect(store.getState().composerMode).toBe("internal_note")
  expect(document.activeElement).toBe(container.querySelector("textarea"))
  await press("n")
  expect(store.getState().composerMode).toBe("reply")
  await press("r")
  expect(mocks.unread).toHaveBeenCalledWith("10", "1")
  await press("r")
  expect(mocks.read).toHaveBeenCalledWith("10", "1")
  await press("s")
  expect(mocks.follow).toHaveBeenCalledWith("10", "1")
  await press("s")
  expect(mocks.unfollow).toHaveBeenCalledWith("10", "1")
  await press("e")
  expect(mocks.archive).toHaveBeenCalledWith("10", { ids: ["1"] })
  expect(store.getState().conversations.some((c) => c.id === "1")).toBe(false)
})

test("private activity note shows author and amber styling and never renders for guests", async () => {
  const message = {
    id: "100",
    messageType: "activity",
    contentAttributes: { internalNote: true, authorName: "Mai" },
    text: "Call back tomorrow",
    createdAt: new Date(),
  } as never
  await act(async () => root.render(<MessageItem message={message} />))
  expect(container.textContent).toContain("internalNote")
  expect(container.textContent).toContain("Mai")
  expect(container.querySelector(".bg-amber-50")).not.toBeNull()
  await act(async () =>
    root.render(<MessageItem guestDisplay message={message} />),
  )
  expect(container.textContent).toBe("")
})

test("one click captures phone and address into an order without waiting for contact save", async () => {
  await act(async () =>
    root.render(
      <IncomingPhoneText
        contactId="20"
        text={
          "0912345678\n\u0110\u1ecba ch\u1ec9: 12 \u0111\u01b0\u1eddng L\u00ea L\u1ee3i, Qu\u1eadn 1"
        }
        workspaceId="10"
      />,
    ),
  )
  await click("captureOrder")
  expect(store.getState().orderPrefill).toEqual({
    phone: "0912345678",
    address: expect.stringContaining("12"),
    token: expect.any(Number),
  })
  expect(store.getState().rightPanelTab).toBe("create")
  expect(mocks.updatePhone).not.toHaveBeenCalled()
})

vi.mock(
  "../src/features/conversations/actions/pin-conversation.action",
  () => ({ pinConversationAction: vi.fn() }),
)
