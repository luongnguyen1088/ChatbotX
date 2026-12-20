import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"
export const workspaceMediaAssetRelations = defineRelationsPart(
  schema,
  (r) => ({
    workspaceMediaAssetModel: {
      workspace: r.one.workspaceModel({
        from: r.workspaceMediaAssetModel.workspaceId,
        to: r.workspaceModel.id,
        optional: false,
      }),
      createdByUser: r.one.userModel({
        from: r.workspaceMediaAssetModel.createdByUserId,
        to: r.userModel.id,
      }),
    },
  }),
)
