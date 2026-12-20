import { Form } from "@chatbotx.io/ui/components/ui/form"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useForm } from "react-hook-form"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { createChatStore } from "../src/features/chat/store/chat-store"
import type { ListConversationItemResource } from "../src/features/conversations/schema/resource"

const mocks = vi.hoisted(() => ({
  updateTags: vi.fn(),
  read: vi.fn(),
  tags: [
    { id: "t1", name: "VIP", color: "#DBEAFE" },
    { id: "t2", name: "New", color: null },
  ],
  toast: vi.fn(),
}))
vi.mock("@/lib/orpc/orpc", () => ({ client: {} }))
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values?.count ? `${key} ${values.count}` : key,
}))
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: mocks.read }),
}))
vi.mock("sonner", () => ({ toast: { error: mocks.toast } }))
vi.mock(
  "../src/features/conversations/actions/read-conversation.action",
  () => ({ readConversationAction: vi.fn() }),
)
vi.mock("../src/features/contacts/actions/update-contact-tag.action", () => ({
  updateContactTagAction: mocks.updateTags,
}))
vi.mock("../src/features/tags/create-tag-dialog", () => ({
  CreateTagDialog: () => null,
}))
vi.mock("../src/features/tags/provider/tag-store-context", () => ({
  useTagStore: (selector: (state: unknown) => unknown) =>
    selector({ tags: mocks.tags, getAllActiveTags: vi.fn() }),
}))
vi.mock("../src/features/contacts/utils", () => ({
  useAvatarUrl: () => undefined,
  getContactInitials: () => "AL",
  getContactAvatarColor: () => "bg-blue-100",
}))
vi.mock("../src/features/inboxes/components/inbox-icon", () => ({
  InboxIcon: () => null,
}))
vi.mock("@chatbotx.io/ui/components/ui/tooltip", () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
  TooltipTrigger: ({ children }: { children: ReactNode }) => children,
  TooltipContent: () => null,
}))
let store = createChatStore()
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    selector: (state: ReturnType<typeof store.getState>) => unknown,
  ) => useStore(store, selector),
}))
const { default: ConversationItem } = await import(
  "../src/features/conversations/conversation-item"
)
const { QuickTagBar } = await import(
  "../src/features/tags/components/quick-tag-bar"
)
const { ConversationQuickRail, InboxUtilityActions } = await import(
  "../src/features/conversations/conversation-quick-rail"
)
const { TagColorField } = await import(
  "../src/features/tags/components/tag-color-field"
)
function ColorForm() {
  const form = useForm({ defaultValues: { color: null as string | null } })
  return (
    <Form {...form}>
      <TagColorField />
      <output>{form.watch("color") ?? "automatic"}</output>
    </Form>
  )
}
const fixture = (overrides = {}) =>
  ({
    id: "1",
    workspaceId: "1",
    contactId: "c1",
    sourceId: "post1",
    contact: {
      id: "c1",
      fullName: "Alice",
      phoneNumber: "0912345678",
      tags: mocks.tags,
    },
    contactInboxes: [],
    messages: [{ id: "m1", messageType: "outgoing", text: "Hello" }],
    unreadCount: 10,
    agentLastReadAt: null,
    contactRepliedAt: new Date(),
    adminRepliedAt: null,
    ...overrides,
  }) as unknown as ListConversationItemResource
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  localStorage.clear()
  mocks.updateTags.mockReset()
  store = createChatStore()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})
async function render(node: ReactNode) {
  await act(async () => root.render(node))
}
async function click(element: Element | null) {
  expect(element).not.toBeNull()
  await act(async () => (element as HTMLElement).click())
}
describe("Inbox compact list and quick tags", () => {
  test("renders unread cap, outgoing arrow, comment, phone and colored tags", async () => {
    await render(
      <ConversationItem conversation={fixture()} onSelect={vi.fn()} />,
    )
    expect(container.textContent).toContain("9+")
    expect(container.querySelector('[aria-label="outgoing"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="comment"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="with_phone"]')).not.toBeNull()
    expect(container.textContent).toContain("VIP")
    expect(container.innerHTML).toContain("background-color")
  })
  test("renders message kind and hides unread/phone when read without phone", async () => {
    await render(
      <ConversationItem
        conversation={fixture({
          sourceId: null,
          unreadCount: 0,
          contact: { fullName: "Alice", tags: [] },
        })}
        onSelect={vi.fn()}
      />,
    )
    expect(container.querySelector('[aria-label="message"]')).not.toBeNull()
    expect(container.querySelector('[role="status"]')).toBeNull()
    expect(container.querySelector('[aria-label="with_phone"]')).toBeNull()
  })
  test("optimistically attaches and detaches tags across every contact conversation", async () => {
    store.setState({
      conversations: [
        fixture({ contact: { id: "c1", tags: [] } }),
        fixture({ id: "2", contact: { id: "c1", tags: [] } }),
      ],
      activeConversationId: "1",
    })
    let resolve: (value: unknown) => void = () => undefined
    mocks.updateTags.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    await render(<QuickTagBar workspaceId="1" />)
    await click(
      Array.from(container.querySelectorAll("button")).find((button) =>
        button.textContent?.startsWith("VIP"),
      ) ?? null,
    )
    expect(
      store
        .getState()
        .conversations.every((item) => item.contact?.tags?.[0]?.id === "t1"),
    ).toBe(true)
    await act(async () => resolve({ data: [mocks.tags[0]] }))
    expect(
      container.querySelector('[aria-pressed="true"]')?.textContent,
    ).toContain("VIP")
    mocks.updateTags.mockResolvedValueOnce({ data: [] })
    await click(container.querySelector('[aria-pressed="true"]'))
    expect(store.getState().conversations[0].contact?.tags).toEqual([])
  })
  test("rolls back optimistic tags after a failed save", async () => {
    store.setState({
      conversations: [fixture({ contact: { id: "c1", tags: [] } })],
      activeConversationId: "1",
    })
    mocks.updateTags.mockResolvedValueOnce({ serverError: "failed" })
    await render(<QuickTagBar workspaceId="1" />)
    await click(container.querySelector("button"))
    expect(store.getState().conversations[0].contact?.tags).toEqual([])
    expect(mocks.toast).toHaveBeenCalled()
  })
  test("increments only once per incoming event and resets on read", () => {
    store.setState({ conversations: [fixture({ unreadCount: 0 })] })
    const message = {
      id: "m2",
      conversationId: "1",
      messageType: "incoming",
      createdAt: new Date(),
    } as Parameters<
      ReturnType<typeof store.getState>["updateConversationViaMessage"]
    >[0]
    store.getState().updateConversationViaMessage(message)
    store.getState().updateConversationViaMessage(message)
    expect(store.getState().conversations[0].unreadCount).toBe(1)
    store.getState().readConversation("1")
    expect(store.getState().conversations[0].unreadCount).toBe(0)
    expect(store.getState().conversations[0].agentLastReadAt).toBeInstanceOf(
      Date,
    )
  })
  test("rail combines toggles, switches kinds, and clears quick filters", async () => {
    await render(<ConversationQuickRail />)
    await click(container.querySelector('[aria-label="unread"]'))
    await click(container.querySelector('[aria-label="comment"]'))
    expect(store.getState().filters).toMatchObject({
      tags: ["unread"],
      kind: "comment",
    })
    await click(container.querySelector('[aria-label="message"]'))
    expect(store.getState().filters.kind).toBe("message")
    await click(container.querySelector('[aria-label="all"]'))
    expect(store.getState().filters).toMatchObject({
      tags: [],
      kind: "all",
      hasPhone: "all",
    })
  })
})

test("color picker selects a preset, accepts hex and clears to automatic", async () => {
  await render(<ColorForm />)
  await click(container.querySelector('button[aria-pressed="false"]'))
  expect(container.querySelector("output")?.textContent).toBe("#DBEAFE")
  const input = container.querySelector("input") as HTMLInputElement
  await act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, "#123456")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  expect(container.querySelector("output")?.textContent).toBe("#123456")
  await click(
    Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "automaticColor",
    ) ?? null,
  )
  expect(container.querySelector("output")?.textContent).toBe("automatic")
})

test("assignee rail toggles mine and unassigned and All clears assignment", async () => {
  await render(<ConversationQuickRail />)
  await click(container.querySelector('[aria-label="mine"]'))
  expect(store.getState().filters.assignedId).toBe("mine")
  expect(
    container.querySelector('[aria-label="all"]')?.getAttribute("aria-pressed"),
  ).toBe("false")
  await click(container.querySelector('[aria-label="unassigned"]'))
  expect(store.getState().filters.assignedId).toBe("unassigned")
  await click(container.querySelector('[aria-label="unassigned"]'))
  expect(store.getState().filters.assignedId).toBe("all")
  await click(container.querySelector('[aria-label="mine"]'))
  await click(container.querySelector('[aria-label="all"]'))
  expect(store.getState().filters.assignedId).toBe("all")
})

test("horizontal rail labels and caps counts; utility actions persist sound preference", async () => {
  const loadInboxCounts = vi.fn()
  store.setState({
    loadInboxCounts,
    inboxCounts: {
      all: 200,
      reminderDue: 0,
      pinned: 0,
      unread: 120,
      noAdminReply: 4,
      mine: 3,
      unassigned: 2,
      followUp: 1,
      withPhone: 0,
      message: 200,
      comment: 0,
    },
    filters: { keyword: "Alice", contactTagIds: ["t1"] },
  })
  await render(
    <>
      <ConversationQuickRail workspaceId="1" />
      <InboxUtilityActions />
    </>,
  )
  expect(loadInboxCounts).toHaveBeenCalledWith("1")
  expect(
    container.querySelector('[aria-label="unread"]')?.textContent,
  ).toContain("99+")
  const nav = container.querySelector("nav")
  expect(nav?.className).toContain("overflow-x-auto")
  expect(nav?.className).not.toContain("bg-slate-900")
  expect(nav?.className).not.toContain("flex-col")
  expect(
    Array.from(nav?.querySelectorAll("button") ?? []).map((button) =>
      button.getAttribute("aria-label"),
    ),
  ).toEqual([
    "all",
    "reminderDue",
    "pinned",
    "unread",
    "noAdminReply",
    "unassigned",
    "mine",
    "with_phone",
    "followUp",
    "message",
    "comment",
    "without_phone",
  ])
  expect(nav?.querySelector('[aria-label="all"]')?.textContent).toBe("allShort")
  expect(nav?.querySelector('[aria-label="mine"]')?.textContent).toContain(
    "mine",
  )
  await click(container.querySelector('[aria-label="soundOn"]'))
  expect(store.getState().soundEnabled).toBe(false)
  expect(localStorage.getItem("chatbotx.inbox.soundEnabled")).toBe("false")
  expect(createChatStore().getState().soundEnabled).toBe(false)
})

test("utility shortcuts popover opens with translated shortcut help", async () => {
  await render(<InboxUtilityActions />)
  await act(() => {
    container
      .querySelector<HTMLButtonElement>('[aria-label="shortcuts"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
  expect(document.body.textContent).toContain("navigateShortcut")
  expect(document.body.textContent).toContain("savedReplyShortcut")
})
