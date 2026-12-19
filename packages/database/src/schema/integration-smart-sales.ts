import { boolean, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { workspaceModel } from "./workspace"

export const integrationSmartSalesModel = pgTable(
  "IntegrationSmartSales",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, { onDelete: "cascade" }),
    baseUrl: text().notNull(),
    apiToken: text().notNull(),
    webhookSecret: text(),
    defaultWarehouseId: text(),
    defaultWarehouseName: text(),
    storeName: text(),
    autoSyncContact: boolean().default(true).notNull(),
    isActive: boolean().default(true).notNull(),
  },
  (t) => [
    uniqueIndex("IntegrationSmartSales_workspaceId_key").on(t.workspaceId),
  ],
)
