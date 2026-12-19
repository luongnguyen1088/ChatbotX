import { createHmac, timingSafeEqual } from "node:crypto"
import { z } from "zod"

const timestampPattern = /^\d+$/
const signaturePattern = /^sha256=[a-fA-F0-9]{64}$/
const phoneFormatting = /[\s.()+-]/g
const vietnamPrefix = /^84/
export function normalizeSmartSalesPhone(phone: string | null | undefined) {
  return (phone ?? "").replace(phoneFormatting, "").replace(vietnamPrefix, "0")
}
export function verifySmartSalesSignature(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
  now = Date.now(),
) {
  if (
    !(timestamp && timestampPattern.test(timestamp)) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300 ||
    !signature ||
    !signaturePattern.test(signature)
  ) {
    return false
  }
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest()
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))
}
const id = z.string().min(1)
const money = z.coerce.number().finite()
const stock = z.object({
  warehouseId: z.string().nullish(),
  remainQuantity: z.number().int(),
  minStock: z.number(),
  allowCreateOrder: z.boolean(),
})
const product = z.object({
  id,
  name: z.string(),
  sku: z.string().nullish(),
  unit: z.string(),
  price: money,
  minStock: z.number(),
})
export const smartSalesProductSchema = product.extend({
  stocks: z.array(stock),
})
export const smartSalesStockSchema = z.object({
  productId: id,
  stocks: z.array(stock),
  product: product.optional(),
})
export const smartSalesCustomerSchema = z.object({
  id,
  name: z.string(),
  phone: z.string().nullable(),
  address: z.string().nullish(),
  updatedAt: z.string(),
})
export const smartSalesOrderSchema = z.object({
  id,
  code: z.string(),
  status: z.string(),
  warehouseId: z.string().nullish(),
  total: money,
  shippingFee: money,
  totalDiscount: money,
  prepaid: money,
  moneyToCollect: money,
  cod: money.nullish(),
  reconciliationStatus: z.string().nullish(),
  shippingStatus: z.string().nullish(),
  note: z.string().nullish(),
  appNotes: z.unknown().optional(),
  source: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
  customer: z
    .object({
      id,
      name: z.string(),
      phone: z.string().nullable(),
      address: z.string().nullish(),
    })
    .nullable(),
  items: z.array(
    z.object({
      id,
      productId: z.string().nullish(),
      productName: z.string(),
      sku: z.string().nullish(),
      unit: z.string().nullish(),
      quantity: z.number(),
      price: money,
    }),
  ),
  link: z
    .object({
      idempotencyKey: z.string().optional(),
      workspaceId: z.string().nullish(),
      conversationId: z.string().nullish(),
      contactId: z.string().nullish(),
      channel: z.string().nullish(),
    })
    .nullish(),
})
export const smartSalesWebhookEventTypes = z.enum([
  "order.created",
  "order.updated",
  "order.cancelled",
  "product.upserted",
  "product.deleted",
  "stock.updated",
  "customer.upserted",
  "sync.batch",
  "sync.ping",
])
export type SmartSalesWebhookEventType = z.infer<
  typeof smartSalesWebhookEventTypes
>
export const smartSalesWebhookEnvelopeSchema = z.object({
  eventId: z.uuid(),
  event: smartSalesWebhookEventTypes,
  occurredAt: z.iso.datetime({ offset: true }),
  origin: z.enum(["ssm", "poscake", "chatbotx"]),
  isBackfill: z.boolean(),
  data: z.record(z.string(), z.unknown()),
})
export type SmartSalesWebhookEnvelope = z.infer<
  typeof smartSalesWebhookEnvelopeSchema
>
export const smartSalesBatchSchema = z.object({
  entity: z.enum(["products", "customers", "orders"]),
  cursor: z.string().nullable(),
  items: z.array(z.unknown()),
})
export const smartSalesPingSchema = z.object({
  store: z.object({ code: z.string(), name: z.string() }),
  timestamp: z.union([z.string(), z.number()]),
})
