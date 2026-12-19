import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"
export const smartSalesWebhookEventRelations = defineRelationsPart(
  schema,
  (r) => ({
    smartSalesWebhookEventModel: {
      workspace: r.one.workspaceModel({
        from: r.smartSalesWebhookEventModel.workspaceId,
        to: r.workspaceModel.id,
      }),
    },
  }),
)
