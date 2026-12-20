import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useForm } from "react-hook-form"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { createChatStore } from "../src/features/chat/store/chat-store"

vi.mock("../src/features/workspaces/actions/inbox-settings.action", () => ({
  getInboxSettingsAction: vi.fn(async () => undefined),
}))
const mocks = vi.hoisted(() => ({
  directSend: vi.fn(),
  products: [] as {
    id: string
    name: string
    price: string
    stock: number
    imageUrl: string
  }[],
  send: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  setValue: vi.fn(),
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
vi.mock("@/features/tenant", () => ({
  useTenantSettings: () => ({ wsUrl: "localhost" }),
}))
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
let chatStore = createChatStore()
vi.mock("@/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    select: (s: ReturnType<typeof chatStore.getState>) => unknown,
  ) => useStore(chatStore, select),
}))
vi.mock("@/features/messages/actions/create-message.action", () => ({
  createMessageAction: mocks.directSend,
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
    mocks.setValue = vi.fn(form.setValue)
    form.setValue = mocks.setValue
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
        products: mocks.products,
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
  mocks.products = []
  mocks.directSend.mockResolvedValue({ data: {} })
  chatStore = createChatStore()
  chatStore.setState({
    conversations: [mocks.conversation] as never,
    activeConversationId: "10",
    updateConversation: mocks.update,
  })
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
  await act(async () => chatStore.getState().setRightPanelTab("orders"))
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

test("pastes a clipboard image with preview and validation, rejecting oversized images", async () => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:pasted") }),
  )
  await act(async () => root.render(<MessageInput />))
  const textarea = container.querySelector("textarea") as HTMLTextAreaElement
  async function paste(file: File) {
    const event = new Event("paste", { bubbles: true, cancelable: true })
    Object.defineProperty(event, "clipboardData", {
      value: { items: [{ type: file.type, getAsFile: () => file }] },
    })
    await act(async () => textarea.dispatchEvent(event))
    return event
  }
  const file = new File(["image"], "clipboard.png", { type: "image/png" })
  expect((await paste(file)).defaultPrevented).toBe(true)
  expect(mocks.setValue).toHaveBeenCalledWith(
    "files",
    [expect.objectContaining({ preview: "blob:pasted" })],
    { shouldValidate: true },
  )
  mocks.setValue.mockClear()
  const oversized = new File(
    [new Uint8Array(5 * 1024 * 1024 + 1)],
    "large.png",
    { type: "image/png" },
  )
  await paste(oversized)
  expect(mocks.setValue).not.toHaveBeenCalled()
})

test("composer note mode submits private text without triggering customer-send collision", async () => {
  await act(async () => root.render(<MessageInput />))
  await click("inboxPass2.internalNote")
  expect(chatStore.getState().composerMode).toBe("internal_note")
  expect(container.textContent).toContain("inboxPass2.noteHint")
  await submit()
  expect(mocks.setValue).toHaveBeenCalledWith("isInternalNote", true)
  expect(mocks.send).toHaveBeenCalledOnce()
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
})

test("clipboard appends every image and preserves images already queued", async () => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:multi"),
      revokeObjectURL: vi.fn(),
    }),
  )
  await act(async () => root.render(<MessageInput />))
  const files = [
    new File(["1"], "1.png", { type: "image/png" }),
    new File(["2"], "2.png", { type: "image/png" }),
  ]
  async function paste(incoming: File[]) {
    const event = new Event("paste", { bubbles: true, cancelable: true })
    Object.defineProperty(event, "clipboardData", {
      value: {
        items: incoming.map((file) => ({
          type: file.type,
          getAsFile: () => file,
        })),
      },
    })
    await act(async () =>
      container.querySelector("textarea")?.dispatchEvent(event),
    )
  }
  await paste(files)
  expect(mocks.setValue).toHaveBeenLastCalledWith(
    "files",
    expect.arrayContaining(files),
    { shouldValidate: true },
  )
  await paste([new File(["3"], "3.png", { type: "image/png" })])
  const lastFiles = mocks.setValue.mock.calls
    .filter(([key]) => key === "files")
    .at(-1)?.[1] as File[]
  expect(lastFiles).toHaveLength(3)
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
})

test("order prefill populates customer phone and address then clears the one-shot payload", async () => {
  chatStore.setState({
    rightPanelTab: "create",
    orderPrefill: { phone: "0912345678", address: "12 Street", token: 1 },
  })
  await act(async () =>
    root.render(
      <InboxOrdersPanel
        contact={{ id: "2", fullName: "Buyer", customFields: [] } as never}
        conversationId="10"
        information={null}
        onContactRefresh={vi.fn()}
        workspaceId="1"
      />,
    ),
  )
  expect(
    (container.querySelector("#ssm-order-2") as HTMLInputElement).value,
  ).toBe("0912345678")
  expect(
    (container.querySelector("#ssm-order-3") as HTMLTextAreaElement).value,
  ).toBe("12 Street")
  expect(chatStore.getState().orderPrefill).toBeNull()
})

test("product quick-send passes through the same assignment collision guard", async () => {
  mocks.products = [
    {
      id: "p1",
      name: "Tea",
      price: "50000",
      stock: 4,
      imageUrl: "https://example.com/tea.png",
    },
  ]
  await act(async () => root.render(<MessageInput />))
  const button = container.querySelector(
    '[aria-label="products"]',
  ) as HTMLButtonElement
  await act(async () => button.click())
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)))
  const product = Array.from(document.querySelectorAll("button")).find((item) =>
    item.textContent?.includes("Tea"),
  )
  expect(product).toBeDefined()
  await act(async () => product?.click())
  expect(mocks.directSend).not.toHaveBeenCalled()
  await click("sendAnyway")
  expect(mocks.directSend).toHaveBeenCalledWith("1", "10", {
    text: "productCard: Tea",
    externalAttachments: [{ url: "https://example.com/tea.png" }],
  })
})

vi.mock("../src/features/messages/actions/suggest-replies.action", () => ({
  suggestRepliesAction: vi.fn(),
}))

vi.mock(
  "../src/features/media-library/actions/list-media-assets.action",
  () => ({ listMediaAssetsAction: vi.fn() }),
)

vi.mock(
  "../src/features/media-library/actions/create-media-asset.action",
  () => ({ createMediaAssetAction: vi.fn() }),
)

vi.mock(
  "../src/features/media-library/actions/delete-media-asset.action",
  () => ({ deleteMediaAssetAction: vi.fn() }),
)

vi.mock(
  "../src/features/media-library/actions/upload-media-image.action",
  () => ({ uploadMediaImageAction: vi.fn() }),
)
