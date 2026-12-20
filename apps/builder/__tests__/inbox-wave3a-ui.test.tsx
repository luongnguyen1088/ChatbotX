import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { FormProvider, type UseFormReturn, useForm } from "react-hook-form"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { useStore } from "zustand"
import { createStore } from "zustand/vanilla"
import messages from "../messages/en.json"
import {
  type ConversationFilters,
  createChatStore,
} from "../src/features/chat/store/chat-store"
import { DuplicatePhoneAlert } from "../src/features/conversations/components/duplicate-phone-alert"
import { ConversationFilter } from "../src/features/conversations/conversation-filter"
import { ConversationQuickRail } from "../src/features/conversations/conversation-quick-rail"
import { InboxStoreContext } from "../src/features/inboxes/provider/inbox-store-context"
import { MediaLibraryPopover } from "../src/features/media-library/media-library-popover"
import { SmartReplyPopover } from "../src/features/messages/components/smart-reply-popover"
import { UpdateWorkspaceMemberForm } from "../src/features/workspace-members/components/update-workspace-member"
import type { InviteWorkspaceMemberRequest } from "../src/features/workspace-members/schema/mutation"
import type { WorkspaceMemberResource } from "../src/features/workspace-members/schema/resource"

const datePattern = /^\d{4}-\d{2}-\d{2}$/
const mocks = vi.hoisted(() => ({
  duplicates: vi.fn(),
  suggest: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  upload: vi.fn(),
  update: vi.fn(),
  find: vi.fn(),
  insert: vi.fn(),
  send: vi.fn(),
  toast: vi.fn(),
}))
vi.mock("@/env", () => ({ isCommunity: () => false }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({
  toast: { error: mocks.toast, success: mocks.toast },
}))
vi.mock("@/lib/orpc/orpc", () => ({
  client: {
    conversationsAPI: { findConversationAuthenticatedAPI: mocks.find },
  },
}))
vi.mock("next-intl", () => ({
  useTranslations:
    (namespace = "") =>
    (key: string, values?: Record<string, unknown>) => {
      let value: unknown = messages
      for (const part of [namespace, key]
        .filter(Boolean)
        .join(".")
        .split(".")) {
        value = (value as Record<string, unknown>)?.[part]
      }
      return String(value ?? key).replace(/\{(\w+)\}/g, (_, name) =>
        String(values?.[name] ?? ""),
      )
    },
  useFormatter: () => ({
    dateTime: (date: Date) => date.toISOString().slice(0, 10),
  }),
}))
vi.mock(
  "../src/features/conversations/actions/get-duplicate-phone-contacts.action",
  () => ({ getDuplicatePhoneContactsAction: mocks.duplicates }),
)
vi.mock("../src/features/messages/actions/suggest-replies.action", () => ({
  suggestRepliesAction: mocks.suggest,
}))
vi.mock(
  "../src/features/media-library/actions/list-media-assets.action",
  () => ({ listMediaAssetsAction: mocks.list }),
)
vi.mock(
  "../src/features/media-library/actions/create-media-asset.action",
  () => ({ createMediaAssetAction: mocks.create }),
)
vi.mock(
  "../src/features/media-library/actions/delete-media-asset.action",
  () => ({ deleteMediaAssetAction: mocks.remove }),
)
vi.mock(
  "../src/features/media-library/actions/upload-media-image.action",
  () => ({ uploadMediaImageAction: mocks.upload }),
)
vi.mock(
  "../src/features/workspace-members/actions/update-workspace-member.action",
  () => ({ updateWorkspaceMemberAction: mocks.update }),
)
let memberForm: UseFormReturn<InviteWorkspaceMemberRequest>
vi.mock("@next-safe-action/adapter-react-hook-form/hooks", () => ({
  useHookFormAction: (
    _action: unknown,
    _resolver: unknown,
    options: {
      formProps: Parameters<typeof useForm<InviteWorkspaceMemberRequest>>[0]
    },
  ) => {
    const form = useForm<InviteWorkspaceMemberRequest>(options.formProps)
    memberForm = form
    return {
      form,
      handleSubmitWithAction: form.handleSubmit(mocks.update),
      resetFormAndAction: () => form.reset(),
    }
  },
}))
vi.mock("../src/features/inboxes/provider/inbox-hook", () => ({
  useConfiguredInboxTypeOptions: () => [],
  useInboxOptionsByChannel: () => [],
}))
vi.mock("../src/features/users/provider/user-hook", () => ({
  useContactAssigneeOptions: () => [],
}))
vi.mock("../src/features/tags/provider/tag-hook", () => ({
  useTagSelectOptions: () => [
    { label: "VIP", value: "1" },
    { label: "Recruitment", value: "2" },
  ],
}))
vi.mock("../src/features/contacts/components/contact-filter-dialog", () => ({
  ContactFilterDialog: () => null,
}))
vi.mock("../src/features/conversations/conversation-inbox-filter", () => ({
  ConversationInboxFilter: () => null,
}))
vi.mock("@chatbotx.io/ui/components/form/select-field", () => ({
  SelectField: () => null,
}))
vi.mock("@chatbotx.io/ui/components/form/combobox-field", () => ({
  ComboboxField: () => null,
}))
vi.mock("@chatbotx.io/ui/components/form/multi-select-field", async () => {
  const { useFormContext } = await import("react-hook-form")
  return {
    MultiSelectField: ({
      name,
      label,
      options,
    }: {
      name: string
      label: string
      options: { value: string; label: string }[]
    }) => {
      const form = useFormContext()
      return (
        <label>
          {label}
          <select
            aria-label={label}
            multiple
            onChange={(event) =>
              form.setValue(
                name,
                Array.from(event.target.selectedOptions).map(
                  (option) => option.value,
                ),
              )
            }
            value={form.watch(name) ?? []}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )
    },
  }
})
// Keep controlled open/close behavior, while avoiding jsdom pointer/portal differences.
vi.mock("@chatbotx.io/ui/components/ui/popover", async () => {
  const { createContext, useContext, cloneElement } = await import("react")
  const Context = createContext<{
    open: boolean
    onOpenChange: (open: boolean) => void
  }>({
    open: false,
    onOpenChange: (_open: boolean) => undefined,
  })
  return {
    Popover: ({
      children,
      open,
      onOpenChange,
    }: {
      children: ReactNode
      open: boolean
      onOpenChange: (open: boolean) => void
    }) => <Context value={{ open, onOpenChange }}>{children}</Context>,
    PopoverTrigger: ({ children }: { children: React.ReactElement }) => {
      const state = useContext(Context)
      return cloneElement(
        children as React.ReactElement<{ onClick: () => void }>,
        { onClick: () => state.onOpenChange(!state.open) },
      )
    },
    PopoverContent: ({ children }: { children: ReactNode }) =>
      useContext(Context).open ? <div>{children}</div> : null,
  }
})
let store = createChatStore()
vi.mock("../src/features/chat/store/chat-store-provider", () => ({
  useChatStore: (
    selector: (state: ReturnType<typeof store.getState>) => unknown,
  ) => useStore(store, selector),
}))
let root: Root
let container: HTMLDivElement
let filterForm: UseFormReturn<ConversationFilters>
function Filters() {
  const form = useForm<ConversationFilters>({
    defaultValues: store.getState().filters,
  })
  filterForm = form
  return (
    <FormProvider {...form}>
      <ConversationFilter />
    </FormProvider>
  )
}
async function render(node: ReactNode) {
  await act(async () => root.render(node))
}
async function click(label: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (element) =>
      element.getAttribute("aria-label") === label ||
      element.textContent === label,
  )
  expect(button, label).toBeDefined()
  await act(async () => button?.click())
}
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250))
  })
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        /* No browser layout. */
      }
      unobserve() {
        /* No browser layout. */
      }
      disconnect() {
        /* No browser layout. */
      }
    },
  )
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  store = createChatStore()
  store.setState({ loadInboxCounts: vi.fn() })
  mocks.list.mockImplementation(async (_workspaceId, input) => ({
    data: [
      {
        id: "1",
        name: "Price sheet",
        category: "price_list",
        url: "https://example.com/price.png",
      },
      {
        id: "2",
        name: "Shoe",
        category: "product",
        url: "https://example.com/shoe.png",
      },
    ].filter((asset) => !input.category || asset.category === input.category),
  }))
  mocks.duplicates.mockResolvedValue({
    data: {
      totalMatches: 3,
      accessibleMatches: [
        {
          conversationId: "2",
          contactName: "Lan",
          inboxName: "Page two",
          orderCount: 4,
          lastActivityAt: new Date("2026-12-01"),
        },
      ],
      restrictedMatchCount: 2,
      normalizedPhone: "090***123",
    },
  })
  mocks.find.mockResolvedValue({ data: { id: "2", messages: [] } })
  mocks.suggest.mockResolvedValue({
    data: {
      mode: "local",
      suggestions: [
        { title: "Price", text: "How can I help?", source: "saved_reply" },
      ],
    },
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe("Wave 3A builder UI", () => {
  test("advanced filters support ALL/ANY, excluded tags, date presets and reset", async () => {
    await render(<Filters />)
    await click("Quick filters")
    await click("Match all")
    expect(filterForm.getValues("tagMatchMode")).toBe("all")
    await click("Match any")
    expect(filterForm.getValues("tagMatchMode")).toBe("any")
    const exclude = container.querySelector(
      'select[aria-label="Exclude tags"]',
    ) as HTMLSelectElement
    act(() => {
      exclude.options[1].selected = true
      exclude.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(filterForm.getValues("excludeContactTagIds")).toEqual(["2"])
    await click("7 days")
    expect(filterForm.getValues("dateFrom")).toMatch(datePattern)
    expect(filterForm.getValues("dateTo")).toBeTruthy()
    await click("Reset filters")
    expect(filterForm.getValues("excludeContactTagIds")).toEqual([])
    expect(filterForm.getValues("dateFrom")).toBe("")
  })
  test("pinned rail displays count and toggles the pinned filter", async () => {
    store.setState({ inboxCounts: { pinned: 7 } as never })
    await render(<ConversationQuickRail />)
    const chip = container.querySelector('button[aria-label="Pinned"]')
    expect(chip?.textContent).toContain("7")
    await click("Pinned")
    expect(store.getState().filters.tags).toEqual(["pinned"])
    await click("Pinned")
    expect(store.getState().filters.tags).toEqual([])
  })
  test("duplicate alert lists accessible matches, opens unloaded conversations and only counts restricted matches", async () => {
    await render(
      <DuplicatePhoneAlert
        conversationId="1"
        phoneNumber="090***123"
        workspaceId="1"
      />,
    )
    expect(container.textContent).toContain("Page two")
    expect(container.textContent).toContain("Lan")
    expect(container.textContent).toContain("4 orders")
    expect(container.textContent).toContain("2 more conversations")
    expect(container.textContent).not.toContain("090")
    await click("Open conversation")
    expect(mocks.find).toHaveBeenCalledWith({ id: "2", workspaceId: "1" })
    expect(store.getState().activeConversationId).toBe("2")
  })
  test("duplicate alert ignores a stale response after switching contacts", async () => {
    let resolve: (value: unknown) => void = () => undefined
    mocks.duplicates
      .mockReturnValueOnce(
        new Promise((done) => {
          resolve = done
        }),
      )
      .mockResolvedValueOnce({ data: { totalMatches: 0 } })
    await render(
      <DuplicatePhoneAlert
        conversationId="1"
        phoneNumber="090"
        workspaceId="1"
      />,
    )
    await render(
      <DuplicatePhoneAlert
        conversationId="2"
        phoneNumber="091"
        workspaceId="1"
      />,
    )
    await act(async () =>
      resolve({
        data: {
          totalMatches: 1,
          accessibleMatches: [{ conversationId: "3", contactName: "Stale" }],
          restrictedMatchCount: 0,
        },
      }),
    )
    expect(container.textContent).not.toContain("Stale")
  })
  test("local smart replies insert for review and show the local upgrade hint without sending", async () => {
    await render(
      <SmartReplyPopover
        conversationId="1"
        onInsert={mocks.insert}
        workspaceId="1"
      />,
    )
    expect(mocks.suggest).not.toHaveBeenCalled()
    await click("Suggest replies")
    expect(container.textContent).toContain("Local suggestions")
    expect(container.textContent).toContain(
      "Suggestions use your saved replies and products.",
    )
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      "/space/1/integrations",
    )
    const card = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("How can I help?"),
    )
    await act(async () => card?.click())
    expect(mocks.insert).toHaveBeenCalledWith("How can I help?")
    expect(mocks.send).not.toHaveBeenCalled()
  })
  test("smart replies show an error and allow refresh", async () => {
    mocks.suggest.mockRejectedValueOnce(new Error("offline"))
    await render(
      <SmartReplyPopover
        conversationId="1"
        onInsert={mocks.insert}
        workspaceId="1"
      />,
    )
    await click("Suggest replies")
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    await click("Refresh")
    expect(container.textContent).toContain("How can I help?")
  })
  test("media library filters categories, keeps multiple selected images and emits their URLs", async () => {
    await render(
      <MediaLibraryPopover onSendImages={mocks.send} workspaceId="1" />,
    )
    await click("Media library")
    await settle()
    await click("Select Price sheet")
    await click("Products")
    await settle()
    expect(mocks.list).toHaveBeenLastCalledWith("1", {
      category: "product",
      search: "",
    })
    expect(container.textContent).not.toContain("Price sheet")
    await click("Select Shoe")
    await click("Send 2 selected images")
    expect(mocks.send).toHaveBeenCalledWith([
      "https://example.com/price.png",
      "https://example.com/shoe.png",
    ])
  })
  test("member superAdmin clears restrictions, and disabling it reveals Fanpage controls", async () => {
    const member = {
      id: "2",
      workspaceId: "1",
      permissions: {
        superAdmin: true,
        onlyAssignedContacts: true,
        allowedInboxIds: ["5"],
        analytics: true,
        flows: true,
        contacts: true,
        emailAndPhone: true,
        broadcast: true,
        ecommerce: true,
      },
    } as WorkspaceMemberResource
    const inboxStore = createStore(() => ({
      inboxes: [{ id: "5", name: "Shop" }],
    }))
    await render(
      <InboxStoreContext value={inboxStore as never}>
        <UpdateWorkspaceMemberForm workspaceMember={member} />
      </InboxStoreContext>,
    )
    expect(memberForm.getValues("permissions.onlyAssignedContacts")).toBe(false)
    expect(memberForm.getValues("permissions.allowedInboxIds")).toBeNull()
    expect(container.textContent).toContain(
      "Administrators can view all Fanpages",
    )
    expect(container.textContent).not.toContain("Limit managed Fanpages")
    const superAdmin = container.querySelector(
      'button[role="switch"]',
    ) as HTMLButtonElement
    await act(async () => superAdmin.click())
    expect(container.textContent).toContain("Limit managed Fanpages")
    const restrict = container.querySelector(
      'input[role="switch"]',
    ) as HTMLInputElement
    await act(async () => restrict.click())
    expect(memberForm.getValues("permissions.allowedInboxIds")).toEqual([])
    expect(container.textContent).toContain("Shop")
    await act(async () => superAdmin.click())
    expect(memberForm.getValues("permissions.onlyAssignedContacts")).toBe(false)
    expect(memberForm.getValues("permissions.allowedInboxIds")).toBeNull()
  })
  test("local pin updates keep pinned conversations ahead of fresh unpinned ones", () => {
    store.setState({
      conversations: [
        { id: "1", pinnedAt: null },
        { id: "2", pinnedAt: null },
      ] as never,
    })
    store.getState().updateConversation("2", { pinnedAt: new Date() })
    expect(store.getState().conversations.map((item) => item.id)).toEqual([
      "2",
      "1",
    ])
    store.getState().prependConversation({ id: "3", pinnedAt: null } as never)
    expect(store.getState().conversations.map((item) => item.id)).toEqual([
      "2",
      "3",
      "1",
    ])
  })
})
