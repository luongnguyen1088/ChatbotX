import { randomUUID } from "node:crypto"
import {
  and,
  type DatabaseClient,
  db,
  eq,
  sql,
} from "@chatbotx.io/database/client"
import { smartSalesRepository } from "@chatbotx.io/database/repositories"
import {
  contactCustomFieldModel,
  contactModel,
  customFieldModel,
  type InboxOrderPayload,
} from "@chatbotx.io/database/schema"
import { z } from "zod"
import { BaseService } from "../base.service"
import { contactService } from "../contact/service"
import { conversationService } from "../conversation/service"
import { integrationSmartSalesService } from "../integration-smart-sales/service"
import { type CreateInboxOrderInput, createInboxOrderSchema } from "./schema"
export class InboxOrderService extends BaseService {
  async listContactOrders(workspaceId: string, contactId: string) {
    try {
      await this.syncContactOrderStatuses(workspaceId, contactId)
    } catch {
      // Remote availability must never prevent reading local Inbox orders.
    }
    return smartSalesRepository.listOrders(workspaceId, contactId)
  }
  async syncContactOrderStatuses(workspaceId: string, contactId: string) {
    const orders = await smartSalesRepository.listOrders(workspaceId, contactId)
    const candidates = orders.filter(
      (order) => order.status === "synced" && order.externalOrderId,
    )
    if (!candidates.length) {
      return
    }
    const remote =
      await integrationSmartSalesService.fetchCustomerOrdersFromSsm(
        workspaceId,
        {
          orderIds: candidates.map((order) => order.externalOrderId ?? ""),
        },
      )
    const cancelled = new Set(
      remote.orders
        .filter((order) => order.status === "cancelled")
        .map((order) => order.id),
    )
    for (const order of candidates) {
      if (cancelled.has(order.externalOrderId ?? "")) {
        await this.locked(workspaceId, order.id, async (tx) => {
          const current = await smartSalesRepository.findOrder(
            workspaceId,
            order.id,
            tx,
          )
          if (
            current?.status === "synced" &&
            current.externalOrderId === order.externalOrderId
          ) {
            await smartSalesRepository.updateOrder(
              workspaceId,
              order.id,
              { status: "cancelled", cancelledAt: new Date(), syncError: null },
              tx,
            )
          }
        })
      }
    }
  }
  async createOrderFromInbox(props: {
    workspaceId: string
    contactId: string
    conversationId?: string
    userId: string
    sellerEmail?: string
    sellerName?: string
    input: CreateInboxOrderInput
  }) {
    const { workspaceId, contactId, conversationId } = props
    const input = createInboxOrderSchema.parse(props.input)
    await integrationSmartSalesService.credentials(workspaceId)
    await contactService.findByIdOrFail({ workspaceId, id: contactId })
    const conversation = conversationId
      ? await db.query.conversationModel.findFirst({
          where: { id: conversationId, workspaceId, contactId },
        })
      : null
    if (conversationId && !conversation) {
      throw new Error("Conversation does not belong to contact")
    }
    const targetSellerUserId =
      input.sellerUserId ?? conversation?.assignedUserId ?? props.userId
    const seller = await db.query.workspaceMemberModel.findFirst({
      where: { workspaceId, userId: targetSellerUserId },
      with: { user: true },
    })
    if (!seller?.user) {
      throw new Error("Seller is not a member of this workspace")
    }
    const contactInbox = await db.query.contactInboxModel.findFirst({
      where: { contactId },
      orderBy: { lastMessageAt: "desc" },
    })
    const catalog = await integrationSmartSalesService.fetchCatalog(
      workspaceId,
      {
        warehouseId: input.warehouseId,
        productIds: input.items.map((item) => item.productId),
      },
    )
    if (catalog.warehouseId !== input.warehouseId) {
      throw new Error("Invalid warehouse")
    }
    const warehouseName = catalog.warehouses.find(
      (w) => w.id === input.warehouseId,
    )?.name
    const items = input.items.map((item) => {
      const product = catalog.products.find((p) => p.id === item.productId)
      if (!product) {
        throw new Error("Product unavailable")
      }
      if (item.quantity > product.stock) {
        throw new Error("Insufficient stock")
      }
      return {
        ...item,
        productName: product.name,
        sku: product.sku,
        unit: product.unit,
      }
    })
    const subtotal = items.reduce((sum, i) => sum + i.quantity * i.price, 0)
    const total = subtotal + input.shippingFee - input.discount
    const idempotencyKey = `cbx_${workspaceId}_${randomUUID()}`
    const payload: InboxOrderPayload = {
      action: "create-order",
      idempotencyKey,
      workspaceId,
      warehouseId: input.warehouseId,
      customer: {
        name: input.customerName,
        phone: input.customerPhone,
        address: input.customerAddress,
      },
      items: input.items.map(({ productId, quantity, price }) => ({
        productId,
        quantity,
        price,
      })),
      shippingFee: input.shippingFee,
      totalDiscount: input.discount,
      prepaid: input.prepaid,
      moneyToCollect: total - input.prepaid,
      contactId,
      conversationId,
      sellerName:
        seller.user.name ||
        (targetSellerUserId === props.userId ? props.sellerName : undefined),
      sellerEmail:
        seller.user.email ||
        (targetSellerUserId === props.userId ? props.sellerEmail : undefined),
      channel: contactInbox?.channel,
      note: input.note,
    }
    const order = await smartSalesRepository.insertOrder({
      workspaceId,
      contactId,
      conversationId,
      idempotencyKey,
      warehouseId: input.warehouseId,
      warehouseName,
      channelType: contactInbox?.channel,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerAddress: input.customerAddress,
      items,
      subtotal,
      shippingFee: input.shippingFee,
      discount: input.discount,
      prepaid: input.prepaid,
      total,
      codAmount: total - input.prepaid,
      note: input.note,
      status: "pending_sync",
      createdByUserId: props.userId,
      syncPayload: payload,
    })
    const claimed =
      conversation &&
      !conversation.assignedUserId &&
      !conversation.assignedInboxTeamId
        ? await conversationService.claimIfUnassigned({
            workspaceId,
            conversationId: conversation.id,
            userId: targetSellerUserId,
          })
        : undefined
    return {
      ...(await this.retryOrderSync(workspaceId, order.id)),
      claimedAssigneeUserId: claimed?.assignedUserId ?? null,
      claimedAssigneeUser: claimed
        ? {
            id: seller.user.id,
            name: seller.user.name,
            email: seller.user.email,
            image: seller.user.image,
          }
        : null,
    }
  }
  locked<T>(
    workspaceId: string,
    orderId: string,
    fn: (tx: DatabaseClient) => Promise<T>,
  ) {
    return db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${workspaceId}:${orderId}`}, 0))`,
      )
      return fn(tx)
    })
  }
  async retryOrderSync(workspaceId: string, orderId: string) {
    const result = await this.locked(workspaceId, orderId, async (tx) => {
      const order = await smartSalesRepository.findOrder(
        workspaceId,
        orderId,
        tx,
      )
      if (!order) {
        throw new Error("Order not found")
      }
      if (order.status === "cancelled") {
        throw new Error("Order is cancelled")
      }
      if (order.status === "synced") {
        return { order, synced: true }
      }
      try {
        const config =
          await integrationSmartSalesService.credentials(workspaceId)
        const result = z
          .object({ order: z.object({ id: z.string(), code: z.string() }) })
          .parse(
            await integrationSmartSalesService.request(
              config.baseUrl,
              config.apiToken,
              undefined,
              order.syncPayload,
            ),
          )
        return {
          order: await smartSalesRepository.updateOrder(
            workspaceId,
            orderId,
            {
              status: "synced",
              syncError: null,
              externalOrderId: result.order.id,
              externalOrderCode: result.order.code,
              syncedAt: new Date(),
            },
            tx,
          ),
          synced: true,
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Smart Sales sync failed"
        return {
          order: await smartSalesRepository.updateOrder(
            workspaceId,
            orderId,
            { status: "failed", syncError: message },
            tx,
          ),
          synced: false,
          error: message,
        }
      }
    })
    if (
      result.synced &&
      (await integrationSmartSalesService.findByWorkspaceId(workspaceId))
        ?.autoSyncContact
    ) {
      try {
        await this.syncContact(result.order)
      } catch {
        return { ...result, contactSyncFailed: true }
      }
    }
    return result
  }
  async syncContact(
    order: Awaited<ReturnType<typeof smartSalesRepository.insertOrder>>,
  ) {
    await db.transaction(async (tx) => {
      await tx
        .update(contactModel)
        .set({
          firstName: order.customerName,
          lastName: null,
          phoneNumber: order.customerPhone,
        })
        .where(
          and(
            eq(contactModel.workspaceId, order.workspaceId),
            eq(contactModel.id, order.contactId),
          ),
        )
      if (order.customerAddress) {
        const [field] = await tx
          .insert(customFieldModel)
          .values({
            workspaceId: order.workspaceId,
            name: "address",
            type: "shortText",
          })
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
          throw new Error("Address field could not be created")
        }
        await tx
          .insert(contactCustomFieldModel)
          .values({
            contactId: order.contactId,
            customFieldId: field.id,
            value: order.customerAddress,
          })
          .onConflictDoUpdate({
            target: [
              contactCustomFieldModel.contactId,
              contactCustomFieldModel.customFieldId,
            ],
            set: { value: order.customerAddress },
          })
      }
    })
    await contactService.invalidate({
      workspaceId: order.workspaceId,
      ids: [order.contactId],
    })
  }
  cancelInboxOrder(workspaceId: string, orderId: string, reason?: string) {
    return this.locked(workspaceId, orderId, async (tx) => {
      const order = await smartSalesRepository.findOrder(
        workspaceId,
        orderId,
        tx,
      )
      if (!order) {
        throw new Error("Order not found")
      }
      if (order.status === "cancelled") {
        return order
      }
      if (order.externalOrderId) {
        const config =
          await integrationSmartSalesService.credentials(workspaceId)
        await integrationSmartSalesService.request(
          config.baseUrl,
          config.apiToken,
          undefined,
          {
            action: "cancel-order",
            orderId: order.externalOrderId,
            reason,
          },
        )
      }
      return smartSalesRepository.updateOrder(
        workspaceId,
        orderId,
        {
          status: "cancelled",
          cancelledAt: new Date(),
          syncError: null,
        },
        tx,
      )
    })
  }
}
export const inboxOrderService = new InboxOrderService()
