import {
  and,
  db,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from "@chatbotx.io/database/client"
import {
  contactInboxModel,
  contactModel,
  conversationModel,
  inboxModel,
  tagFollowupDeliveryModel,
  tagFollowupRuleModel,
  tagModel,
} from "@chatbotx.io/database/schema"
import { validateWorkspaceInboxIds } from "../workspace/permissions"

export const SAFE_24H_WINDOW_MINUTES = 1410
export const MIN_FOLLOWUP_DELAY_MINUTES = 30
export const MAX_FOLLOWUP_DELAY_MINUTES = 1380
const CONTACT_NAME_PATTERN = /\{\{(?:contact\.name|name)\}\}/g

type TemplateContact = {
  fullName?: string | null
  firstName?: string | null
  lastName?: string | null
}
export function renderVietnameseTemplate(
  template: string,
  contact: TemplateContact,
): string {
  const name =
    contact.fullName?.trim() ||
    [contact.firstName?.trim(), contact.lastName?.trim()]
      .filter(Boolean)
      .join(" ") ||
    "anh/chị"
  return template.replace(CONTACT_NAME_PATTERN, () => name)
}
export function validateSafeImageUrl(url?: string | null): string | null {
  if (!url) {
    return null
  }
  for (let i = 0; i < url.length; i++) {
    const code = url.charCodeAt(i)
    if (code < 32 || code === 127) {
      throw new Error("Image URL must not contain control characters")
    }
  }
  const value = url.trim()
  if (!value) {
    return null
  }
  if (value.length > 2048) {
    throw new Error("Image URL must not exceed 2048 characters")
  }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error("Image URL must be a valid HTTP or HTTPS URL")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Image URL must use HTTP or HTTPS")
  }
  return value
}
export function isEligibleForTagFollowup(props: {
  lastIncomingMessageAt: Date | null
  lastActivityAt?: Date | null
  delayMinutes: number
  now: Date
}): boolean {
  const { lastIncomingMessageAt, lastActivityAt, delayMinutes, now } = props
  if (
    !(
      lastIncomingMessageAt instanceof Date &&
      Number.isFinite(lastIncomingMessageAt.getTime())
    )
  ) {
    return false
  }
  const age = now.getTime() - lastIncomingMessageAt.getTime()
  return (
    age <= SAFE_24H_WINDOW_MINUTES * 60_000 &&
    age >= delayMinutes * 60_000 &&
    now.getTime() - (lastActivityAt ?? lastIncomingMessageAt).getTime() >=
      delayMinutes * 60_000
  )
}

type RuleInput = {
  workspaceId: string
  name: string
  tagId: string
  inboxIds?: string[] | null
  delayMinutes: number
  messageText: string
  imageUrl?: string | null
  stopOnOrder?: boolean
  enabled?: boolean
}
async function validateRule(input: RuleInput) {
  const name = input.name.trim()
  const messageText = input.messageText.trim()
  if (!name || name.length > 120) {
    throw new Error("Name must contain 1..120 characters")
  }
  if (
    !Number.isInteger(input.delayMinutes) ||
    input.delayMinutes < MIN_FOLLOWUP_DELAY_MINUTES ||
    input.delayMinutes > MAX_FOLLOWUP_DELAY_MINUTES
  ) {
    throw new Error("Delay must be an integer between 30 and 1380 minutes")
  }
  if (!messageText || messageText.length > 2000) {
    throw new Error("Message text must contain 1..2000 characters")
  }
  const imageUrl = validateSafeImageUrl(input.imageUrl)
  const tag = await db.query.tagModel.findFirst({
    where: { id: input.tagId, workspaceId: input.workspaceId },
    columns: { id: true },
  })
  if (!tag) {
    throw new Error("Tag must belong to workspace")
  }
  const inboxIds = await validateWorkspaceInboxIds(
    input.workspaceId,
    input.inboxIds ?? [],
  )
  return { ...input, name, messageText, imageUrl, inboxIds }
}
export function listTagFollowupRules(workspaceId: string) {
  return db
    .select({
      ...getTableColumns(tagFollowupRuleModel),
      tagName: tagModel.name,
      tagColor: tagModel.color,
    })
    .from(tagFollowupRuleModel)
    .innerJoin(tagModel, eq(tagModel.id, tagFollowupRuleModel.tagId))
    .where(eq(tagFollowupRuleModel.workspaceId, workspaceId))
    .orderBy(desc(tagFollowupRuleModel.createdAt))
}
export function listTagFollowupDeliveries(workspaceId: string, limit = 50) {
  return db
    .select({
      ...getTableColumns(tagFollowupDeliveryModel),
      ruleName: tagFollowupRuleModel.name,
      fullName: contactModel.fullName,
      firstName: contactModel.firstName,
      lastName: contactModel.lastName,
    })
    .from(tagFollowupDeliveryModel)
    .innerJoin(
      tagFollowupRuleModel,
      eq(tagFollowupRuleModel.id, tagFollowupDeliveryModel.ruleId),
    )
    .innerJoin(
      contactModel,
      eq(contactModel.id, tagFollowupDeliveryModel.contactId),
    )
    .where(eq(tagFollowupDeliveryModel.workspaceId, workspaceId))
    .orderBy(desc(tagFollowupDeliveryModel.createdAt))
    .limit(Math.max(1, Math.min(limit, 500)))
}
export async function createTagFollowupRule(input: RuleInput) {
  const values = await validateRule(input)
  const [rule] = await db
    .insert(tagFollowupRuleModel)
    .values(values)
    .returning()
  return rule
}
export async function updateTagFollowupRule(input: RuleInput & { id: string }) {
  const { id, ...ruleInput } = input
  const values = await validateRule(ruleInput)
  const [rule] = await db
    .update(tagFollowupRuleModel)
    .set(values)
    .where(
      and(
        eq(tagFollowupRuleModel.workspaceId, input.workspaceId),
        eq(tagFollowupRuleModel.id, id),
      ),
    )
    .returning()
  if (!rule) {
    throw new Error("Follow-up rule not found")
  }
  return rule
}
export async function toggleTagFollowupRule(input: {
  workspaceId: string
  id: string
  enabled: boolean
}) {
  const [rule] = await db
    .update(tagFollowupRuleModel)
    .set({ enabled: input.enabled })
    .where(
      and(
        eq(tagFollowupRuleModel.workspaceId, input.workspaceId),
        eq(tagFollowupRuleModel.id, input.id),
      ),
    )
    .returning()
  if (!rule) {
    throw new Error("Follow-up rule not found")
  }
  return rule
}
export function deleteTagFollowupRule(input: {
  workspaceId: string
  id: string
}) {
  return db
    .delete(tagFollowupRuleModel)
    .where(
      and(
        eq(tagFollowupRuleModel.workspaceId, input.workspaceId),
        eq(tagFollowupRuleModel.id, input.id),
      ),
    )
    .returning()
}

export function claimDueTagFollowups(now = new Date(), batchLimit = 50) {
  return db.transaction(async (tx) => {
    const lock = await tx.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(hashtext('chatbotx_scan_tag_followups')) AS locked`,
    )
    type Claim = {
      delivery: typeof tagFollowupDeliveryModel.$inferSelect
      rule: typeof tagFollowupRuleModel.$inferSelect
      conversation: typeof conversationModel.$inferSelect
      contactInbox: typeof contactInboxModel.$inferSelect
      contact: typeof contactModel.$inferSelect
    }
    const claimed: Claim[] = []
    if (!lock.rows[0]?.locked) {
      return claimed
    }
    const rules = await tx
      .select()
      .from(tagFollowupRuleModel)
      .where(eq(tagFollowupRuleModel.enabled, true))
      .orderBy(tagFollowupRuleModel.createdAt)
    for (const rule of rules) {
      const remaining = batchLimit - claimed.length
      if (remaining <= 0) {
        break
      }
      const cutoff = new Date(now.getTime() - rule.delayMinutes * 60_000)
      const candidates = await tx
        .selectDistinctOn([conversationModel.id], {
          conversation: conversationModel,
          contactInbox: contactInboxModel,
          contact: contactModel,
        })
        .from(conversationModel)
        .innerJoin(
          contactModel,
          eq(contactModel.id, conversationModel.contactId),
        )
        .innerJoin(
          contactInboxModel,
          eq(contactInboxModel.contactId, contactModel.id),
        )
        .innerJoin(inboxModel, eq(inboxModel.id, contactInboxModel.inboxId))
        .where(
          and(
            eq(conversationModel.workspaceId, rule.workspaceId),
            eq(contactModel.workspaceId, rule.workspaceId),
            eq(inboxModel.workspaceId, rule.workspaceId),
            isNull(conversationModel.sourceId),
            isNull(conversationModel.archivedAt),
            isNull(contactModel.blockedAt),
            inArray(contactInboxModel.channel, [
              "messenger",
              "instagram",
              "zalo",
              "webchat",
              "whatsapp",
            ]),
            rule.inboxIds?.length
              ? inArray(contactInboxModel.inboxId, rule.inboxIds)
              : undefined,
            gte(
              contactInboxModel.lastIncomingMessageAt,
              new Date(now.getTime() - SAFE_24H_WINDOW_MINUTES * 60_000),
            ),
            lte(contactInboxModel.lastIncomingMessageAt, cutoff),
            sql`COALESCE(${conversationModel.lastActivityAt}, ${contactInboxModel.lastIncomingMessageAt}) <= ${cutoff}`,
            sql`EXISTS (SELECT 1 FROM "ContactToTag" t WHERE t."contactId" = ${contactModel.id} AND t."tagId" = ${rule.tagId})`,
            rule.stopOnOrder
              ? sql`NOT EXISTS (SELECT 1 FROM "InboxOrder" o WHERE o."workspaceId" = ${rule.workspaceId} AND o."contactId" = ${contactModel.id} AND o."createdAt" >= ${contactInboxModel.lastIncomingMessageAt})`
              : undefined,
            sql`NOT EXISTS (SELECT 1 FROM "TagFollowupDelivery" d WHERE d."ruleId" = ${rule.id} AND d."conversationId" = ${conversationModel.id} AND d."anchorIncomingAt" = ${contactInboxModel.lastIncomingMessageAt})`,
          ),
        )
        .orderBy(
          conversationModel.id,
          desc(contactInboxModel.lastIncomingMessageAt),
          contactInboxModel.id,
        )
        .limit(remaining)
      for (const candidate of candidates) {
        const anchorIncomingAt = candidate.contactInbox.lastIncomingMessageAt
        if (!anchorIncomingAt) {
          continue
        }
        const [delivery] = await tx
          .insert(tagFollowupDeliveryModel)
          .values({
            workspaceId: rule.workspaceId,
            ruleId: rule.id,
            conversationId: candidate.conversation.id,
            contactId: candidate.contact.id,
            contactInboxId: candidate.contactInbox.id,
            anchorIncomingAt,
            status: "queued",
          })
          .onConflictDoNothing()
          .returning()
        if (delivery) {
          claimed.push({ delivery, rule, ...candidate })
        }
      }
    }
    return claimed
  })
}
export function markTagFollowupDeliveryResult(input: {
  deliveryId: string
  ruleId: string
  workspaceId: string
  status: "sent" | "skipped" | "failed"
  errorMessage?: string | null
}) {
  return db.transaction(async (tx) => {
    const [delivery] = await tx
      .update(tagFollowupDeliveryModel)
      .set({
        status: input.status,
        errorMessage: input.errorMessage ?? null,
        sentAt: input.status === "sent" ? new Date() : null,
      })
      .where(
        and(
          eq(tagFollowupDeliveryModel.id, input.deliveryId),
          eq(tagFollowupDeliveryModel.ruleId, input.ruleId),
          eq(tagFollowupDeliveryModel.workspaceId, input.workspaceId),
          eq(tagFollowupDeliveryModel.status, "queued"),
        ),
      )
      .returning()
    if (delivery && input.status === "sent") {
      await tx
        .update(tagFollowupRuleModel)
        .set({
          sentCount: sql`${tagFollowupRuleModel.sentCount} + 1`,
          lastRunAt: new Date(),
        })
        .where(
          and(
            eq(tagFollowupRuleModel.id, input.ruleId),
            eq(tagFollowupRuleModel.workspaceId, input.workspaceId),
          ),
        )
    }
  })
}
