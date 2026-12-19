import { and, type DatabaseClient, db, eq, sql } from "../client"
import {
  inboxOrderModel,
  integrationSmartSalesModel,
  smartSalesWebhookEventModel,
} from "../schema"

export const smartSalesRepository = {
  // Serialize all inbound writes in a workspace, including phone/SKU fallback matching.
  withWebhookLock<T>(
    workspaceId: string,
    fn: (tx: DatabaseClient) => Promise<T>,
  ) {
    return db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`smart-sales:${workspaceId}`}, 0))`,
      )
      return fn(tx)
    })
  },
  findWebhookEvent: (
    workspaceId: string,
    eventId: string,
    tx: DatabaseClient = db,
  ) =>
    tx.query.smartSalesWebhookEventModel.findFirst({
      where: { workspaceId, eventId },
    }),
  async saveWebhookEvent(
    data: typeof smartSalesWebhookEventModel.$inferInsert,
    tx: DatabaseClient = db,
  ) {
    await tx
      .insert(smartSalesWebhookEventModel)
      .values(data)
      .onConflictDoUpdate({
        target: [
          smartSalesWebhookEventModel.workspaceId,
          smartSalesWebhookEventModel.eventId,
        ],
        set: {
          status: data.status,
          error: data.error ?? null,
          processedAt: data.processedAt ?? null,
        },
      })
  },
  async updateWebhookSecret(workspaceId: string, webhookSecret: string) {
    await db
      .update(integrationSmartSalesModel)
      .set({ webhookSecret })
      .where(eq(integrationSmartSalesModel.workspaceId, workspaceId))
  },

  findConfig: (workspaceId: string, tx: DatabaseClient = db) =>
    tx.query.integrationSmartSalesModel.findFirst({ where: { workspaceId } }),
  async saveConfig(
    data: typeof integrationSmartSalesModel.$inferInsert,
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .insert(integrationSmartSalesModel)
      .values(data)
      .onConflictDoUpdate({
        target: integrationSmartSalesModel.workspaceId,
        set: data,
      })
      .returning()
    if (!row) {
      throw new Error("Smart Sales record not found")
    }
    return row
  },
  disconnect: (workspaceId: string, tx: DatabaseClient = db) =>
    tx
      .delete(integrationSmartSalesModel)
      .where(eq(integrationSmartSalesModel.workspaceId, workspaceId)),
  listOrders: (
    workspaceId: string,
    contactId: string,
    tx: DatabaseClient = db,
  ) =>
    tx.query.inboxOrderModel.findMany({
      where: { workspaceId, contactId },
      orderBy: { createdAt: "desc" },
    }),
  findOrder: (workspaceId: string, id: string, tx: DatabaseClient = db) =>
    tx.query.inboxOrderModel.findFirst({ where: { workspaceId, id } }),
  async insertOrder(
    data: typeof inboxOrderModel.$inferInsert,
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx.insert(inboxOrderModel).values(data).returning()
    if (!row) {
      throw new Error("Smart Sales record not found")
    }
    return row
  },
  async updateOrder(
    workspaceId: string,
    id: string,
    data: Partial<typeof inboxOrderModel.$inferInsert>,
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .update(inboxOrderModel)
      .set(data)
      .where(
        and(
          eq(inboxOrderModel.workspaceId, workspaceId),
          eq(inboxOrderModel.id, id),
        ),
      )
      .returning()
    if (!row) {
      throw new Error("Smart Sales record not found")
    }
    return row
  },
}
