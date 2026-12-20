import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"
export const tagFollowupRelations = defineRelationsPart(schema, (r) => ({
  tagFollowupRuleModel: {
    workspace: r.one.workspaceModel({
      from: r.tagFollowupRuleModel.workspaceId,
      to: r.workspaceModel.id,
    }),
    tag: r.one.tagModel({
      from: r.tagFollowupRuleModel.tagId,
      to: r.tagModel.id,
    }),
    deliveries: r.many.tagFollowupDeliveryModel({
      from: r.tagFollowupRuleModel.id,
      to: r.tagFollowupDeliveryModel.ruleId,
    }),
  },
  tagFollowupDeliveryModel: {
    workspace: r.one.workspaceModel({
      from: r.tagFollowupDeliveryModel.workspaceId,
      to: r.workspaceModel.id,
    }),
    rule: r.one.tagFollowupRuleModel({
      from: r.tagFollowupDeliveryModel.ruleId,
      to: r.tagFollowupRuleModel.id,
    }),
    conversation: r.one.conversationModel({
      from: r.tagFollowupDeliveryModel.conversationId,
      to: r.conversationModel.id,
    }),
    contact: r.one.contactModel({
      from: r.tagFollowupDeliveryModel.contactId,
      to: r.contactModel.id,
    }),
    contactInbox: r.one.contactInboxModel({
      from: r.tagFollowupDeliveryModel.contactInboxId,
      to: r.contactInboxModel.id,
    }),
  },
}))
