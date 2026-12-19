import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { contactModel } from "./contact"
import { conversationModel } from "./conversation"
import { workspaceModel } from "./workspace"

export type InboxOrderItem = {
  productId: string
  productName: string
  sku?: string | null
  unit?: string
  quantity: number
  price: number
}
export type InboxOrderPayload = {
  action: "create-order"
  idempotencyKey: string
  workspaceId: string
  warehouseId: string
  customer: { name: string; phone: string; address?: string }
  items: { productId: string; quantity: number; price: number }[]
  shippingFee: number
  totalDiscount: number
  prepaid: number
  moneyToCollect: number
  conversationId?: string
  contactId: string
  sellerEmail?: string
  sellerName?: string
  channel?: string
  note?: string
}
export const inboxOrderModel = pgTable(
  "InboxOrder",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, { onDelete: "cascade" }),
    contactId: bigintAsString()
      .notNull()
      .references(() => contactModel.id, { onDelete: "cascade" }),
    conversationId: bigintAsString().references(() => conversationModel.id, {
      onDelete: "set null",
    }),
    channelType: text(),
    idempotencyKey: text().notNull(),
    externalOrderId: text(),
    externalOrderCode: text(),
    externalStatus: text(),
    reconciliationStatus: text(),
    shippingStatus: text(),
    source: text(),
    orderMetadata: jsonb().$type<Record<string, unknown>>(),
    warehouseId: text().notNull(),
    warehouseName: text(),
    customerName: text().notNull(),
    customerPhone: text().notNull(),
    customerAddress: text(),
    items: jsonb().$type<InboxOrderItem[]>().notNull(),
    subtotal: doublePrecision().notNull(),
    shippingFee: integer().default(0).notNull(),
    discount: integer().default(0).notNull(),
    prepaid: integer().default(0).notNull(),
    total: integer().notNull(),
    codAmount: integer().notNull(),
    note: text(),
    status: text()
      .$type<"pending_sync" | "synced" | "failed" | "cancelled">()
      .notNull(),
    syncError: text(),
    createdByUserId: bigintAsString(),
    syncedAt: timestamp(timestampConfig),
    cancelledAt: timestamp(timestampConfig),
    // Immutable remote payload makes retries safe even if contact or catalog data changes.
    syncPayload: jsonb().$type<InboxOrderPayload>().notNull(),
  },
  (t) => [
    uniqueIndex("InboxOrder_workspaceId_externalOrderId_key").on(
      t.workspaceId,
      t.externalOrderId,
    ),
    uniqueIndex("InboxOrder_idempotencyKey_key").on(t.idempotencyKey),
    index("InboxOrder_workspaceId_contactId_idx").on(
      t.workspaceId,
      t.contactId,
    ),
  ],
)
