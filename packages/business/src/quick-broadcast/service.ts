import {
  and,
  type DatabaseClient,
  db,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNull,
  sql,
} from "@chatbotx.io/database/client"
import {
  contactInboxModel,
  contactModel,
  conversationModel,
  inboxModel,
  quickBroadcastModel,
  quickBroadcastRecipientModel,
} from "@chatbotx.io/database/schema"
import {
  renderVietnameseTemplate,
  validateSafeImageUrl,
} from "../tag-followup/service"
import { validateWorkspaceInboxIds } from "../workspace/permissions"

export const MAX_QUICK_BROADCAST_RECIPIENTS = 2000
export const MAX_QUICK_BROADCAST_IMAGES = 4
// Also exported by tag-followup; the package barrel exports that shared name explicitly.
export const SAFE_24H_WINDOW_MINUTES = 1410
export function resolveEffectiveInboxIds(
  requestedInboxIds: string[],
  allowedInboxIds: string[] | null,
): { effectiveInboxIds: string[] | null; isEmpty: boolean } {
  if (allowedInboxIds === null) {
    return {
      effectiveInboxIds: requestedInboxIds.length
        ? [...new Set(requestedInboxIds)]
        : null,
      isEmpty: false,
    }
  }
  const effectiveInboxIds = [
    ...new Set(
      requestedInboxIds.length
        ? requestedInboxIds.filter((id) => allowedInboxIds.includes(id))
        : allowedInboxIds,
    ),
  ]
  return { effectiveInboxIds, isEmpty: effectiveInboxIds.length === 0 }
}
type AudienceInput = {
  workspaceId: string
  inboxIds: string[]
  includeTagIds: string[]
  excludeTagIds: string[]
  allowedInboxIds: string[] | null
}
function audienceQuery(input: AudienceInput, client: DatabaseClient = db) {
  const { effectiveInboxIds, isEmpty } = resolveEffectiveInboxIds(
    input.inboxIds,
    input.allowedInboxIds,
  )
  const tagList = (ids: string[]) =>
    sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )
  return client
    .selectDistinctOn([conversationModel.id], {
      conversation: conversationModel,
      contactInbox: contactInboxModel,
      contact: contactModel,
      inboxName: inboxModel.name,
    })
    .from(conversationModel)
    .innerJoin(contactModel, eq(contactModel.id, conversationModel.contactId))
    .innerJoin(
      contactInboxModel,
      eq(contactInboxModel.contactId, contactModel.id),
    )
    .innerJoin(inboxModel, eq(inboxModel.id, contactInboxModel.inboxId))
    .where(
      and(
        eq(conversationModel.workspaceId, input.workspaceId),
        eq(contactModel.workspaceId, input.workspaceId),
        eq(inboxModel.workspaceId, input.workspaceId),
        isNull(conversationModel.sourceId),
        isNull(conversationModel.archivedAt),
        isNull(contactModel.blockedAt),
        gte(
          contactInboxModel.lastIncomingMessageAt,
          new Date(Date.now() - SAFE_24H_WINDOW_MINUTES * 60_000),
        ),
        isEmpty ? sql`false` : undefined,
        effectiveInboxIds?.length
          ? inArray(contactInboxModel.inboxId, effectiveInboxIds)
          : undefined,
        input.includeTagIds.length
          ? sql`EXISTS (SELECT 1 FROM "ContactToTag" t WHERE t."contactId" = ${contactModel.id} AND t."tagId" IN (${tagList(input.includeTagIds)}))`
          : undefined,
        input.excludeTagIds.length
          ? sql`NOT EXISTS (SELECT 1 FROM "ContactToTag" t WHERE t."contactId" = ${contactModel.id} AND t."tagId" IN (${tagList(input.excludeTagIds)}))`
          : undefined,
      ),
    )
    .orderBy(
      conversationModel.id,
      desc(contactInboxModel.lastIncomingMessageAt),
      contactInboxModel.id,
    )
}
export async function previewQuickBroadcastAudience(input: AudienceInput) {
  const empty = {
    totalCount: 0,
    inboxBreakdown: [] as Array<{
      inboxId: string
      inboxName: string
      channel: string
      count: number
    }>,
    sampleContacts: [] as Array<{
      contactId: string
      name: string
      inboxName: string
    }>,
  }
  if (resolveEffectiveInboxIds(input.inboxIds, input.allowedInboxIds).isEmpty) {
    return empty
  }
  const rows = await audienceQuery(input)
  const breakdown = new Map<
    string,
    { inboxId: string; inboxName: string; channel: string; count: number }
  >()
  for (const row of rows) {
    const inboxId = row.contactInbox.inboxId
    const item = breakdown.get(inboxId) ?? {
      inboxId,
      inboxName: row.inboxName,
      channel: row.contactInbox.channel,
      count: 0,
    }
    item.count++
    breakdown.set(inboxId, item)
  }
  return {
    totalCount: rows.length,
    inboxBreakdown: [...breakdown.values()],
    sampleContacts: rows.slice(0, 10).map((row) => ({
      contactId: row.contact.id,
      name: renderVietnameseTemplate("{{name}}", row.contact),
      inboxName: row.inboxName,
    })),
  }
}
export async function createQuickBroadcast(
  input: AudienceInput & {
    createdByUserId: string
    name: string
    messageText: string
    imageUrls: string[]
  },
) {
  const name = input.name.trim()
  const messageText = input.messageText.trim()
  if (!name || name.length > 120) {
    throw new Error("Name must contain 1..120 characters")
  }
  if (!messageText || messageText.length > 2000) {
    throw new Error("Message text must contain 1..2000 characters")
  }
  if (input.imageUrls.length > MAX_QUICK_BROADCAST_IMAGES) {
    throw new Error("At most 4 images are allowed")
  }
  const imageUrls = input.imageUrls.map((url) => {
    const validated = validateSafeImageUrl(url)
    if (!validated) {
      throw new Error("Image URL must not be empty")
    }
    return validated
  })
  const inboxIds = await validateWorkspaceInboxIds(
    input.workspaceId,
    input.inboxIds,
  )
  if (
    input.allowedInboxIds !== null &&
    inboxIds.some((id) => !input.allowedInboxIds?.includes(id))
  ) {
    throw new Error("Inbox access denied")
  }
  const scope = resolveEffectiveInboxIds(inboxIds, input.allowedInboxIds)
  return db.transaction(async (tx) => {
    const [broadcast] = await tx
      .insert(quickBroadcastModel)
      .values({
        workspaceId: input.workspaceId,
        createdByUserId: input.createdByUserId,
        name,
        messageText,
        imageUrls,
        inboxIds: scope.effectiveInboxIds ?? [],
        includeTagIds: input.includeTagIds,
        excludeTagIds: input.excludeTagIds,
        status: "queued",
      })
      .returning()
    if (!broadcast) {
      throw new Error("Failed to create quick broadcast")
    }
    const audience = await audienceQuery({ ...input, inboxIds }, tx).limit(
      MAX_QUICK_BROADCAST_RECIPIENTS,
    )
    if (!audience.length) {
      throw new Error("No eligible contacts within 24h window")
    }
    const recipients = await tx
      .insert(quickBroadcastRecipientModel)
      .values(
        audience.map((item) => ({
          workspaceId: input.workspaceId,
          quickBroadcastId: broadcast.id,
          conversationId: item.conversation.id,
          contactId: item.contact.id,
          contactInboxId: item.contactInbox.id,
          status: "pending" as const,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: quickBroadcastRecipientModel.id })
    if (!recipients.length) {
      throw new Error("No eligible contacts within 24h window")
    }
    const [updated] = await tx
      .update(quickBroadcastModel)
      .set({ totalRecipients: recipients.length })
      .where(eq(quickBroadcastModel.id, broadcast.id))
      .returning()
    return updated
  })
}
export function claimQuickBroadcastBatch(
  quickBroadcastId: string,
  batchSize = 50,
) {
  return db.transaction(async (tx) => {
    await tx
      .update(quickBroadcastModel)
      .set({ status: "sending" })
      .where(
        and(
          eq(quickBroadcastModel.id, quickBroadcastId),
          eq(quickBroadcastModel.status, "queued"),
        ),
      )
    const broadcast = await tx.query.quickBroadcastModel.findFirst({
      where: { id: quickBroadcastId },
    })
    if (!broadcast) {
      throw new Error("Quick broadcast not found")
    }
    const itemsQuery = () =>
      tx
        .select({
          recipient: quickBroadcastRecipientModel,
          conversation: conversationModel,
          contactInbox: contactInboxModel,
          contact: contactModel,
        })
        .from(quickBroadcastRecipientModel)
        .innerJoin(
          conversationModel,
          eq(conversationModel.id, quickBroadcastRecipientModel.conversationId),
        )
        .innerJoin(
          contactInboxModel,
          eq(contactInboxModel.id, quickBroadcastRecipientModel.contactInboxId),
        )
        .innerJoin(
          contactModel,
          eq(contactModel.id, quickBroadcastRecipientModel.contactId),
        )
    type Item = Awaited<ReturnType<typeof itemsQuery>>[number]
    if (broadcast.status !== "sending") {
      return { broadcast, items: [] as Item[] }
    }
    // UPDATE and the locking subquery use the same transaction connection.
    const claimed = await tx.execute<{ id: string }>(
      sql`UPDATE "QuickBroadcastRecipient" SET status = 'processing', "updatedAt" = now() WHERE id IN (SELECT id FROM "QuickBroadcastRecipient" WHERE "quickBroadcastId" = ${quickBroadcastId} AND status = 'pending' ORDER BY "createdAt" ASC, id ASC LIMIT ${Math.max(1, Math.min(batchSize, MAX_QUICK_BROADCAST_RECIPIENTS))} FOR UPDATE SKIP LOCKED) RETURNING id::text AS id`,
    )
    if (!claimed.rows.length) {
      return { broadcast, items: [] as Item[] }
    }
    const items = await itemsQuery().where(
      and(
        eq(quickBroadcastRecipientModel.workspaceId, broadcast.workspaceId),
        inArray(
          quickBroadcastRecipientModel.id,
          claimed.rows.map((row) => row.id),
        ),
      ),
    )
    return { broadcast, items }
  })
}
export function markQuickBroadcastRecipientResult(input: {
  recipientId: string
  quickBroadcastId: string
  status: "sent" | "failed"
  errorMessage?: string | null
}) {
  return db.transaction(async (tx) => {
    const [recipient] = await tx
      .update(quickBroadcastRecipientModel)
      .set({
        status: input.status,
        errorMessage: input.errorMessage ?? null,
        sentAt: input.status === "sent" ? new Date() : null,
      })
      .where(
        and(
          eq(quickBroadcastRecipientModel.id, input.recipientId),
          eq(
            quickBroadcastRecipientModel.quickBroadcastId,
            input.quickBroadcastId,
          ),
          eq(quickBroadcastRecipientModel.status, "processing"),
        ),
      )
      .returning()
    if (!recipient) {
      return
    }
    const counters =
      input.status === "sent"
        ? { sentCount: sql`${quickBroadcastModel.sentCount} + 1` }
        : { failedCount: sql`${quickBroadcastModel.failedCount} + 1` }
    await tx
      .update(quickBroadcastModel)
      .set(counters)
      .where(eq(quickBroadcastModel.id, input.quickBroadcastId))
  })
}
export async function finalizeQuickBroadcastIfDone(quickBroadcastId: string) {
  const [remaining] = await db
    .select({ count: sql<number>`count(*)::integer` })
    .from(quickBroadcastRecipientModel)
    .where(
      and(
        eq(quickBroadcastRecipientModel.quickBroadcastId, quickBroadcastId),
        inArray(quickBroadcastRecipientModel.status, ["pending", "processing"]),
      ),
    )
  const hasMorePending = (remaining?.count ?? 0) > 0
  if (!hasMorePending) {
    await db
      .update(quickBroadcastModel)
      .set({ status: "completed", completedAt: new Date() })
      .where(
        and(
          eq(quickBroadcastModel.id, quickBroadcastId),
          inArray(quickBroadcastModel.status, ["queued", "sending"]),
        ),
      )
  }
  return { hasMorePending }
}
export function listQuickBroadcasts(workspaceId: string, limit = 25) {
  return db
    .select(getTableColumns(quickBroadcastModel))
    .from(quickBroadcastModel)
    .where(eq(quickBroadcastModel.workspaceId, workspaceId))
    .orderBy(desc(quickBroadcastModel.createdAt))
    .limit(Math.max(1, Math.min(limit, 500)))
}
