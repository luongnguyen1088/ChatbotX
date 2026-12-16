import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"
export const integrationSmartSalesRelations = defineRelationsPart(
  schema,
  (r) => ({
    integrationSmartSalesModel: {
      workspace: r.one.workspaceModel({
        from: r.integrationSmartSalesModel.workspaceId,
        to: r.workspaceModel.id,
      }),
    },
  }),
)
