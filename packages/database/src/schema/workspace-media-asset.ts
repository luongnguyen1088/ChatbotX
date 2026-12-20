import { index, integer, pgTable, text } from "drizzle-orm/pg-core"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { userModel } from "./auth-user"
import { workspaceModel } from "./workspace"

export const workspaceMediaAssetModel = pgTable(
  "WorkspaceMediaAsset",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    name: text().notNull(),
    category: text().notNull().default("general"),
    url: text().notNull(),
    mimeType: text().notNull(),
    size: integer().notNull().default(0),
    createdByUserId: bigintAsString().references(() => userModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
  },
  (table) => [
    index("WorkspaceMediaAsset_workspaceId_category_idx").on(
      table.workspaceId,
      table.category,
    ),
  ],
)
