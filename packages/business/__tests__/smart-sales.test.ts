import { createHmac } from "node:crypto"
import { db } from "@chatbotx.io/database/client"
import { smartSalesRepository } from "@chatbotx.io/database/repositories"
import { encryptUtils } from "@chatbotx.io/encryption"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { contactService } from "../src/contact/service"
import { conversationService } from "../src/conversation/service"
import { createInboxOrderSchema } from "../src/inbox-order/schema"
import { InboxOrderService } from "../src/inbox-order/service"
import {
  IntegrationSmartSalesService,
  integrationSmartSalesService,
} from "../src/integration-smart-sales/service"
import {
  normalizeSmartSalesPhone,
  verifySmartSalesSignature,
} from "../src/integration-smart-sales/webhook.schema"

vi.mock("../src/conversation/service", () => ({
  conversationService: { claimIfUnassigned: vi.fn() },
}))
vi.mock("@chatbotx.io/database/repositories", () => ({
  smartSalesRepository: {
    findConfig: vi.fn(),
    saveConfig: vi.fn(),
    disconnect: vi.fn(),
    listOrders: vi.fn(),
    insertOrder: vi.fn(),
    findOrder: vi.fn(),
    updateOrder: vi.fn(),
  },
}))
vi.mock("@chatbotx.io/encryption", () => ({
  encryptedDataSchema: { parse: (v: unknown) => v },
  encryptUtils: {
    encryptText: vi.fn(async () => ({ token: "encrypted" })),
    decryptText: vi.fn(async () => "secret"),
  },
}))
vi.mock("../src/contact/service", () => ({
  contactService: { findByIdOrFail: vi.fn(), invalidate: vi.fn() },
}))
vi.mock("@chatbotx.io/database/client", () => ({
  db: {
    transaction: vi.fn(),
    query: {
      workspaceMemberModel: { findFirst: vi.fn() },
      conversationModel: { findFirst: vi.fn() },
      contactInboxModel: { findFirst: vi.fn() },
    },
  },
  and: vi.fn(),
  eq: vi.fn(),
  sql: vi.fn(),
}))
const config = {
  workspaceId: "1",
  baseUrl: "https://sales.example",
  apiToken: "{}",
  autoSyncContact: true,
  isActive: true,
  defaultWarehouseId: "w",
  defaultWarehouseName: "Main",
  storeName: "Store",
}
const warehouse = { id: "w", name: "Main", code: "MAIN", isDefault: true }
const product = {
  id: "p",
  name: "Box",
  sku: null,
  unit: "box",
  price: "100",
  stock: 10,
  minStock: 1,
}
const input = {
  warehouseId: "w",
  customerName: "Buyer",
  customerPhone: "0901234567",
  customerAddress: "Street",
  items: [{ productId: "p", productName: "Box", quantity: 2, price: 100 }],
  shippingFee: 10,
  discount: 5,
  prepaid: 20,
}
const firstItem = {
  productId: "p",
  productName: "Box",
  quantity: 2,
  price: 100,
}
const row = {
  id: "10",
  workspaceId: "1",
  contactId: "2",
  status: "pending_sync",
  externalOrderId: null,
  syncPayload: {
    action: "create-order",
    idempotencyKey: "stable",
    items: input.items,
  },
  ...input,
}
const tx = { execute: vi.fn(), update: vi.fn(), insert: vi.fn() }
function respond(value: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(value), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(conversationService.claimIfUnassigned).mockReset()
  vi.mocked(db.query.workspaceMemberModel.findFirst).mockResolvedValue({
    user: { id: "3", name: "Seller", email: "seller@example.com" },
  } as never)
  vi.mocked(db.query.conversationModel.findFirst).mockResolvedValue(undefined)
  vi.mocked(smartSalesRepository.listOrders).mockResolvedValue([])
  vi.mocked(smartSalesRepository.findConfig).mockResolvedValue(config as never)
  vi.mocked(smartSalesRepository.findOrder).mockResolvedValue(row as never)
  vi.mocked(smartSalesRepository.insertOrder).mockImplementation(
    async (data) => ({ ...row, ...data }) as never,
  )
  vi.mocked(smartSalesRepository.updateOrder).mockImplementation(
    async (_w, _id, data) => ({ ...row, ...data }) as never,
  )
  vi.mocked(db.transaction).mockImplementation((async (
    fn: (t: unknown) => unknown,
  ) => fn(tx)) as never)
})
afterEach(() => {
  vi.unstubAllGlobals()
})
describe("Smart Sales connection", () => {
  it("masks stored tokens and reports disconnected workspaces", async () => {
    const service = new IntegrationSmartSalesService()
    const result = await service.getPublicStatus("1")
    expect(result.hasToken).toBe(true)
    expect(result).not.toHaveProperty("apiToken")
    vi.mocked(smartSalesRepository.findConfig).mockResolvedValueOnce(undefined)
    expect((await service.getPublicStatus("2")).connected).toBe(false)
  })
  it("pings with Bearer auth and normalizes trailing slashes", async () => {
    respond({
      ok: true,
      store: { code: "S", name: "Store" },
      warehouses: [warehouse],
    })
    const service = new IntegrationSmartSalesService()
    expect(
      (
        await service.testConnection({
          baseUrl: "https://sales.example///",
          apiToken: "secret",
        })
      ).warehouses,
    ).toEqual([warehouse])
    expect(fetch).toHaveBeenCalledWith(
      new URL("https://sales.example/api/integrations/chatbotx?action=ping"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer secret" }),
        redirect: "error",
      }),
    )
  })
  it.each([
    "ftp://example.com",
    "https://a:b@example.com",
    "https://example.com?token=x",
    "https://example.com#hash",
  ])("rejects unsafe URL shape %s", (url) => {
    expect(() => new IntegrationSmartSalesService().normalizeUrl(url)).toThrow()
  })
  it("preserves a blank edit token and encrypts storage", async () => {
    respond({
      ok: true,
      store: { code: "S", name: "Store" },
      warehouses: [warehouse],
    })
    await new IntegrationSmartSalesService().upsertConfig("1", {
      baseUrl: config.baseUrl,
      apiToken: "",
      defaultWarehouseId: "w",
    })
    expect(encryptUtils.encryptText).toHaveBeenCalledWith("secret")
    expect(smartSalesRepository.saveConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        apiToken: JSON.stringify({ token: "encrypted" }),
      }),
    )
  })
  it("does not forward a saved token to a changed URL", async () => {
    await expect(
      new IntegrationSmartSalesService().testSavedConnection("1", {
        baseUrl: "https://other.example",
        apiToken: "",
      }),
    ).rejects.toThrow("changing the URL")
  })
  it("fetches catalog for the selected warehouse with encoded search", async () => {
    respond({
      ok: true,
      warehouseId: "w",
      warehouses: [warehouse],
      products: [product],
    })
    expect(
      (
        await new IntegrationSmartSalesService().fetchCatalog("1", {
          warehouseId: "w",
          query: "box & bag",
          limit: 500,
        })
      ).products,
    ).toEqual([product])
    const url = vi.mocked(fetch).mock.calls[0]?.[0] as URL
    expect(url.searchParams.get("q")).toBe("box & bag")
    expect(url.searchParams.get("limit")).toBe("50")
  })
  it("fetches product IDs in a batch without truncating the requested limit", async () => {
    respond({
      ok: true,
      warehouseId: "w",
      warehouses: [warehouse],
      products: [product],
    })
    const productIds = Array.from({ length: 60 }, (_, i) => `p${i}`)
    await new IntegrationSmartSalesService().fetchCatalog("1", { productIds })
    const url = vi.mocked(fetch).mock.calls[0]?.[0] as URL
    expect(url.searchParams.get("productIds")).toBe(productIds.join(","))
    expect(url.searchParams.get("limit")).toBe("60")
  })
  it("fetches order IDs in a batch and supports object phone queries", async () => {
    respond({ ok: true, customer: null, orders: [] })
    const service = new IntegrationSmartSalesService()
    await service.fetchCustomerOrdersFromSsm("1", { orderIds: ["a", "b"] })
    const url = vi.mocked(fetch).mock.calls[0]?.[0] as URL
    expect(url.searchParams.get("orderIds")).toBe("a,b")
    expect(url.searchParams.has("phone")).toBe(false)
    await service.fetchCustomerOrdersFromSsm("1", { phone: "0901" })
    expect(
      (vi.mocked(fetch).mock.calls[1]?.[0] as URL).searchParams.get("phone"),
    ).toBe("0901")
  })
  it("surfaces remote errors without leaking the token", async () => {
    respond({ ok: false, error: "invalid secret" }, 401)
    await expect(
      new IntegrationSmartSalesService().testConnection({
        baseUrl: config.baseUrl,
        apiToken: "secret",
      }),
    ).rejects.toThrow("invalid [redacted]")
  })
  it("fetches customer history by phone and disconnects", async () => {
    respond({ ok: true, customer: null, orders: [] })
    const service = new IntegrationSmartSalesService()
    expect(
      (await service.fetchCustomerOrdersFromSsm("1", "+84901234567")).orders,
    ).toEqual([])
    expect(
      (vi.mocked(fetch).mock.calls[0]?.[0] as URL).searchParams.get("phone"),
    ).toBe("+84901234567")
    vi.mocked(smartSalesRepository.disconnect).mockResolvedValue(
      undefined as never,
    )
    await service.disconnect("1")
    expect(smartSalesRepository.disconnect).toHaveBeenCalledWith("1")
  })
  it("rejects inactive integrations and missing tokens", async () => {
    vi.mocked(smartSalesRepository.findConfig).mockResolvedValueOnce({
      ...config,
      isActive: false,
    } as never)
    await expect(
      new IntegrationSmartSalesService().credentials("1"),
    ).rejects.toThrow("not active")
    await expect(
      new IntegrationSmartSalesService().testConnection({
        baseUrl: config.baseUrl,
        apiToken: "",
      }),
    ).rejects.toThrow("required")
  })
})
describe("Inbox order lifecycle", () => {
  function service() {
    const s = new InboxOrderService()
    vi.spyOn(s, "syncContact").mockResolvedValue()
    return s
  }
  beforeEach(() => {
    vi.spyOn(integrationSmartSalesService, "fetchCatalog").mockResolvedValue({
      warehouseId: "w",
      warehouses: [warehouse],
      products: [product],
    })
    vi.spyOn(integrationSmartSalesService, "credentials").mockResolvedValue({
      ...config,
      apiToken: "secret",
    } as never)
  })
  it.each([
    { assignedUserId: "4", explicit: undefined, expected: "4", claim: false },
    { assignedUserId: null, explicit: "4", expected: "4", claim: true },
    { assignedUserId: null, explicit: undefined, expected: "3", claim: true },
    { assignedUserId: "3", explicit: "4", expected: "4", claim: false },
  ])("resolves verified seller and claims only unassigned conversations: %j", async ({
    assignedUserId,
    explicit,
    expected,
    claim,
  }) => {
    vi.mocked(db.query.conversationModel.findFirst).mockResolvedValueOnce({
      id: "5",
      assignedUserId,
      assignedInboxTeamId: null,
    } as never)
    vi.mocked(db.query.workspaceMemberModel.findFirst).mockResolvedValueOnce({
      user: {
        id: expected,
        name: "Verified seller",
        email: "verified@example.com",
      },
    } as never)
    vi.mocked(conversationService.claimIfUnassigned).mockResolvedValue({
      assignedUserId: expected,
    } as never)
    const s = service()
    vi.spyOn(s, "retryOrderSync").mockResolvedValue({
      order: row,
      synced: true,
    } as never)
    const result = await s.createOrderFromInbox({
      workspaceId: "1",
      contactId: "2",
      conversationId: "5",
      userId: "3",
      sellerEmail: "untrusted@example.com",
      input: { ...input, sellerUserId: explicit },
    })
    expect(db.query.workspaceMemberModel.findFirst).toHaveBeenCalledWith({
      where: { workspaceId: "1", userId: expected },
      with: { user: true },
    })
    expect(smartSalesRepository.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        syncPayload: expect.objectContaining({
          sellerName: "Verified seller",
          sellerEmail: "verified@example.com",
        }),
      }),
    )
    expect(conversationService.claimIfUnassigned).toHaveBeenCalledTimes(
      claim ? 1 : 0,
    )
    expect(result.claimedAssigneeUserId).toBe(claim ? expected : null)
  })
  it("rejects explicit cross-workspace seller before persisting or claiming", async () => {
    vi.mocked(db.query.workspaceMemberModel.findFirst).mockResolvedValueOnce(
      undefined,
    )
    await expect(
      service().createOrderFromInbox({
        workspaceId: "1",
        contactId: "2",
        userId: "3",
        input: { ...input, sellerUserId: "99" },
      }),
    ).rejects.toThrow("Seller is not a member of this workspace")
    expect(smartSalesRepository.insertOrder).not.toHaveBeenCalled()
    expect(conversationService.claimIfUnassigned).not.toHaveBeenCalled()
  })
  it("persists pending form before sync and computes payment amounts", async () => {
    respond({ ok: true, order: { id: "remote", code: "SO1" } })
    const s = service()
    const result = await s.createOrderFromInbox({
      workspaceId: "1",
      contactId: "2",
      userId: "3",
      sellerEmail: "seller@example.com",
      input,
    })
    expect(smartSalesRepository.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "pending_sync",
        total: 205,
        codAmount: 185,
        syncPayload: expect.objectContaining({
          action: "create-order",
          moneyToCollect: 185,
          sellerEmail: "seller@example.com",
        }),
      }),
    )
    expect(result.synced).toBe(true)
    expect(s.syncContact).toHaveBeenCalled()
    expect(smartSalesRepository.findOrder).toHaveBeenCalledWith("1", "10", tx)
  })
  it("validates multiple cart products with one catalog request", async () => {
    vi.mocked(integrationSmartSalesService.fetchCatalog).mockResolvedValueOnce({
      warehouseId: "w",
      warehouses: [warehouse],
      products: [product, { ...product, id: "p2" }],
    })
    const s = service()
    vi.spyOn(s, "retryOrderSync").mockResolvedValue({
      order: row,
      synced: true,
    } as never)
    await s.createOrderFromInbox({
      workspaceId: "1",
      contactId: "2",
      userId: "3",
      input: {
        ...input,
        items: [firstItem, { ...firstItem, productId: "p2" }],
      },
    })
    expect(integrationSmartSalesService.fetchCatalog).toHaveBeenCalledTimes(1)
    expect(integrationSmartSalesService.fetchCatalog).toHaveBeenCalledWith(
      "1",
      { warehouseId: "w", productIds: ["p", "p2"] },
    )
  })
  it("pulls cancelled statuses for synced external orders only", async () => {
    const synced = { ...row, status: "synced", externalOrderId: "remote" }
    vi.mocked(smartSalesRepository.listOrders).mockResolvedValueOnce([
      synced,
      { ...row, id: "11" },
    ] as never)
    vi.mocked(smartSalesRepository.findOrder).mockResolvedValueOnce(
      synced as never,
    )
    respond({
      ok: true,
      customer: null,
      orders: [
        {
          id: "remote",
          code: "SO1",
          status: "cancelled",
          warehouseId: "w",
          total: 205,
          shippingFee: 10,
          totalDiscount: 5,
          prepaid: 20,
          moneyToCollect: 185,
          createdAt: "2026-12-17",
          items: [],
        },
      ],
    })
    vi.mocked(smartSalesRepository.listOrders).mockResolvedValueOnce([
      { ...synced, status: "cancelled" },
    ] as never)
    expect(await service().listContactOrders("1", "2")).toMatchObject([
      { id: "10", status: "cancelled" },
    ])
    expect(
      (vi.mocked(fetch).mock.calls[0]?.[0] as URL).searchParams.get("orderIds"),
    ).toBe("remote")
    expect(smartSalesRepository.updateOrder).toHaveBeenCalledExactlyOnceWith(
      "1",
      "10",
      { status: "cancelled", cancelledAt: expect.any(Date), syncError: null },
      tx,
    )
  })
  it("returns local orders when remote status refresh fails", async () => {
    const orders = [{ ...row, status: "synced", externalOrderId: "remote" }]
    vi.mocked(smartSalesRepository.listOrders).mockResolvedValue(
      orders as never,
    )
    respond({ ok: false, error: "unavailable" }, 503)
    expect(await service().listContactOrders("1", "2")).toEqual(orders)
    expect(smartSalesRepository.updateOrder).not.toHaveBeenCalled()
  })
  it("retains failed orders and reuses exact payload and key on retry", async () => {
    respond({ ok: false, error: "out of stock" }, 409)
    const s = service()
    const first = await s.retryOrderSync("1", "10")
    expect(first.synced).toBe(false)
    expect(first.order.status).toBe("failed")
    const originalBody = vi.mocked(fetch).mock.calls[0]?.[1]?.body
    respond({ ok: true, order: { id: "remote", code: "SO1" } })
    expect((await s.retryOrderSync("1", "10")).synced).toBe(true)
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBe(originalBody)
  })
  it("does not post synced or cancelled orders again", async () => {
    const s = service()
    respond({ ok: true })
    vi.mocked(smartSalesRepository.findOrder).mockResolvedValueOnce({
      ...row,
      status: "synced",
    } as never)
    expect((await s.retryOrderSync("1", "10")).synced).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
    vi.mocked(smartSalesRepository.findOrder).mockResolvedValueOnce({
      ...row,
      status: "cancelled",
    } as never)
    await expect(s.retryOrderSync("1", "10")).rejects.toThrow("cancelled")
  })
  it("cancels external orders before marking cancelled locally", async () => {
    const s = service()
    respond({ ok: true, order: { id: "remote", status: "cancelled" } })
    vi.mocked(smartSalesRepository.findOrder).mockResolvedValueOnce({
      ...row,
      externalOrderId: "remote",
    } as never)
    expect(
      (await s.cancelInboxOrder("1", "10", "customer request")).status,
    ).toBe("cancelled")
    expect(
      JSON.parse(vi.mocked(fetch).mock.calls[0]?.[1]?.body as string),
    ).toEqual({
      action: "cancel-order",
      orderId: "remote",
      reason: "customer request",
    })
  })
  it("cancels local unsynced orders without creating a remote order", async () => {
    respond({ ok: true })
    expect((await service().cancelInboxOrder("1", "10")).status).toBe(
      "cancelled",
    )
    expect(fetch).not.toHaveBeenCalled()
  })
  it("rejects foreign conversations and insufficient stock", async () => {
    const s = service()
    await expect(
      s.createOrderFromInbox({
        workspaceId: "1",
        contactId: "2",
        conversationId: "999",
        userId: "3",
        input,
      }),
    ).rejects.toThrow("Conversation")
    await expect(
      s.createOrderFromInbox({
        workspaceId: "1",
        contactId: "2",
        userId: "3",
        input: { ...input, items: [{ ...firstItem, quantity: 11 }] },
      }),
    ).rejects.toThrow("stock")
    expect(smartSalesRepository.insertOrder).not.toHaveBeenCalled()
  })
  it("keeps remote success when contact sync fails", async () => {
    respond({ ok: true, order: { id: "remote", code: "SO1" } })
    const s = service()
    vi.mocked(s.syncContact).mockRejectedValue(new Error("contact unavailable"))
    expect(await s.retryOrderSync("1", "10")).toMatchObject({
      synced: true,
      contactSyncFailed: true,
    })
  })
  it("scopes order listing and rejects unknown ids", async () => {
    const s = service()
    await s.listContactOrders("1", "2")
    expect(smartSalesRepository.listOrders).toHaveBeenCalledWith("1", "2")
    vi.mocked(smartSalesRepository.findOrder).mockResolvedValue(undefined)
    await expect(s.retryOrderSync("1", "10")).rejects.toThrow("not found")
    await expect(s.cancelInboxOrder("1", "10")).rejects.toThrow("not found")
  })
  it("updates phone and name through a scoped contact write without clearing an omitted address", async () => {
    const where = vi.fn()
    const set = vi.fn(() => ({ where }))
    tx.update.mockReturnValue({ set })
    await new InboxOrderService().syncContact({
      ...row,
      customerAddress: null,
    } as never)
    expect(set).toHaveBeenCalledWith({
      firstName: input.customerName,
      lastName: null,
      phoneNumber: input.customerPhone,
    })
    expect(tx.insert).not.toHaveBeenCalled()
    expect(contactService.invalidate).toHaveBeenCalledWith({
      workspaceId: "1",
      ids: ["2"],
    })
  })
})
describe("Address contact sync", () => {
  it("upserts a workspace address field and preserves other contact fields", async () => {
    const where = vi.fn()
    const set = vi.fn(() => ({ where }))
    tx.update.mockReturnValue({ set })
    const returning = vi.fn(async () => [{ id: "field1" }])
    const onConflictDoUpdate = vi.fn(() => ({ returning }))
    const values = vi.fn(() => ({ onConflictDoUpdate }))
    tx.insert.mockReturnValue({ values })
    await new InboxOrderService().syncContact({ ...row } as never)
    expect(values).toHaveBeenCalledWith({
      workspaceId: "1",
      name: "address",
      type: "shortText",
    })
    expect(values).toHaveBeenCalledWith({
      contactId: "2",
      customFieldId: "field1",
      value: "Street",
    })
    expect(set).not.toHaveBeenCalledWith(
      expect.objectContaining({ email: expect.anything() }),
    )
  })
  it("rejects a warehouse absent from the store", async () => {
    respond({
      ok: true,
      store: { code: "S", name: "Store" },
      warehouses: [warehouse],
    })
    await expect(
      new IntegrationSmartSalesService().upsertConfig("1", {
        baseUrl: config.baseUrl,
        apiToken: "secret",
        defaultWarehouseId: "missing",
      }),
    ).rejects.toThrow("warehouse")
  })
})
describe("Order validation shared by API and dialog", () => {
  it.each([
    { ...input, customerPhone: "" },
    { ...input, prepaid: 1000 },
    { ...input, discount: 1000 },
    { ...input, items: [{ ...firstItem, quantity: 0 }] },
    { ...input, items: [firstItem, firstItem] },
  ])("rejects invalid order %#", (value) => {
    expect(createInboxOrderSchema.safeParse(value).success).toBe(false)
  })
  it("accepts valid order and zero price", () => {
    expect(createInboxOrderSchema.safeParse(input).success).toBe(true)
  })
})

describe("Smart Sales inbound signatures", () => {
  const timestamp = "1800000000"
  const now = Number(timestamp) * 1000
  const raw = '{"event":"sync.ping"}'
  const signature = `sha256=${createHmac("sha256", "secret").update(`${timestamp}.${raw}`).digest("hex")}`
  it("verifies the exact raw body", () => {
    expect(
      verifySmartSalesSignature("secret", timestamp, signature, raw, now),
    ).toBe(true)
    expect(
      verifySmartSalesSignature("secret", timestamp, signature, `${raw} `, now),
    ).toBe(false)
  })
  it("rejects stale, future, missing and malformed authentication", () => {
    expect(
      verifySmartSalesSignature(
        "secret",
        timestamp,
        signature,
        raw,
        now + 301_000,
      ),
    ).toBe(false)
    expect(
      verifySmartSalesSignature(
        "secret",
        timestamp,
        signature,
        raw,
        now - 301_000,
      ),
    ).toBe(false)
    expect(
      verifySmartSalesSignature("secret", timestamp, "sha256=abc", raw, now),
    ).toBe(false)
    expect(
      verifySmartSalesSignature("secret", "NaN", signature, raw, now),
    ).toBe(false)
    expect(verifySmartSalesSignature("secret", null, null, raw, now)).toBe(
      false,
    )
    expect(
      verifySmartSalesSignature(
        "secret",
        timestamp,
        signature,
        raw,
        now + 300_000,
      ),
    ).toBe(true)
  })
  it.each([
    "+84 (901) 234-567",
    "84.901.234.567",
    "0901234567",
  ])("normalizes %s", (phone) => {
    expect(normalizeSmartSalesPhone(phone)).toBe("0901234567")
  })
})
describe("Smart Sales outbound contact push", () => {
  it("uses the upsert-customer contract", async () => {
    respond({ ok: true })
    await new IntegrationSmartSalesService().pushContactToSmartSales("1", {
      id: "2",
      name: "Buyer",
      phone: "0901234567",
      address: "Street",
    })
    expect(fetch).toHaveBeenCalledWith(
      new URL(`${config.baseUrl}/api/integrations/chatbotx`),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer secret" }),
        body: JSON.stringify({
          action: "upsert-customer",
          customer: { name: "Buyer", phone: "0901234567", address: "Street" },
          contactId: "2",
          workspaceId: "1",
        }),
      }),
    )
  })
  it("swallows remote failures and skips empty phone/inactive integrations", async () => {
    respond({ ok: false }, 503)
    await expect(
      new IntegrationSmartSalesService().pushContactToSmartSales("1", {
        id: "2",
        name: "Buyer",
        phone: "0901234567",
      }),
    ).resolves.toBeUndefined()
    vi.mocked(fetch).mockClear()
    await new IntegrationSmartSalesService().pushContactToSmartSales("1", {
      id: "2",
      name: "Buyer",
      phone: " ",
    })
    vi.mocked(smartSalesRepository.findConfig).mockResolvedValueOnce({
      ...config,
      isActive: false,
    } as never)
    await new IntegrationSmartSalesService().pushContactToSmartSales("1", {
      id: "2",
      name: "Buyer",
      phone: "0901234567",
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
