import { and, type DatabaseClient, db, eq } from "../client"
import { inboxOrderModel, integrationSmartSalesModel } from "../schema"

export const smartSalesRepository = {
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
