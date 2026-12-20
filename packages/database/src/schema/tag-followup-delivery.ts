import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { contactModel } from "./contact"
import { contactInboxModel } from "./contact-inbox"
import { conversationModel } from "./conversation"
import { tagFollowupRuleModel } from "./tag-followup-rule"
import { workspaceModel } from "./workspace"

export const tagFollowupDeliveryModel = pgTable(
  "TagFollowupDelivery",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    ruleId: bigintAsString()
      .notNull()
      .references(() => tagFollowupRuleModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    conversationId: bigintAsString()
      .notNull()
      .references(() => conversationModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    contactId: bigintAsString()
      .notNull()
      .references(() => contactModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    contactInboxId: bigintAsString()
      .notNull()
      .references(() => contactInboxModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    anchorIncomingAt: timestamp(timestampConfig).notNull(),
    status: text().$type<"queued" | "sent" | "skipped" | "failed">().notNull(),
    errorMessage: text(),
    sentAt: timestamp(timestampConfig),
  },
  (table) => [
    uniqueIndex("TagFollowupDelivery_rule_conv_anchor_key").on(
      table.ruleId,
      table.conversationId,
      table.anchorIncomingAt,
    ),
    index("TagFollowupDelivery_workspaceId_createdAt_idx").on(
      table.workspaceId,
      table.createdAt.desc(),
    ),
  ],
)
