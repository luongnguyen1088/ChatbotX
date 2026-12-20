import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { userModel } from "./auth-user"
import { workspaceModel } from "./workspace"

export const quickBroadcastModel = pgTable(
  "QuickBroadcast",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    createdByUserId: bigintAsString().references(() => userModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    name: text().notNull(),
    inboxIds: jsonb().$type<string[]>().default([]).notNull(),
    includeTagIds: jsonb().$type<string[]>().default([]).notNull(),
    excludeTagIds: jsonb().$type<string[]>().default([]).notNull(),
    messageText: text().notNull(),
    imageUrls: jsonb().$type<string[]>().default([]).notNull(),
    status: text()
      .$type<"queued" | "sending" | "completed" | "failed">()
      .notNull(),
    totalRecipients: integer().default(0).notNull(),
    sentCount: integer().default(0).notNull(),
    failedCount: integer().default(0).notNull(),
    completedAt: timestamp(timestampConfig),
  },
  (table) => [
    index("QuickBroadcast_workspaceId_createdAt_idx").on(
      table.workspaceId,
      table.createdAt.desc(),
    ),
  ],
)
