import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"
export const quickBroadcastRelations = defineRelationsPart(schema, (r) => ({
  quickBroadcastModel: {
    workspace: r.one.workspaceModel({
      from: r.quickBroadcastModel.workspaceId,
      to: r.workspaceModel.id,
    }),
    createdByUser: r.one.userModel({
      from: r.quickBroadcastModel.createdByUserId,
      to: r.userModel.id,
    }),
    recipients: r.many.quickBroadcastRecipientModel({
      from: r.quickBroadcastModel.id,
      to: r.quickBroadcastRecipientModel.quickBroadcastId,
    }),
  },
  quickBroadcastRecipientModel: {
    workspace: r.one.workspaceModel({
      from: r.quickBroadcastRecipientModel.workspaceId,
      to: r.workspaceModel.id,
    }),
    broadcast: r.one.quickBroadcastModel({
      from: r.quickBroadcastRecipientModel.quickBroadcastId,
      to: r.quickBroadcastModel.id,
    }),
    conversation: r.one.conversationModel({
      from: r.quickBroadcastRecipientModel.conversationId,
      to: r.conversationModel.id,
    }),
    contact: r.one.contactModel({
      from: r.quickBroadcastRecipientModel.contactId,
      to: r.contactModel.id,
    }),
    contactInbox: r.one.contactInboxModel({
      from: r.quickBroadcastRecipientModel.contactInboxId,
      to: r.contactInboxModel.id,
    }),
  },
}))
