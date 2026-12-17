import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useForm } from "react-hook-form"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

vi.mock("@/lib/auth/auth-client", () => ({
  authClient: { useSession: () => ({ data: { user: { id: "3" } } }) },
}))
vi.mock("@/features/users/provider/user-store-context", () => ({
  useUserStore: (selector: (state: unknown) => unknown) =>
    selector({ workspaceMembers: [] }),
}))

const mocks = vi.hoisted(() => ({
  createNote: vi.fn(),
  sendMessage: vi.fn(),
  list: vi.fn(),
  status: vi.fn(),
  remote: vi.fn(),
}))
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values?.count === undefined ? key : `${key} ${values.count}`,
}))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock(
  "../src/features/contact-notes/actions/create-contact-note.action",
  () => ({ createContactNoteAction: mocks.createNote }),
)
vi.mock("../src/features/messages/actions/create-message.action", () => ({
  createMessageAction: mocks.sendMessage,
}))
vi.mock("@next-safe-action/adapter-react-hook-form/hooks", () => ({
  useHookFormAction: (
    action: (input: unknown) => Promise<unknown>,
    _resolver: unknown,
    options: { actionProps: { onSuccess: (value: unknown) => void } },
  ) => {
    const form = useForm({ defaultValues: { text: "" } })
    return {
      form,
      resetFormAndAction: () => form.reset(),
      handleSubmitWithAction: form.handleSubmit(async (data) => {
        const result = await action(data)
        options.actionProps.onSuccess({ data: result })
      }),
    }
  },
}))
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (selector: (state: unknown) => unknown) =>
    selector({ messages: [], conversations: [] }),
}))
vi.mock("@/lib/orpc/orpc", () => ({
  client: {
    inboxOrdersAPIs: { list: mocks.list },
    integrationSmartSalesAPIs: {
      getIntegrationStatus: mocks.status,
      customerOrders: mocks.remote,
    },
  },
}))
const { AddContactForm } = await import(
  "../src/features/contact-notes/add-contact-note-form"
)
const { InboxOrdersPanel } = await import(
  "../src/features/inbox-orders/components/orders-panel"
)
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        /* jsdom has no layout engine. */
      }
      unobserve() {
        /* jsdom has no layout engine. */
      }
      disconnect() {
        /* jsdom has no layout engine. */
      }
    },
  )
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  mocks.status.mockResolvedValue({ connected: true, isActive: true })
  mocks.list.mockResolvedValue([])
  mocks.remote.mockResolvedValue({ orders: [] })
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})
async function render(node: ReactNode) {
  await act(async () => root.render(node))
}
async function typeNote(text: string) {
  const textarea = container.querySelector("textarea") as HTMLTextAreaElement
  await act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(textarea, text)
    textarea.dispatchEvent(new Event("input", { bubbles: true }))
  })
  return textarea
}
test("inline notes submit on Enter and leave Shift+Enter, IME and empty input alone", async () => {
  const onSuccess = vi.fn()
  mocks.createNote.mockResolvedValue({ id: "n1", text: "A note" })
  await render(
    <AddContactForm
      contactId="c1"
      inline
      onCancel={vi.fn()}
      onSuccess={onSuccess}
      workspaceId="1"
    />,
  )
  const textarea = await typeNote("A note")
  await act(async () =>
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        shiftKey: true,
        bubbles: true,
      }),
    ),
  )
  await act(async () =>
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
      }),
    ),
  )
  expect(mocks.createNote).not.toHaveBeenCalled()
  await act(async () =>
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    ),
  )
  expect(mocks.createNote).toHaveBeenCalledWith("1", "c1", { text: "A note" })
  expect(onSuccess).toHaveBeenCalledWith({ id: "n1", text: "A note" })
  expect(textarea.value).toBe("")
  mocks.createNote.mockClear()
  await act(async () =>
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    ),
  )
  expect(mocks.createNote).not.toHaveBeenCalled()
})
test("Information contains order cards and confirmation with exactly two tabs", async () => {
  const order = {
    id: "o1",
    sellerName: "Verified Seller",
    externalOrderCode: "ORDER-1",
    externalOrderId: "r1",
    customerName: "Alice",
    customerPhone: "0912345678",
    customerAddress: "12 Street",
    note: "Call first",
    total: 820_000,
    codAmount: 800_000,
    status: "synced",
    items: [{ productName: "Shirt", quantity: 2 }],
    createdAt: new Date().toISOString(),
  }
  mocks.list.mockResolvedValue([order])
  mocks.sendMessage.mockResolvedValue({ data: {} })
  await render(
    <InboxOrdersPanel
      contact={
        {
          id: "c1",
          fullName: "Alice",
          phoneNumber: "",
          customFields: [],
        } as never
      }
      conversationId="conv1"
      information={<div>Contact information</div>}
      onContactRefresh={vi.fn()}
      workspaceId="1"
    />,
  )
  expect(
    Array.from(container.querySelectorAll('[role="tab"]')).map(
      (tab) => tab.textContent,
    ),
  ).toEqual(["informationTab1", "createTab"])
  expect(container.textContent).toContain("Contact information")
  expect(container.textContent).toContain("#ORDER-1")
  expect(container.textContent).toContain("Alice")
  expect(container.textContent).toContain("Call first")
  expect(container.innerHTML).toContain("bg-[#0B74E5]")
  const confirm = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent === "confirm",
  )
  expect(confirm).toBeDefined()
  await act(async () => confirm?.click())
  expect(mocks.sendMessage).toHaveBeenCalledWith("1", "conv1", {
    text: "confirmation",
  })
  expect(container.textContent).toContain("seller: Verified Seller")
})

test("deduplicates synced remote orders by ID and code in the Information count", async () => {
  mocks.list.mockResolvedValue([
    {
      id: "o1",
      externalOrderId: "r1",
      externalOrderCode: "CODE-1",
      customerName: "Alice",
      status: "synced",
      items: [],
      total: 1,
      codAmount: 1,
      createdAt: new Date().toISOString(),
    },
  ])
  const remote = (id: string, code: string) => ({
    id,
    code,
    status: "confirmed",
    items: [],
    total: 1,
    moneyToCollect: 1,
    createdAt: new Date().toISOString(),
  })
  mocks.remote.mockResolvedValue({
    orders: [
      remote("r1", "CODE-1"),
      remote("r2", "CODE-1"),
      remote("r3", "CODE-3"),
      remote("r3", "CODE-3"),
    ],
  })
  await render(
    <InboxOrdersPanel
      contact={
        { id: "c1", phoneNumber: "0912345678", customFields: [] } as never
      }
      conversationId="conv1"
      information={<div>Contact</div>}
      onContactRefresh={vi.fn()}
      workspaceId="1"
    />,
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 450))
  })
  expect(container.querySelector('[role="tab"]')?.textContent).toBe(
    "informationTab2",
  )
  expect(container.querySelectorAll("article")).toHaveLength(2)
  expect(container.textContent).toContain("CODE-3")
})
