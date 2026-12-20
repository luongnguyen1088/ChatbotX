import { NextIntlClientProvider } from "next-intl"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import messages from "../messages/en.json"
import {
  ChannelSetupCenter,
  type ChannelSetupSummary,
} from "../src/features/channel-setup-center/channel-setup-center"
import { QuickBroadcastClient } from "../src/features/quick-broadcast/components/quick-broadcast-client"
import {
  FollowupRulesPageClient,
  type FollowupRulesPageClientProps,
} from "../src/features/tag-followups/components/followup-rules-page-client"

const mocks = vi.hoisted(() => ({
  toggle: vi.fn(),
  createRule: vi.fn(),
  updateRule: vi.fn(),
  removeRule: vi.fn(),
  deliveries: vi.fn(),
  preview: vi.fn(),
  send: vi.fn(),
  list: vi.fn(),
  copy: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}))
vi.mock("@/features/tenant", () => ({
  useTenantSettings: () => ({ appUrl: "https://shop.example" }),
}))
vi.mock("@/hooks/use-clipboard", () => ({
  useClipboard: () => ({ handleCopy: mocks.copy }),
}))
vi.mock("../src/features/tag-followups/components/media-picker", () => ({
  MediaPicker: () => null,
}))
vi.mock(
  "../src/features/tag-followups/actions/toggle-followup-rule.action",
  () => ({ toggleFollowupRuleAction: mocks.toggle }),
)
vi.mock(
  "../src/features/tag-followups/actions/create-followup-rule.action",
  () => ({ createFollowupRuleAction: mocks.createRule }),
)
vi.mock(
  "../src/features/tag-followups/actions/update-followup-rule.action",
  () => ({ updateFollowupRuleAction: mocks.updateRule }),
)
vi.mock(
  "../src/features/tag-followups/actions/delete-followup-rule.action",
  () => ({ deleteFollowupRuleAction: mocks.removeRule }),
)
vi.mock(
  "../src/features/tag-followups/actions/list-followup-deliveries.action",
  () => ({ listFollowupDeliveriesAction: mocks.deliveries }),
)
vi.mock(
  "../src/features/quick-broadcast/actions/preview-quick-broadcast.action",
  () => ({ previewQuickBroadcastAction: mocks.preview }),
)
vi.mock(
  "../src/features/quick-broadcast/actions/send-quick-broadcast.action",
  () => ({ sendQuickBroadcastAction: mocks.send }),
)
vi.mock(
  "../src/features/quick-broadcast/actions/list-quick-broadcasts.action",
  () => ({ listQuickBroadcastsAction: mocks.list }),
)
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {
        return
      }
      unobserve() {
        return
      }
      disconnect() {
        return
      }
    },
  })
  vi.resetAllMocks()
  mocks.toggle.mockResolvedValue({ data: { id: "40" } })
  mocks.createRule.mockResolvedValue({ data: { id: "40" } })
  mocks.preview.mockResolvedValue({
    data: {
      totalCount: 23,
      inboxBreakdown: [
        {
          inboxId: "10",
          inboxName: "Shop Page",
          channel: "messenger",
          count: 23,
        },
      ],
      sampleContacts: [{ contactId: "3", name: "Mai", inboxName: "Shop Page" }],
    },
  })
  mocks.send.mockResolvedValue({ data: { id: "100" } })
  mocks.list.mockResolvedValue({ data: [] })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})
async function render(node: ReactNode) {
  await act(async () =>
    root.render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        {node}
      </NextIntlClientProvider>,
    ),
  )
}
function button(text: string, scope: ParentNode = document) {
  const found = Array.from(scope.querySelectorAll("button")).find(
    (element) => element.textContent === text,
  )
  if (!found) {
    throw new Error(`Button not found: ${text}`)
  }
  return found
}
async function click(element: HTMLElement) {
  await act(async () => element.click())
}
async function fill(id: string, value: string) {
  const input = document.getElementById(id)
  if (
    !(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)
  ) {
    throw new Error(`Missing input: ${id}`)
  }
  const prototype =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set
  if (!setter) {
    throw new Error("Missing value setter")
  }
  await act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const choices = {
  tags: [{ id: "30", name: "Quoted" }],
  inboxes: [{ id: "10", name: "Shop Page" }],
}
const rule: FollowupRulesPageClientProps["rules"][number] = {
  id: "40",
  workspaceId: "1",
  name: "Quote reminder",
  tagId: "30",
  tagName: "Quoted",
  tagColor: "#059669",
  inboxIds: ["10"],
  delayMinutes: 360,
  messageText: "Hello",
  imageUrl: null,
  stopOnOrder: true,
  enabled: true,
  sentCount: 12,
  lastRunAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}
describe("follow-up interactions", () => {
  test("shows the safe window and pre-fills the quoted starter with the matching tag", async () => {
    await render(
      <FollowupRulesPageClient
        {...choices}
        deliveries={[]}
        rules={[rule]}
        workspaceId="1"
      />,
    )
    expect(container.textContent).toContain("24-hour safe window")
    expect(container.textContent).toContain(
      "Follow-ups stop when the customer replies",
    )
    const starter = Array.from(container.querySelectorAll("button")).find(
      (element) => element.textContent?.includes("Follow up after a quote"),
    )
    if (!starter) {
      throw new Error("Missing starter")
    }
    await click(starter)
    const dialog = document.querySelector('[role="dialog"]')
    expect(
      dialog?.querySelector<HTMLInputElement>('input[id="tag-followups-name"]')
        ?.value,
    ).toBe("Follow up after a quote")
    expect(dialog?.querySelector("select")?.value).toBe("30")
    expect(
      dialog?.querySelector<HTMLInputElement>('input[type="number"]')?.value,
    ).toBe("360")
    expect(dialog?.querySelector("textarea")?.value).toContain(
      "{{contact.name}}",
    )
  })
  test("binds workspace and toggles the rule", async () => {
    await render(
      <FollowupRulesPageClient
        {...choices}
        deliveries={[]}
        rules={[rule]}
        workspaceId="1"
      />,
    )
    const toggle = container.querySelector<HTMLElement>('[role="switch"]')
    if (!toggle) {
      throw new Error("Missing switch")
    }
    await click(toggle)
    expect(mocks.toggle).toHaveBeenCalledWith("1", { id: "40", enabled: false })
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })
  test("maps an empty restricted Fanpage selection to the allowed Fanpages before saving", async () => {
    await render(
      <FollowupRulesPageClient
        {...choices}
        deliveries={[]}
        restricted
        rules={[]}
        workspaceId="1"
      />,
    )
    const starter = Array.from(container.querySelectorAll("button")).find(
      (element) => element.textContent?.includes("Follow up after a quote"),
    )
    if (!starter) {
      throw new Error("Missing starter")
    }
    await click(starter)
    const checkbox = document.querySelector<HTMLInputElement>(
      '[role="dialog"] input[type="checkbox"]',
    )
    if (!checkbox) {
      throw new Error("Missing inbox")
    }
    await click(checkbox)
    await click(button("Save rule"))
    expect(mocks.createRule).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ inboxIds: ["10"] }),
    )
  })
})
describe("quick broadcast interactions", () => {
  test("shows live count and requires confirmation before sending", async () => {
    await render(
      <QuickBroadcastClient {...choices} broadcasts={[]} workspaceId="1" />,
    )
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450))
    })
    expect(container.textContent).toContain("23")
    expect(container.textContent).toContain("Mai")
    expect(mocks.preview).toHaveBeenCalledWith("1", {
      inboxIds: [],
      includeTagIds: [],
      excludeTagIds: [],
    })
    await fill("quick-broadcast-name", "Weekend offer")
    await fill("quick-broadcast-message", "Hi {{contact.name}}")
    expect(container.textContent).toContain("Hi Mai")
    await click(button("Send quick broadcast"))
    expect(mocks.send).not.toHaveBeenCalled()
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "23 recipients",
    )
    await click(button("Confirm and send"))
    expect(mocks.send).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({
        name: "Weekend offer",
        messageText: "Hi {{contact.name}}",
      }),
    )
    expect(container.textContent).toContain("Your broadcast has been queued")
  })
  test("keeps sending disabled when audience preview fails", async () => {
    mocks.preview.mockResolvedValue({ serverError: "Failure" })
    await render(
      <QuickBroadcastClient {...choices} broadcasts={[]} workspaceId="1" />,
    )
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450))
    })
    expect(button("Send quick broadcast").disabled).toBe(true)
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
  })
})
const summary: ChannelSetupSummary = {
  totalConnected: 2,
  counts: { messenger: 1, webchat: 1 },
  readiness: { zaloReady: true, instagramReady: false, tiktokReady: false },
  webchats: [
    {
      id: "50",
      workspaceId: "1",
      name: "Shop chat",
      brandColor: "#059669",
      hideHeader: false,
      showLogo: true,
      authorizedDomains: [],
    },
  ],
}
describe("channel setup center", () => {
  test("renders four cards with connected, ready and setup-needed badges", async () => {
    await render(
      <ChannelSetupCenter onSelectChannel={vi.fn()} summary={summary} />,
    )
    expect(container.querySelectorAll("article")).toHaveLength(4)
    expect(container.textContent).toContain("2 connected channels")
    expect(container.textContent).toContain("Connected")
    expect(container.textContent).toContain("Ready to connect")
    expect(container.textContent).toContain("Setup needed")
  })
  test("copies the exact Website Chat embed snippet in one click", async () => {
    await render(
      <ChannelSetupCenter onSelectChannel={vi.fn()} summary={summary} />,
    )
    await click(button("Copy embed code"))
    expect(mocks.copy).toHaveBeenCalledWith(`<!-- ChatbotX Widget -->
<script src="https://shop.example/chat-widget/plugin.js" crossorigin="anonymous" async
  type="module" onload="window.csmChatWidget?.init({
    webchatId: '50',
    workspaceId: '1',
    brandColor: '#059669',
    hideHeader: false,
    showLogo: true,
    hideMessageInput: true
  });"></script>`)
  })
  test("opens Zalo connection from its card", async () => {
    const onSelect = vi.fn()
    await render(
      <ChannelSetupCenter onSelectChannel={onSelect} summary={summary} />,
    )
    const card = Array.from(container.querySelectorAll("article")).find(
      (element) => element.textContent?.includes("Zalo OA"),
    )
    if (!card) {
      throw new Error("Missing Zalo card")
    }
    await click(button("Open connection", card))
    expect(onSelect).toHaveBeenCalledWith("zalo")
  })
})
