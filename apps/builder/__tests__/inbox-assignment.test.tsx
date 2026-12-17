import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useForm } from "react-hook-form"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  conversation: {
    id: "10",
    workspaceId: "1",
    assignedUserId: "4",
    assignedInboxTeamId: null,
    assignedUser: { id: "4", name: "Other Agent" },
    contactInboxes: [],
    botEnabled: false,
  },
}))
vi.mock("next-intl", () => {
  const translate = (key: string, values?: Record<string, unknown>) =>
    values?.name ? `${key}: ${values.name}` : key
  return { useTranslations: () => translate }
})
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: { useSession: () => ({ data: { user: { id: "3" } } }) },
}))
vi.mock("@/features/users/provider/user-store-context", () => ({
  useUserStore: (select: (s: unknown) => unknown) =>
    select({
      workspaceMembers: [
        { user: { id: "3", name: "Me" } },
        { user: { id: "4", name: "Other Agent" } },
      ],
    }),
}))
vi.mock("@/features/chat/store/chat-store-provider", () => ({
  useChatStore: (select: (s: unknown) => unknown) =>
    select({
      conversations: [mocks.conversation],
      activeConversationId: "10",
      messages: [],
      updateConversation: mocks.update,
      appendMessage: vi.fn(),
      setReplyToMessage: vi.fn(),
    }),
}))
vi.mock("@/features/messages/actions/create-message.action", () => ({
  createMessageAction: vi.fn(),
}))
vi.mock("@/features/conversations/actions/disable-bot.action", () => ({
  disableBotAction: vi.fn(),
}))
vi.mock("next-safe-action/hooks", () => ({
  useAction: () => ({ execute: vi.fn() }),
}))
vi.mock("@next-safe-action/adapter-react-hook-form/hooks", () => ({
  useHookFormAction: () => {
    const form = useForm({ defaultValues: { text: "Hello", files: [] } })
    return {
      form,
      handleSubmitWithAction: mocks.send,
      resetFormAndAction: vi.fn(),
    }
  },
}))
vi.mock("@/features/inboxes/provider/inbox-hook", () => ({
  useInboxOptionsByChannel: () => [],
}))
vi.mock("@/features/inboxes/components/inbox-icon", () => ({
  InboxIcon: () => null,
}))
vi.mock("@/features/saved-replies/quick-replies-popover", () => ({
  QuickRepliesPopover: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("../src/features/messages/components/input-menu", () => ({
  InputMenu: () => null,
}))
vi.mock("../src/features/messages/components/file-upload", () => ({
  FileUploadPreview: () => null,
}))
vi.mock("@/lib/orpc/orpc", () => ({
  client: {
    inboxOrdersAPIs: {
      list: vi.fn(async () => [
        {
          id: "20",
          sellerName: "Verified Seller",
          status: "synced",
          items: [],
          total: 100,
          codAmount: 100,
          createdAt: new Date(),
        },
      ]),
      create: mocks.create,
    },
    integrationSmartSalesAPIs: {
      getIntegrationStatus: vi.fn(async () => ({
        connected: true,
        isActive: true,
      })),
      catalog: vi.fn(async () => ({
        warehouseId: "w",
        warehouses: [{ id: "w", name: "Main" }],
        products: [],
      })),
      customerOrders: vi.fn(async () => ({ orders: [] })),
    },
  },
}))
const { MessageInput } = await import(
  "../src/features/messages/components/message-input"
)
const { InboxOrdersPanel } = await import(
  "../src/features/inbox-orders/components/orders-panel"
)
const { useAssignmentCollision } = await import(
  "../src/features/conversations/assignment-collision"
)
const { isAssignedToAnotherAgent, assigneeDisplayName } = await import(
  "../src/features/conversations/utils/assignee"
)
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.clearAllMocks()
  mocks.conversation.assignedUserId = "4"
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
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
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})
async function click(text: string) {
  const button = Array.from(document.querySelectorAll("button")).find(
    (item) => item.textContent === text,
  )
  expect(button).toBeDefined()
  await act(async () => button?.click())
}
async function submit() {
  await act(() => {
    container
      .querySelector("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  })
}
test("MessageInput warns, cancels, then confirms only once per conversation assignee", async () => {
  await act(async () => root.render(<MessageInput />))
  expect(container.textContent).toContain("assignmentWarning: Other Agent")
  await submit()
  expect(mocks.send).not.toHaveBeenCalled()
  await click("collisionCancel")
  expect(mocks.send).not.toHaveBeenCalled()
  await submit()
  await click("sendAnyway")
  expect(mocks.send).toHaveBeenCalledTimes(1)
  await submit()
  expect(mocks.send).toHaveBeenCalledTimes(2)
  mocks.conversation.assignedUserId = "5"
  await act(async () => root.render(<MessageInput />))
  await submit()
  expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
  expect(mocks.send).toHaveBeenCalledTimes(2)
})
test("Create Order displays collision warning, selected assignee seller and persisted seller card", async () => {
  await act(async () =>
    root.render(
      <InboxOrdersPanel
        contact={
          {
            id: "2",
            fullName: "Buyer",
            phoneNumber: "0901234567",
            customFields: [],
          } as never
        }
        conversationId="10"
        information={<p>Info</p>}
        onContactRefresh={vi.fn()}
        workspaceId="1"
      />,
    ),
  )
  expect(container.textContent).toContain("seller: Verified Seller")
  expect(container.textContent).toContain("assignedStaff: Other Agent")
  await click("createTab")
  expect(container.textContent).toContain("assignmentWarning: Other Agent")
  expect(
    container.querySelector('[aria-label="seller"]')?.textContent,
  ).toContain("Other Agent")
  await submit()
  expect(mocks.create).not.toHaveBeenCalled()
  expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
  await click("collisionCancel")
  expect(mocks.create).not.toHaveBeenCalled()
})
function GuardHarness({ assignedUserId }: { assignedUserId: string | null }) {
  const collision = useAssignmentCollision(
    { id: "10", assignedUserId },
    "3",
    "order",
  )
  return (
    <>
      {collision.banner}
      <button onClick={() => collision.guard(mocks.create)} type="button">
        Create
      </button>
    </>
  )
}
test("order confirmation runs once and a different assignee requires fresh confirmation", async () => {
  await act(async () => root.render(<GuardHarness assignedUserId="4" />))
  await click("Create")
  await click("createAnyway")
  await click("Create")
  expect(mocks.create).toHaveBeenCalledTimes(2)
  await act(async () => root.render(<GuardHarness assignedUserId="5" />))
  await click("Create")
  expect(mocks.create).toHaveBeenCalledTimes(2)
  await click("createAnyway")
  expect(mocks.create).toHaveBeenCalledTimes(3)
})
test("same agent, team-only and unassigned conversations have no collision", () => {
  expect(isAssignedToAnotherAgent({ assignedUserId: "3" }, "3")).toBe(false)
  expect(isAssignedToAnotherAgent({ assignedUserId: null }, "3")).toBe(false)
  expect(isAssignedToAnotherAgent(null, "3")).toBe(false)
  expect(
    assigneeDisplayName({ assignedUser: { email: "agent@example.com" } }),
  ).toBe("agent@example.com")
})
