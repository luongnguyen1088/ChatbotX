import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { workspaceModel } from "./workspace"

export const smartSalesWebhookEventModel = pgTable(
  "SmartSalesWebhookEvent",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, { onDelete: "cascade" }),
    eventId: text().notNull(),
    eventType: text().notNull(),
    status: text().$type<"processing" | "processed" | "failed">().notNull(),
    error: text(),
    processedAt: timestamp(timestampConfig),
  },
  (t) => [
    uniqueIndex("SmartSalesWebhookEvent_workspaceId_eventId_key").on(
      t.workspaceId,
      t.eventId,
    ),
  ],
)
