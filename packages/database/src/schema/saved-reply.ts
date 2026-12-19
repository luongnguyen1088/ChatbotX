import { jsonb, pgTable, text } from "drizzle-orm/pg-core"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { workspaceModel } from "./workspace"

export type SavedReplyAttachment = {
  path?: string
  url: string
  mimeType?: string
  name?: string
}

export const savedReplyModel = pgTable("SavedReply", {
  ...sharedColumns,
  shortcut: text().notNull(),
  text: text().notNull(),
  category: text(),
  attachments: jsonb().$type<SavedReplyAttachment[]>().default([]).notNull(),
  workspaceId: bigintAsString()
    .notNull()
    .references(() => workspaceModel.id, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
})
