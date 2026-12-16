import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"
export const inboxOrderRelations = defineRelationsPart(schema, (r) => ({
  inboxOrderModel: {
    workspace: r.one.workspaceModel({
      from: r.inboxOrderModel.workspaceId,
      to: r.workspaceModel.id,
    }),
    contact: r.one.contactModel({
      from: r.inboxOrderModel.contactId,
      to: r.contactModel.id,
    }),
    conversation: r.one.conversationModel({
      from: r.inboxOrderModel.conversationId,
      to: r.conversationModel.id,
    }),
  },
}))
