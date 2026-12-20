import {
  and,
  type DatabaseClient,
  db,
  eq,
  isNull,
  sql,
} from "@chatbotx.io/database/client"
import { smartSalesRepository } from "@chatbotx.io/database/repositories"
import {
  contactCustomFieldModel,
  contactModel,
  contactNoteModel,
  customFieldModel,
  type InboxOrderPayload,
  productModel,
} from "@chatbotx.io/database/schema"
import { emitSmartSalesOrder } from "@chatbotx.io/events"
import { RealtimeEventType } from "@chatbotx.io/partysocket-config"
import { z } from "zod"
import { BaseService } from "../base.service"
import { contactService } from "../contact/service"
import { logger } from "../logger"
import { broadcastToWorkspaceParty } from "../platform/realtime-broadcast"
import { integrationSmartSalesService } from "./service"
import {
  normalizeSmartSalesPhone,
  type SmartSalesWebhookEnvelope,
  smartSalesBatchSchema,
  smartSalesCustomerSchema,
  smartSalesOrderSchema,
  smartSalesProductSchema,
  smartSalesStockSchema,
} from "./webhook.schema"

const numericId = /^\d+$/
type SyncOptions = { skipSmartSalesPush: true }
export class SmartSalesWebhookService extends BaseService {
  async receive(workspaceId: string, envelope: SmartSalesWebhookEnvelope) {
    const effects: Array<() => Promise<unknown>> = []
    let result: { ok: boolean; deduplicated?: boolean }
    try {
      result = await smartSalesRepository.withWebhookLock(
        workspaceId,
        async (tx) => {
          const previous = await smartSalesRepository.findWebhookEvent(
            workspaceId,
            envelope.eventId,
            tx,
          )
          if (previous?.status === "processed") {
            return { ok: true, deduplicated: true }
          }
          await smartSalesRepository.saveWebhookEvent(
            {
              workspaceId,
              eventId: envelope.eventId,
              eventType: envelope.event,
              status: "processing",
            },
            tx,
          )
          await this.handleEvent(workspaceId, envelope, tx, effects)
          await smartSalesRepository.saveWebhookEvent(
            {
              workspaceId,
              eventId: envelope.eventId,
              eventType: envelope.event,
              status: "processed",
              processedAt: new Date(),
            },
            tx,
          )
          return { ok: true }
        },
      )
    } catch (error) {
      // Never persist payloads, customer details, or credentials in failure records.
      await smartSalesRepository.withWebhookLock(workspaceId, async (tx) => {
        const previous = await smartSalesRepository.findWebhookEvent(
          workspaceId,
          envelope.eventId,
          tx,
        )
        if (previous?.status !== "processed") {
          await smartSalesRepository.saveWebhookEvent(
            {
              workspaceId,
              eventId: envelope.eventId,
              eventType: envelope.event,
              status: "failed",
              error: "Smart Sales webhook processing failed",
            },
            tx,
          )
        }
      })
      throw error
    }
    // Publish only after commit so realtime readers and flows see the new data.
    if (!result.deduplicated) {
      await contactService.invalidate({ workspaceId })
      const outcomes = await Promise.allSettled(
        effects.map((effect) => effect()),
      )
      if (outcomes.some((outcome) => outcome.status === "rejected")) {
        logger.warn(
          { workspaceId, eventId: envelope.eventId },
          "Smart Sales post-commit notification failed",
        )
      }
    }
    return result
  }
  async syncCustomer(
    workspaceId: string,
    input: { name: string; phone?: string | null; address?: string | null },
    options: SyncOptions,
    tx: DatabaseClient,
    contactId?: string,
  ) {
    // Internal write path deliberately bypasses public Contact/custom-field emitters.
    // skipSmartSalesPush is required at every inbound call site to prevent echoes.
    if (!options.skipSmartSalesPush) {
      throw new Error("Inbound contact sync requires loop suppression")
    }
    const phone = normalizeSmartSalesPhone(input.phone)
    if (!(contactId || phone)) {
      return
    }
    const existing = contactId
      ? await tx.query.contactModel.findFirst({
          where: { workspaceId, id: contactId },
        })
      : (
          await tx
            .select()
            .from(contactModel)
            .where(
              and(
                eq(contactModel.workspaceId, workspaceId),
                sql`regexp_replace(regexp_replace(coalesce(${contactModel.phoneNumber}, ''), '[[:space:].()+-]', '', 'g'), '^84', '0') = ${phone}`,
              ),
            )
            .limit(1)
        )[0]
    const values = {
      firstName: input.name,
      lastName: null,
      ...(phone ? { phoneNumber: phone } : {}),
    }
    const [contact] = existing
      ? await tx
          .update(contactModel)
          .set(values)
          .where(
            and(
              eq(contactModel.workspaceId, workspaceId),
              eq(contactModel.id, existing.id),
            ),
          )
          .returning()
      : await tx
          .insert(contactModel)
          .values({ workspaceId, ...values })
          .returning()
    if (!contact) {
      throw new Error("Contact sync failed")
    }
    if (input.address !== undefined && input.address !== null) {
      const [field] = await tx
        .insert(customFieldModel)
        .values({ workspaceId, name: "address", type: "shortText" })
        .onConflictDoUpdate({
          target: [
            customFieldModel.workspaceId,
            customFieldModel.type,
            customFieldModel.name,
          ],
          set: { name: "address" },
        })
        .returning()
      if (!field) {
        throw new Error("Address field sync failed")
      }
      await tx
        .insert(contactCustomFieldModel)
        .values({
          contactId: contact.id,
          customFieldId: field.id,
          value: input.address,
        })
        .onConflictDoUpdate({
          target: [
            contactCustomFieldModel.contactId,
            contactCustomFieldModel.customFieldId,
          ],
          set: { value: input.address },
        })
    }
    await contactService.invalidate({ workspaceId, ids: [contact.id] })
    return contact
  }
  async syncProduct(
    workspaceId: string,
    input: z.infer<typeof smartSalesStockSchema>,
    tx: DatabaseClient,
  ) {
    const where = {
      workspaceId,
      externalSource: "smart_sales",
      externalProductId: input.productId,
    }
    let existing = await tx.query.productModel.findFirst({
      where,
      columns: { id: true },
    })
    if (!(existing || input.product)) {
      return
    }
    if (!existing && input.product?.sku) {
      const matches = await tx
        .select({ id: productModel.id })
        .from(productModel)
        .where(
          and(
            eq(productModel.workspaceId, workspaceId),
            eq(productModel.sku, input.product.sku),
            isNull(productModel.externalProductId),
          ),
        )
        .limit(2)
      if (matches.length === 1) {
        existing = matches[0]
      }
    }
    const config =
      await integrationSmartSalesService.findByWorkspaceId(workspaceId)
    const warehouseStocks = Object.fromEntries(
      input.stocks.map((stock) => [stock.warehouseId, stock.remainQuantity]),
    )
    const selected = config?.defaultWarehouseId
      ? warehouseStocks[config.defaultWarehouseId]
      : undefined
    const inventoryQuantity =
      selected ??
      input.stocks
        .filter((stock) => stock.allowCreateOrder)
        .reduce((sum, stock) => sum + stock.remainQuantity, 0)
    const values = {
      ...where,
      ...(input.product
        ? {
            name: input.product.name,
            sku: input.product.sku ?? null,
            price: input.product.price,
          }
        : {}),
      warehouseStocks,
      inventoryQuantity,
      inventoryPolicy: "track" as const,
      isActive: true,
    }
    if (existing) {
      await tx
        .update(productModel)
        .set(values)
        .where(
          and(
            eq(productModel.workspaceId, workspaceId),
            eq(productModel.id, existing.id),
          ),
        )
    } else if (input.product) {
      await tx
        .insert(productModel)
        .values({ ...values, name: input.product.name })
        .onConflictDoUpdate({
          target: [
            productModel.workspaceId,
            productModel.externalSource,
            productModel.externalProductId,
          ],
          set: values,
        })
    }
  }
  async syncOrder(
    workspaceId: string,
    envelope: SmartSalesWebhookEnvelope,
    tx: DatabaseClient,
    effects?: Array<() => Promise<unknown>>,
  ) {
    const order = smartSalesOrderSchema.parse(envelope.data)
    const link =
      order.link &&
      (!order.link.workspaceId || order.link.workspaceId === workspaceId)
        ? order.link
        : null
    const linkedContact =
      link?.contactId && numericId.test(link.contactId)
        ? await tx.query.contactModel.findFirst({
            where: { workspaceId, id: link.contactId },
          })
        : undefined
    let contact = linkedContact
    if (
      order.customer &&
      (linkedContact || normalizeSmartSalesPhone(order.customer.phone))
    ) {
      contact = await this.syncCustomer(
        workspaceId,
        order.customer,
        { skipSmartSalesPush: true },
        tx,
        linkedContact?.id,
      )
    }
    if (!contact) {
      logger.info(
        { workspaceId, eventId: envelope.eventId },
        "Skipped Smart Sales order without contact or phone",
      )
      return { skipped: true, reason: "no_contact_or_phone" }
    }
    const existing =
      (await tx.query.inboxOrderModel.findFirst({
        where: { workspaceId, externalOrderId: order.id },
      })) ??
      (link?.idempotencyKey
        ? await tx.query.inboxOrderModel.findFirst({
            where: { workspaceId, idempotencyKey: link.idempotencyKey },
          })
        : undefined)
    const cancelled =
      envelope.event === "order.cancelled" || order.status === "cancelled"
    const conversation =
      link?.conversationId && numericId.test(link.conversationId)
        ? await tx.query.conversationModel.findFirst({
            where: {
              workspaceId,
              id: link.conversationId,
              contactId: contact.id,
            },
          })
        : undefined
    const idempotencyKey =
      existing?.idempotencyKey ?? `ssm_${workspaceId}_${order.id}`
    const warehouseId = order.warehouseId ?? ""
    const normalizedItems = order.items.map((item) => ({
      ...item,
      productId: item.productId ?? "",
      unit: item.unit ?? undefined,
    }))
    const payload: InboxOrderPayload = {
      action: "create-order",
      workspaceId,
      idempotencyKey,
      warehouseId,
      contactId: contact.id,
      customer: {
        name: order.customer?.name ?? contact.fullName ?? "",
        phone:
          normalizeSmartSalesPhone(order.customer?.phone) ||
          contact.phoneNumber ||
          "",
        address: order.customer?.address ?? undefined,
      },
      items: normalizedItems,
      shippingFee: order.shippingFee,
      totalDiscount: order.totalDiscount,
      prepaid: order.prepaid,
      moneyToCollect: order.moneyToCollect,
    }
    const values = {
      workspaceId,
      contactId: contact.id,
      idempotencyKey,
      externalOrderId: order.id,
      externalOrderCode: order.code,
      ...(conversation ? { conversationId: conversation.id } : {}),
      warehouseId,
      customerName: payload.customer.name,
      customerPhone: payload.customer.phone,
      customerAddress: order.customer?.address,
      status: cancelled ? ("cancelled" as const) : ("synced" as const),
      externalStatus: order.status,
      reconciliationStatus: order.reconciliationStatus ?? null,
      shippingStatus: order.shippingStatus ?? null,
      source: order.source ?? envelope.origin,
      total: order.total,
      subtotal: normalizedItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      ),
      shippingFee: order.shippingFee,
      discount: order.totalDiscount,
      prepaid: order.prepaid,
      codAmount: order.cod ?? order.moneyToCollect,
      note: order.note,
      items: normalizedItems,
      orderMetadata: {
        ...order,
        origin: envelope.origin,
        occurredAt: envelope.occurredAt,
      },
      cancelledAt: cancelled ? (existing?.cancelledAt ?? new Date()) : null,
      syncedAt: new Date(),
      syncError: null,
    }
    const saved = existing
      ? await smartSalesRepository.updateOrder(
          workspaceId,
          existing.id,
          values,
          tx,
        )
      : await smartSalesRepository.insertOrder(
          { ...values, syncPayload: payload },
          tx,
        )
    if (!envelope.isBackfill) {
      await tx.insert(contactNoteModel).values({
        contactId: contact.id,
        text: `Đơn ${order.code}: ${order.status} — ${order.total.toLocaleString("vi-VN")}đ`,
      })
      await contactService.invalidate({ workspaceId, ids: [contact.id] })
      let type:
        | "smartSalesOrderCreated"
        | "smartSalesOrderUpdated"
        | "smartSalesOrderCancelled" = "smartSalesOrderUpdated"
      if (envelope.event === "order.created") {
        type = "smartSalesOrderCreated"
      }
      if (cancelled) {
        type = "smartSalesOrderCancelled"
      }
      const notify = () =>
        emitSmartSalesOrder(type, workspaceId, contact.id, {
          ...order,
          inboxOrderId: saved.id,
          eventId: envelope.eventId,
        })
      if (effects) {
        effects.push(notify)
      } else {
        await notify()
      }
    }
    return { contactId: contact.id, orderId: saved.id }
  }
  async broadcast(
    workspaceId: string,
    data: {
      entity: string
      batch?: boolean
      contactId?: string
      orderId?: string
    },
  ) {
    await broadcastToWorkspaceParty(workspaceId, {
      eventType: RealtimeEventType.smartSalesSynced,
      data,
    })
  }
  async handleEvent(
    workspaceId: string,
    envelope: SmartSalesWebhookEnvelope,
    tx: DatabaseClient = db,
    effects?: Array<() => Promise<unknown>>,
  ): Promise<unknown> {
    let entity = "products"
    let result: { contactId?: string; orderId?: string; skipped?: boolean } = {}
    switch (envelope.event) {
      case "product.upserted": {
        const product = smartSalesProductSchema.parse(envelope.data)
        await this.syncProduct(
          workspaceId,
          { productId: product.id, product, stocks: product.stocks },
          tx,
        )
        break
      }
      case "stock.updated":
        await this.syncProduct(
          workspaceId,
          smartSalesStockSchema.parse(envelope.data),
          tx,
        )
        break
      case "product.deleted": {
        const { id } = z.object({ id: z.string().min(1) }).parse(envelope.data)
        await tx
          .update(productModel)
          .set({ isActive: false })
          .where(
            and(
              eq(productModel.workspaceId, workspaceId),
              eq(productModel.externalSource, "smart_sales"),
              eq(productModel.externalProductId, id),
            ),
          )
        break
      }
      case "customer.upserted": {
        entity = "customers"
        const customer = await this.syncCustomer(
          workspaceId,
          smartSalesCustomerSchema.parse(envelope.data),
          { skipSmartSalesPush: true },
          tx,
        )
        result = customer ? { contactId: customer.id } : { skipped: true }
        break
      }
      case "order.created":
      case "order.updated":
      case "order.cancelled":
        entity = "orders"
        result = await this.syncOrder(workspaceId, envelope, tx, effects)
        break
      case "sync.batch": {
        const batch = smartSalesBatchSchema.parse(envelope.data)
        const event = {
          products: "product.upserted",
          customers: "customer.upserted",
          orders: "order.updated",
        } as const
        for (const item of batch.items) {
          await this.handleEvent(
            workspaceId,
            {
              ...envelope,
              event: event[batch.entity],
              isBackfill: true,
              data: z.record(z.string(), z.unknown()).parse(item),
            },
            tx,
            effects,
          )
        }
        const notify = () =>
          this.broadcast(workspaceId, { entity: batch.entity, batch: true })
        if (effects) {
          effects.push(notify)
        } else {
          await notify()
        }
        return { ok: true }
      }
      case "sync.ping":
        return { ok: true, pong: true }
      default:
        return { skipped: true }
    }
    if (!(envelope.isBackfill || result.skipped)) {
      const notify = () => this.broadcast(workspaceId, { entity, ...result })
      if (effects) {
        effects.push(notify)
      } else {
        await notify()
      }
    }
    return result
  }
}
export const smartSalesWebhookService = new SmartSalesWebhookService()
