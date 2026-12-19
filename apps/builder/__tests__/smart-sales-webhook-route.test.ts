// @vitest-environment node
import { createHmac } from "node:crypto"
import {
  integrationSmartSalesService,
  smartSalesWebhookService,
} from "@chatbotx.io/business"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "../src/app/api/integrations/smart-sales/webhook/[workspaceId]/route"

vi.mock("@chatbotx.io/business", async () => {
  const schemas = await import(
    "../../../packages/business/src/integration-smart-sales/webhook.schema"
  )
  return {
    ...schemas,
    integrationSmartSalesService: { webhookSecret: vi.fn() },
    smartSalesWebhookService: { receive: vi.fn() },
  }
})
const context = { params: Promise.resolve({ workspaceId: "1" }) }
const envelope = {
  eventId: "11111111-1111-4111-8111-111111111111",
  event: "product.deleted",
  occurredAt: "2026-12-19T10:00:00Z",
  origin: "ssm",
  isBackfill: false,
  data: { id: "p" },
}
function request(
  data: unknown = envelope,
  overrides: Record<string, string> = {},
) {
  const body = JSON.stringify(data)
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = `sha256=${createHmac("sha256", "secret").update(`${timestamp}.${body}`).digest("hex")}`
  return new Request(
    "https://chat.example/api/integrations/smart-sales/webhook/1",
    {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        "X-ChatbotX-Event": envelope.event,
        "X-ChatbotX-Event-Id": envelope.eventId,
        "X-ChatbotX-Timestamp": timestamp,
        "X-ChatbotX-Signature": signature,
        ...overrides,
      },
    },
  )
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(integrationSmartSalesService.webhookSecret).mockResolvedValue(
    "secret",
  )
  vi.mocked(smartSalesWebhookService.receive).mockResolvedValue({ ok: true })
})
describe("Smart Sales receiver", () => {
  it("validates workspace ids before reading config", async () => {
    expect(
      (
        await POST(request(), {
          params: Promise.resolve({ workspaceId: "invalid" }),
        })
      ).status,
    ).toBe(400)
    expect(integrationSmartSalesService.webhookSecret).not.toHaveBeenCalled()
  })
  it("returns 503 when receiver is not configured", async () => {
    vi.mocked(integrationSmartSalesService.webhookSecret).mockResolvedValue(
      null,
    )
    expect((await POST(request(), context)).status).toBe(503)
  })
  it("rejects bad signatures and stale timestamps", async () => {
    expect(
      (
        await POST(
          request(envelope, { "X-ChatbotX-Signature": "sha256=bad" }),
          context,
        )
      ).status,
    ).toBe(401)
    expect(
      (await POST(request(envelope, { "X-ChatbotX-Timestamp": "1" }), context))
        .status,
    ).toBe(401)
    expect(smartSalesWebhookService.receive).not.toHaveBeenCalled()
  })
  it("rejects mismatched event ids and event types", async () => {
    expect(
      (
        await POST(
          request(envelope, { "X-ChatbotX-Event-Id": "other" }),
          context,
        )
      ).status,
    ).toBe(400)
    expect(
      (
        await POST(
          request(envelope, { "X-ChatbotX-Event": "stock.updated" }),
          context,
        )
      ).status,
    ).toBe(400)
  })
  it("rejects invalid envelopes", async () => {
    expect(
      (await POST(request({ ...envelope, origin: "unknown" }), context)).status,
    ).toBe(400)
  })
  it("responds to signed pings without persistence", async () => {
    const response = await POST(
      request(
        {
          ...envelope,
          event: "sync.ping",
          data: { store: { code: "S", name: "Store" }, timestamp: Date.now() },
        },
        { "X-ChatbotX-Event": "sync.ping" },
      ),
      context,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, pong: true })
    expect(smartSalesWebhookService.receive).not.toHaveBeenCalled()
  })
  it("returns successful and deduplicated receipts", async () => {
    expect(await (await POST(request(), context)).json()).toEqual({ ok: true })
    vi.mocked(smartSalesWebhookService.receive).mockResolvedValue({
      ok: true,
      deduplicated: true,
    })
    expect(await (await POST(request(), context)).json()).toEqual({
      ok: true,
      deduplicated: true,
    })
  })
  it("returns retryable errors without exposing secrets", async () => {
    vi.mocked(smartSalesWebhookService.receive).mockRejectedValue(
      new Error("secret customer"),
    )
    const response = await POST(request(), context)
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain("secret customer")
  })
})
