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
import { quickBroadcastModel } from "./quick-broadcast"
import { workspaceModel } from "./workspace"

export const quickBroadcastRecipientModel = pgTable(
  "QuickBroadcastRecipient",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    quickBroadcastId: bigintAsString()
      .notNull()
      .references(() => quickBroadcastModel.id, {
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
    status: text()
      .$type<"pending" | "processing" | "sent" | "failed">()
      .notNull(),
    errorMessage: text(),
    sentAt: timestamp(timestampConfig),
  },
  (table) => [
    uniqueIndex("QuickBroadcastRecipient_broadcast_conv_key").on(
      table.quickBroadcastId,
      table.conversationId,
    ),
    index("QuickBroadcastRecipient_broadcast_status_idx").on(
      table.quickBroadcastId,
      table.status,
    ),
  ],
)
