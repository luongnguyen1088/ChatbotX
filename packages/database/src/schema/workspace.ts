import { boolean, index, jsonb, pgTable, text } from "drizzle-orm/pg-core"
import {
  bigintAsString,
  ROOT_TENANT_ID,
  sharedColumns,
} from "../partials/shared"
import { userModel } from "./auth-user"
import { tenantModel } from "./enterprise/tenant"

export type WorkspaceInboxSettings = {
  autoAssign?: {
    enabled: boolean
    mode: "round_robin"
    onlyOnline: boolean
    keepPreviousAssignee: boolean
    agentUserIds: string[]
  }
  vietQr?: {
    enabled: boolean
    bankBin: string
    bankShortName: string
    accountNumber: string
    accountName: string
    template: "compact2" | "compact" | "qr_only" | "print"
    notePrefix: string
    autoTagOnOrder: boolean
    autoTagName: string
  }
  facebookComments?: { autoHideMode: "off" | "phone_only" | "all" }
}

export const workspaceModel = pgTable(
  "Workspace",
  {
    ...sharedColumns,
    name: text().notNull(),
    defaultReply: text(),
    inboxSettings: jsonb().$type<WorkspaceInboxSettings>(),
    targetCountry: text(),
    language: text().notNull().default("en"),
    timezone: text().notNull().default("UTC"),
    brandColor: text().notNull().default("#016DFF"),
    developmentMode: boolean().default(false).notNull(),
    logo: text(),
    ownerId: bigintAsString()
      .notNull()
      .references(() => userModel.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    // Owner-derived tenant stamp (set by the workspace create service, never
    // request-derived). Lets a reseller's whole tenant be scanned by tenantId
    // regardless of which host created the workspace.
    tenantId: bigintAsString()
      .notNull()
      .default(ROOT_TENANT_ID)
      .references(() => tenantModel.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    token: text(),
  },
  (table) => [index("Workspace_tenantId_idx").on(table.tenantId)],
)
