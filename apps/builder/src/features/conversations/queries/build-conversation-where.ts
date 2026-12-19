import type { SQLWrapper } from "@chatbotx.io/database/client"
import { sql } from "@chatbotx.io/database/client"
import { applyContactFilter } from "@chatbotx.io/database/queries"
import { parseBigIntId } from "@chatbotx.io/utils"
import type { ListConversationsRequest } from "../schema/query"
export type ConversationCursor = { lastActivityAt: Date | null; id: string }
export function buildConversationWhere(
  workspaceId: string,
  input: Omit<ListConversationsRequest, "workspaceId">,
  cursor: ConversationCursor | null,
): Record<string, unknown> {
  const tags = input.tags ?? []
  const isArchiveView = tags.includes("archived")

  const where: Record<string, unknown> = {
    workspaceId,
  }

  if (!isArchiveView) {
    where.archivedAt = { isNull: true }
  }

  if (!tags.includes("blocked")) {
    where.contact = { blockedAt: { isNull: true } }
  }

  // ── Cursor condition ──────────────────────────────────────────────────────
  if (cursor) {
    where.OR = cursor.lastActivityAt
      ? [
          { lastActivityAt: { lt: cursor.lastActivityAt } },
          { lastActivityAt: { isNull: true } },
          {
            lastActivityAt: cursor.lastActivityAt,
            id: { lt: cursor.id },
          },
        ]
      : [
          {
            lastActivityAt: { isNull: true },
            id: { lt: cursor.id },
          },
        ]
  }

  // ── botCategory ──────────────────────────────────────────────────────────
  if (input.botCategory) {
    if (input.botCategory === "bot") {
      where.botEnabled = true
    } else if (input.botCategory === "human") {
      where.botEnabled = false
    }
  }

  // ── botEnabled (explicit boolean override) ───────────────────────────────
  if (input.botEnabled !== null && input.botEnabled !== undefined) {
    where.botEnabled = input.botEnabled
  }

  // ── assignedId ───────────────────────────────────────────────────────────
  if (input.assignedId !== null && input.assignedId !== undefined) {
    if (input.assignedId === "unassigned") {
      where.assignedUserId = { isNull: true }
      where.assignedInboxTeamId = { isNull: true }
    } else if (input.assignedId.startsWith("u_")) {
      const userId = parseBigIntId(input.assignedId.slice(2))
      if (userId) {
        where.assignedUserId = userId
      }
    } else if (input.assignedId.startsWith("t_")) {
      const inboxTeamId = parseBigIntId(input.assignedId.slice(2))
      if (inboxTeamId) {
        where.assignedInboxTeamId = inboxTeamId
      }
    }
  }

  // ── channel (via contactInboxes relation) ────────────────────────────────
  const contactInboxWhere: Record<string, unknown> = {}
  if (input.channel && input.channel !== "omnichannel") {
    contactInboxWhere.channel = input.channel
  }
  if (input.inboxId) {
    contactInboxWhere.inboxId = input.inboxId
  }
  if (Object.keys(contactInboxWhere).length > 0) {
    where.contactInboxes = contactInboxWhere
  }

  // ── keyword (contact firstName / lastName ILIKE) ─────────────────────────
  const keyword = input.keyword?.trim().toLowerCase()
  if (keyword) {
    const pattern = `%${keyword.replace(/[\\%_]/g, "\\$&")}%`
    const contactMatch = {
      contact: {
        OR: [
          { firstName: { ilike: pattern } },
          { lastName: { ilike: pattern } },
          { phoneNumber: { ilike: pattern } },
        ],
      },
    }
    const messageMatch =
      keyword.length >= 2
        ? {
            RAW: (table: { id: SQLWrapper }) =>
              sql`EXISTS (SELECT 1 FROM "Message" m WHERE m."conversationId" = ${table.id} AND m."workspaceId" = ${workspaceId} AND m."deletedAt" IS NULL AND m."createdAt" >= NOW() - INTERVAL '90 days' AND m."text" ILIKE ${pattern} ESCAPE '\\')`,
          }
        : { RAW: sql`false` }
    const scope = input.searchScope ?? "all"
    if (scope === "contact") {
      where.contact = { ...(where.contact as object), ...contactMatch.contact }
    } else {
      const searchMatch =
        scope === "message"
          ? messageMatch
          : {
              OR:
                keyword.length >= 2
                  ? [contactMatch, messageMatch]
                  : [contactMatch],
            }
      where.AND = [...((where.AND as object[]) ?? []), searchMatch]
    }
  }
  if (tags.includes("reminderDue")) {
    where.reminderAt = { isNotNull: true, lte: sql`now()` }
  }

  // ── tags ──────────────────────────────────────────────────────────────────
  if (tags.includes("noAdminReply")) {
    where.AND = [
      ...((where.AND as object[]) ?? []),
      {
        OR: [
          {
            adminRepliedAt: { isNull: true },
            contactRepliedAt: { isNotNull: true },
          },
          { contactRepliedAt: { gt: sql`"adminRepliedAt"` } },
        ],
      },
    ]
  }
  if (tags.includes("unread")) {
    where.AND = [
      ...((where.AND as object[]) ?? []),
      {
        OR: [
          {
            agentLastReadAt: { isNull: true },
            contactRepliedAt: { isNotNull: true },
          },
          { contactRepliedAt: { gt: sql`"agentLastReadAt"` } },
        ],
      },
    ]
  }
  if (tags.includes("followUp")) {
    where.followed = true
  }
  if (tags.includes("archived")) {
    where.archivedAt = { isNotNull: true }
  }
  if (tags.includes("blocked")) {
    where.contact = {
      ...(typeof where.contact === "object" && where.contact !== null
        ? where.contact
        : {}),
      blockedAt: { isNotNull: true },
    }
  }

  // ── contactFilter (complex filter builder) ───────────────────────────────
  if (input.contactFilter) {
    const contactFilterWhere = applyContactFilter(input.contactFilter)
    if (Object.keys(contactFilterWhere).length > 0) {
      where.contact = {
        ...(typeof where.contact === "object" && where.contact !== null
          ? where.contact
          : {}),
        AND: [contactFilterWhere],
      }
    }
  }

  if (input.kind === "message") {
    where.sourceId = { isNull: true }
  }
  if (input.kind === "comment") {
    where.sourceId = { isNotNull: true }
  }
  if (input.hasPhone && input.hasPhone !== "all") {
    const phone =
      input.hasPhone === "with_phone"
        ? { phoneNumber: { isNotNull: true, ne: "" } }
        : { OR: [{ phoneNumber: { isNull: true } }, { phoneNumber: "" }] }
    where.contact = { AND: [where.contact ?? {}, phone] }
  }
  if (input.contactTagIds?.length) {
    where.contact = {
      AND: [
        where.contact ?? {},
        {
          tags: {
            id: { in: input.contactTagIds },
            deletedAt: { isNull: true },
          },
        },
      ],
    }
  }
  return where
}
