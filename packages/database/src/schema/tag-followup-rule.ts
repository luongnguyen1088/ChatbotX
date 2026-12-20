import {
  boolean,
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
import { tagModel } from "./tag"
import { workspaceModel } from "./workspace"

export const tagFollowupRuleModel = pgTable(
  "TagFollowupRule",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    tagId: bigintAsString()
      .notNull()
      .references(() => tagModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    name: text().notNull(),
    inboxIds: jsonb().$type<string[] | null>(),
    delayMinutes: integer().notNull(),
    messageText: text().notNull(),
    imageUrl: text(),
    stopOnOrder: boolean().default(true).notNull(),
    enabled: boolean().default(true).notNull(),
    sentCount: integer().default(0).notNull(),
    lastRunAt: timestamp(timestampConfig),
  },
  (table) => [
    index("TagFollowupRule_workspaceId_enabled_idx").on(
      table.workspaceId,
      table.enabled,
    ),
    index("TagFollowupRule_tagId_idx").on(table.tagId),
  ],
)
