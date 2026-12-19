import {
  buildVietQrUrl,
  DEFAULT_WORKSPACE_INBOX_SETTINGS,
} from "@chatbotx.io/business/inbox-helpers"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { createChatStore } from "../src/features/chat/store/chat-store"
import { BulkConversationBar } from "../src/features/conversations/bulk-conversation-bar"
import { QuickRepliesPopover } from "../src/features/saved-replies/quick-replies-popover"
import { InboxSettingsForm } from "../src/features/workspaces/components/inbox-settings-form"

const mocks = vi.hoisted(() => ({
  settings: vi.fn(),
  bulk: vi.fn(),
  exit: vi.fn(),
  select: vi.fn(),
  send: vi.fn(),
  load: vi.fn(),
  replies: [
    {
      id: "1",
      shortcut: "hello",
      text: "Hello {{ten_khach}} {{sdt}} / {{ten_nhan_vien}} / {{ten_page}}",
      category: "Sales",
      attachments: [
        { url: "https://example.com/one.png", mimeType: "image/png" },
      ],
    },
    {
      id: "2",
      shortcut: "help",
      text: "Support",
      category: "Support",
      attachments: [],
    },
  ],
}))
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values?.count === undefined ? key : `${key} ${values.count}`,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/orpc/orpc", () => ({ client: {} }))
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "3", name: "Mai" } } }),
  },
}))
vi.mock("../src/features/workspaces/actions/inbox-settings.action", () => ({
  updateInboxSettingsAction: mocks.settings,
}))
vi.mock("../src/features/workspaces/actions/seed-inbox-presets.action", () => ({
  seedInboxPresetsAction: vi.fn(),
}))
vi.mock(
  "../src/features/conversations/actions/set-conversation-reminder.action",
  () => ({ setConversationReminderAction: vi.fn() }),
)
vi.mock("../src/features/conversations/actions/mark-all-read.action", () => ({
  markAllReadAction: vi.fn(),
}))
vi.mock("@/features/inboxes/provider/inbox-store-context", async () => {
  const { createContext } = await import("react")
  return {
    InboxStoreContext: createContext(null),
    useInboxStore: (selector: (state: { inboxes: unknown[] }) => unknown) =>
      selector({ inboxes: [] }),
  }
})
vi.mock(
  "../src/features/conversations/actions/bulk-update-conversations.action",
  () => ({ bulkUpdateConversationsAction: mocks.bulk }),
)
vi.mock("../src/features/users/provider/user-store-context", () => ({
  useUserStore: (select: (state: unknown) => unknown) =>
    select({ workspaceMembers: [{ id: "8", user: { id: "3", name: "Mai" } }] }),
}))
vi.mock("../src/features/tags/provider/tag-store-context", () => ({
  useTagStore: (select: (state: unknown) => unknown) =>
    select({ tags: [{ id: "9", name: "VIP" }] }),
}))
vi.mock(
  "../src/features/saved-replies/provider/saved-reply-store-context",
  () => ({
    useSavedReplyStore: (select: (state: unknown) => unknown) =>
      select({
        savedReplies: mocks.replies,
        isLoading: false,
        getAllSavedReplies: mocks.load,
      }),
  }),
)
vi.mock("../src/features/inboxes/provider/inbox-hook", () => ({
  useInboxOptionsByChannel: () => [{ value: "5", label: "Shop" }],
}))
let store = createChatStore()
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    select: (state: ReturnType<typeof store.getState>) => unknown,
  ) => useStore(store, select),
}))
vi.mock("@chatbotx.io/ui/components/ui/popover", () => ({
  Popover: ({ children }: { children: ReactNode }) => children,
  PopoverTrigger: ({ children }: { children: ReactNode }) => children,
  PopoverContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
}))
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        /* No layout in jsdom. */
      }
      unobserve() {
        /* No layout in jsdom. */
      }
      disconnect() {
        /* No layout in jsdom. */
      }
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  store = createChatStore()
  store.setState({
    activeConversationId: "1",
    conversations: [
      {
        id: "1",
        contact: { fullName: "Lan", phoneNumber: "0912345678" },
        contactInboxes: [{ inboxId: "5" }],
      },
    ] as never,
    loadMoreConversations: vi.fn(),
    loadInboxCounts: vi.fn(),
  })
  mocks.settings.mockResolvedValue({ data: DEFAULT_WORKSPACE_INBOX_SETTINGS })
  mocks.bulk.mockResolvedValue({ data: { updatedCount: 2 } })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})
async function click(label: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (item) =>
      item.textContent === label || item.getAttribute("aria-label") === label,
  )
  expect(button, label).toBeDefined()
  await act(async () => button?.click())
}
test("saved replies filter categories, interpolate live context and queue or quick-send images", async () => {
  await act(async () =>
    root.render(
      <QuickRepliesPopover
        inputValue="/"
        onQuickSend={mocks.send}
        onSelect={mocks.select}
      >
        <button type="button">Composer</button>
      </QuickRepliesPopover>,
    ),
  )
  expect(container.textContent).toContain("Hello Lan 0912345678 / Mai / Shop")
  await click("Sales")
  expect(container.textContent).not.toContain("help")
  const reply = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.includes("Hello Lan"),
  )
  await act(async () => reply?.click())
  expect(mocks.select).toHaveBeenCalledWith(
    "Hello Lan 0912345678 / Mai / Shop",
    mocks.replies[0].attachments,
  )
  await click("inboxPass2.sendNow")
  expect(mocks.send).toHaveBeenCalledWith(
    "Hello Lan 0912345678 / Mai / Shop",
    mocks.replies[0].attachments,
  )
})
test("bulk bar dispatches selected IDs and scoped tag/assignee then refreshes counts", async () => {
  await act(async () =>
    root.render(
      <BulkConversationBar
        onExit={mocks.exit}
        onSelectAll={mocks.select}
        selected={["1", "2"]}
        workspaceId="10"
      />,
    ),
  )
  expect(container.textContent).toContain("selected 2")
  await click("markRead")
  expect(mocks.bulk).toHaveBeenCalledWith("10", {
    conversationIds: ["1", "2"],
    action: "mark_read",
  })
  expect(store.getState().loadInboxCounts).toHaveBeenCalledWith("10")
  await click("VIP")
  expect(mocks.bulk).toHaveBeenLastCalledWith("10", {
    conversationIds: ["1", "2"],
    action: "add_tag",
    tagName: "VIP",
  })
  await click("Mai")
  expect(mocks.bulk).toHaveBeenLastCalledWith("10", {
    conversationIds: ["1", "2"],
    action: "assign",
    assignedUserId: "3",
  })
  await click("archive")
  expect(mocks.bulk).toHaveBeenLastCalledWith("10", {
    conversationIds: ["1", "2"],
    action: "archive",
  })
  expect(mocks.exit).toHaveBeenCalledTimes(4)
})
test("settings render live QR, toggle assignment member and persist all settings", async () => {
  const settings = structuredClone(DEFAULT_WORKSPACE_INBOX_SETTINGS)
  settings.vietQr = {
    ...settings.vietQr,
    enabled: true,
    bankBin: "970436",
    accountNumber: "123456",
    accountName: "MAI",
    notePrefix: "SHOP",
  }
  await act(async () =>
    root.render(
      <InboxSettingsForm
        initialSettings={settings}
        members={[{ id: "3", name: "Mai" }]}
        workspaceId="10"
      />,
    ),
  )
  expect(container.querySelector("img")?.getAttribute("src")).toBe(
    buildVietQrUrl({ ...settings.vietQr, addInfo: "SHOP", amount: 10_000 }),
  )
  const member = container.querySelector("#assign-member-3") as HTMLInputElement
  await act(async () => member.click())
  const mode = container.querySelector(
    'input[value="phone_only"]',
  ) as HTMLInputElement
  await act(async () => mode.click())
  await act(async () =>
    container
      .querySelector("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  )
  expect(mocks.settings).toHaveBeenCalledWith("10", {
    ...settings,
    autoAssign: { ...settings.autoAssign, agentUserIds: ["3"] },
    facebookComments: { autoHideMode: "phone_only" },
  })
})
test("presence, note mode and order prefill are independently stored and cleared", () => {
  store.getState().setPresence({
    onlineUserIds: ["3"],
    viewersByConversation: { "1": [{ userId: "3", name: "Mai" }] },
  })
  store.getState().setComposerMode("internal_note")
  store
    .getState()
    .setOrderPrefill({ phone: "0912345678", address: "12 Street", token: 1 })
  expect(store.getState().onlineUserIds).toEqual(["3"])
  expect(store.getState().orderPrefill?.address).toBe("12 Street")
  store.getState().clearOrderPrefill()
  expect(store.getState().orderPrefill).toBeNull()
  store.getState().setActiveConversationId("2")
  expect(store.getState().composerMode).toBe("reply")
})
