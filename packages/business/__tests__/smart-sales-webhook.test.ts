import { db } from "@chatbotx.io/database/client"
import { smartSalesRepository } from "@chatbotx.io/database/repositories"
import { emitSmartSalesOrder } from "@chatbotx.io/events"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { contactService } from "../src/contact/service"
import { integrationSmartSalesService } from "../src/integration-smart-sales/service"
import type { SmartSalesWebhookEnvelope } from "../src/integration-smart-sales/webhook.schema"
import { SmartSalesWebhookService } from "../src/integration-smart-sales/webhook.service"
import { broadcastToWorkspaceParty } from "../src/platform/realtime-broadcast"

vi.mock("@chatbotx.io/database/repositories", () => ({
  smartSalesRepository: {
    withWebhookLock: vi.fn(),
    findWebhookEvent: vi.fn(),
    saveWebhookEvent: vi.fn(),
    insertOrder: vi.fn(),
    updateOrder: vi.fn(),
  },
}))
vi.mock("@chatbotx.io/events", () => ({ emitSmartSalesOrder: vi.fn() }))
vi.mock("../src/contact/service", () => ({
  contactService: { invalidate: vi.fn() },
}))
vi.mock("../src/integration-smart-sales/service", () => ({
  integrationSmartSalesService: {
    findByWorkspaceId: vi.fn(),
    pushContactToSmartSales: vi.fn(),
  },
}))
vi.mock("../src/platform/realtime-broadcast", () => ({
  broadcastToWorkspaceParty: vi.fn(),
}))
vi.mock("../src/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn() } }))
vi.mock("@chatbotx.io/database/client", () => ({
  db: {
    query: {
      productModel: { findFirst: vi.fn() },
      contactModel: { findFirst: vi.fn() },
      inboxOrderModel: { findFirst: vi.fn() },
      conversationModel: { findFirst: vi.fn() },
    },
    insert: vi.fn(),
    update: vi.fn(),
    select: vi.fn(),
  },
  and: vi.fn(),
  eq: vi.fn(),
  isNull: vi.fn(),
  sql: vi.fn(),
}))
const product = {
  id: "p",
  name: "Box",
  sku: "SKU",
  unit: "box",
  price: 100,
  minStock: 1,
}
const stocks = [
  { warehouseId: "w", remainQuantity: 5, minStock: 1, allowCreateOrder: true },
  { warehouseId: "x", remainQuantity: 8, minStock: 0, allowCreateOrder: false },
  { warehouseId: "y", remainQuantity: 3, minStock: 0, allowCreateOrder: true },
]
const customer = {
  id: "remote-c",
  name: "Buyer",
  phone: "+84 (901) 234-567",
  address: "Street",
  updatedAt: "2026-12-19T10:00:00Z",
}
const contact = {
  id: "2",
  workspaceId: "1",
  fullName: "Buyer",
  phoneNumber: "0901234567",
}
const order = {
  id: "o",
  code: "SO1",
  status: "new",
  warehouseId: "w",
  total: 205,
  shippingFee: 10,
  totalDiscount: 5,
  prepaid: 20,
  moneyToCollect: 185,
  cod: 185,
  reconciliationStatus: "pending",
  shippingStatus: "ready",
  note: "note",
  appNotes: [],
  source: "poscake",
  createdAt: "2026-12-19T10:00:00Z",
  updatedAt: "2026-12-19T10:00:00Z",
  customer,
  items: [
    { id: "i", productId: "p", productName: "Box", quantity: 2, price: 100 },
  ],
  link: { workspaceId: "1", contactId: "2", idempotencyKey: "cbx-key" },
}
function envelope(
  event: SmartSalesWebhookEnvelope["event"],
  data: Record<string, unknown>,
  isBackfill = false,
): SmartSalesWebhookEnvelope {
  return {
    eventId: "11111111-1111-4111-8111-111111111111",
    event,
    data,
    isBackfill,
    occurredAt: "2026-12-19T10:00:00Z",
    origin: "ssm",
  }
}
const values = vi.fn()
const set = vi.fn()
const selectLimit = vi.fn()
const tx = db
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(smartSalesRepository.withWebhookLock).mockImplementation(
    (_workspace, fn) => fn(tx),
  )
  vi.mocked(integrationSmartSalesService.findByWorkspaceId).mockResolvedValue({
    defaultWarehouseId: "w",
  } as never)
  vi.mocked(db.query.contactModel.findFirst).mockResolvedValue(contact as never)
  vi.mocked(smartSalesRepository.insertOrder).mockResolvedValue({
    id: "10",
  } as never)
  vi.mocked(smartSalesRepository.updateOrder).mockResolvedValue({
    id: "10",
  } as never)
  values.mockImplementation(() => ({
    returning: async () => [contact],
    onConflictDoUpdate: () => ({ returning: async () => [{ id: "field" }] }),
  }))
  set.mockImplementation(() => ({
    where: () => ({ returning: async () => [contact] }),
  }))
  vi.mocked(db.insert).mockReturnValue({ values } as never)
  vi.mocked(db.update).mockReturnValue({ set } as never)
  vi.mocked(db.select).mockReturnValue({
    from: () => ({ where: () => ({ limit: selectLimit }) }),
  } as never)
  selectLimit.mockResolvedValue([])
})
describe("Smart Sales durable event receipt", () => {
  it("deduplicates processed events per workspace", async () => {
    vi.mocked(smartSalesRepository.findWebhookEvent).mockResolvedValue({
      status: "processed",
    } as never)
    const service = new SmartSalesWebhookService()
    const handle = vi.spyOn(service, "handleEvent")
    expect(
      await service.receive("1", envelope("product.deleted", { id: "p" })),
    ).toEqual({ ok: true, deduplicated: true })
    expect(smartSalesRepository.findWebhookEvent).toHaveBeenCalledWith(
      "1",
      expect.any(String),
      tx,
    )
    expect(handle).not.toHaveBeenCalled()
  })
  it("retries failed events and marks success", async () => {
    vi.mocked(smartSalesRepository.findWebhookEvent).mockResolvedValue({
      status: "failed",
    } as never)
    await new SmartSalesWebhookService().receive(
      "1",
      envelope("product.deleted", { id: "p" }),
    )
    expect(smartSalesRepository.saveWebhookEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        workspaceId: "1",
        status: "processed",
        processedAt: expect.any(Date),
      }),
      tx,
    )
    expect(broadcastToWorkspaceParty).toHaveBeenCalledTimes(1)
  })
  it("persists only sanitized errors when handling fails", async () => {
    const service = new SmartSalesWebhookService()
    vi.spyOn(service, "handleEvent").mockRejectedValue(
      new Error("secret: customer data"),
    )
    await expect(
      service.receive("1", envelope("product.deleted", { id: "p" })),
    ).rejects.toThrow()
    expect(smartSalesRepository.saveWebhookEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "failed",
        error: "Smart Sales webhook processing failed",
      }),
      tx,
    )
  })
})
describe("Smart Sales products", () => {
  it("upserts by external id with default warehouse inventory", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("product.upserted", { ...product, stocks }),
      tx,
    )
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        externalSource: "smart_sales",
        externalProductId: "p",
        inventoryQuantity: 5,
        warehouseStocks: { w: 5, x: 8, y: 3 },
        inventoryPolicy: "track",
      }),
    )
  })
  it("updates existing external products without SKU lookup", async () => {
    vi.mocked(db.query.productModel.findFirst).mockResolvedValue({
      id: "local",
    } as never)
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("stock.updated", { productId: "p", stocks }),
      tx,
    )
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ inventoryQuantity: 5 }),
    )
    expect(db.select).not.toHaveBeenCalled()
  })
  it("adopts only a unique unlinked SKU and sums orderable warehouses without default", async () => {
    selectLimit.mockResolvedValue([{ id: "local" }])
    vi.mocked(integrationSmartSalesService.findByWorkspaceId).mockResolvedValue(
      { defaultWarehouseId: null } as never,
    )
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("product.upserted", { ...product, stocks }),
      tx,
    )
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ externalProductId: "p", inventoryQuantity: 8 }),
    )
    expect(db.insert).not.toHaveBeenCalled()
  })
  it("does not adopt ambiguous SKUs", async () => {
    selectLimit.mockResolvedValue([{ id: "a" }, { id: "b" }])
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("product.upserted", { ...product, stocks }),
      tx,
    )
    expect(db.insert).toHaveBeenCalled()
    expect(db.update).not.toHaveBeenCalled()
  })
  it("ignores stock-only updates for unknown products", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("stock.updated", { productId: "p", stocks }),
      tx,
    )
    expect(db.insert).not.toHaveBeenCalled()
    expect(db.update).not.toHaveBeenCalled()
  })
  it("deactivates deleted products", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("product.deleted", { id: "p" }),
      tx,
    )
    expect(set).toHaveBeenCalledWith({ isActive: false })
  })
})
describe("Smart Sales customers", () => {
  it.each([
    true,
    false,
  ])("normalizes and upserts existing=%s without echo", async (existing) => {
    selectLimit.mockResolvedValue(existing ? [contact] : [])
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("customer.upserted", customer),
      tx,
    )
    const write = existing ? set : values
    expect(write).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: "Buyer",
        phoneNumber: "0901234567",
      }),
    )
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "2", value: "Street" }),
    )
    expect(contactService.invalidate).toHaveBeenCalledWith({
      workspaceId: "1",
      ids: ["2"],
    })
    expect(
      integrationSmartSalesService.pushContactToSmartSales,
    ).not.toHaveBeenCalled()
  })
  it("skips empty phones", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("customer.upserted", { ...customer, phone: " " }),
      tx,
    )
    expect(db.insert).not.toHaveBeenCalled()
  })
})
describe("Smart Sales orders and backfills", () => {
  it.each([
    "order.created",
    "order.updated",
    "order.cancelled",
  ] as const)("syncs %s and emits effects", async (event) => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope(event, order),
      tx,
    )
    expect(db.query.contactModel.findFirst).toHaveBeenCalledWith({
      where: { workspaceId: "1", id: "2" },
    })
    expect(smartSalesRepository.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        contactId: "2",
        externalOrderId: "o",
        source: "poscake",
        status: event === "order.cancelled" ? "cancelled" : "synced",
        syncPayload: expect.objectContaining({ action: "create-order" }),
      }),
      tx,
    )
    expect(emitSmartSalesOrder).toHaveBeenCalledTimes(1)
    expect(broadcastToWorkspaceParty).toHaveBeenCalledTimes(1)
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining("SO1") }),
    )
  })
  it("matches Inbox-originated idempotency keys without replacing syncPayload", async () => {
    vi.mocked(db.query.inboxOrderModel.findFirst)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: "10", idempotencyKey: "cbx-key" } as never)
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("order.updated", order),
      tx,
    )
    expect(db.query.inboxOrderModel.findFirst).toHaveBeenLastCalledWith({
      where: { workspaceId: "1", idempotencyKey: "cbx-key" },
    })
    expect(smartSalesRepository.updateOrder).toHaveBeenCalledWith(
      "1",
      "10",
      expect.objectContaining({ externalOrderId: "o" }),
      tx,
    )
    expect(smartSalesRepository.insertOrder).not.toHaveBeenCalled()
  })
  it("uses phone when link is foreign and creates a contact", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("order.created", {
        ...order,
        link: { ...order.link, workspaceId: "foreign" },
      }),
      tx,
    )
    expect(db.query.contactModel.findFirst).not.toHaveBeenCalled()
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: "1", phoneNumber: "0901234567" }),
    )
  })
  it("skips orders without a valid linked contact or phone", async () => {
    vi.mocked(db.query.contactModel.findFirst).mockResolvedValue(undefined)
    expect(
      await new SmartSalesWebhookService().handleEvent(
        "1",
        envelope("order.created", {
          ...order,
          customer: { ...customer, phone: "" },
        }),
        tx,
      ),
    ).toMatchObject({ skipped: true, reason: "no_contact_or_phone" })
    expect(db.insert).not.toHaveBeenCalled()
    expect(smartSalesRepository.insertOrder).not.toHaveBeenCalled()
    expect(emitSmartSalesOrder).not.toHaveBeenCalled()
  })
  it("suppresses notes, automation, and realtime for individual backfill orders", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("order.updated", { ...order, customer: null }, true),
      tx,
    )
    expect(values).not.toHaveBeenCalled()
    expect(emitSmartSalesOrder).not.toHaveBeenCalled()
    expect(broadcastToWorkspaceParty).not.toHaveBeenCalled()
  })
  it("emits exactly one summary for a batch and suppresses all per-record effects", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope(
        "sync.batch",
        {
          entity: "orders",
          cursor: null,
          items: [
            { ...order, customer: null },
            { ...order, id: "o2", customer: null },
          ],
        },
        true,
      ),
      tx,
    )
    expect(smartSalesRepository.insertOrder).toHaveBeenCalledTimes(2)
    expect(values).not.toHaveBeenCalled()
    expect(emitSmartSalesOrder).not.toHaveBeenCalled()
    expect(broadcastToWorkspaceParty).toHaveBeenCalledExactlyOnceWith("1", {
      eventType: "smartSalesSynced",
      data: { entity: "orders", batch: true },
    })
  })
})

describe("Smart Sales commit boundaries", () => {
  it("does not emit realtime or automation before commit", async () => {
    const service = new SmartSalesWebhookService()
    vi.mocked(smartSalesRepository.withWebhookLock).mockImplementation(
      async (_workspace, fn) => {
        const result = await fn(tx)
        expect(broadcastToWorkspaceParty).not.toHaveBeenCalled()
        expect(emitSmartSalesOrder).not.toHaveBeenCalled()
        return result
      },
    )
    await service.receive("1", envelope("order.created", order))
    expect(broadcastToWorkspaceParty).toHaveBeenCalledTimes(1)
    expect(emitSmartSalesOrder).toHaveBeenCalledTimes(1)
  })
  it("requires loop suppression at inbound customer call sites", async () => {
    const service = new SmartSalesWebhookService()
    const sync = vi.spyOn(service, "syncCustomer")
    await service.handleEvent("1", envelope("customer.upserted", customer), tx)
    expect(sync).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ name: "Buyer" }),
      { skipSmartSalesPush: true },
      tx,
    )
  })
  it("falls back to orderable warehouse sum when configured warehouse is absent", async () => {
    vi.mocked(integrationSmartSalesService.findByWorkspaceId).mockResolvedValue(
      { defaultWarehouseId: "missing" } as never,
    )
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("product.upserted", { ...product, stocks }),
      tx,
    )
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ inventoryQuantity: 8 }),
    )
  })
  it("creates products from optional stock product details", async () => {
    await new SmartSalesWebhookService().handleEvent(
      "1",
      envelope("stock.updated", { productId: "p", product, stocks }),
      tx,
    )
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Box", externalProductId: "p" }),
    )
  })
})
