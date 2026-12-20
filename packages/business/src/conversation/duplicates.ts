import { db, sql } from "@chatbotx.io/database/client"
import {
  canAccessConversation,
  type MemberInboxScope,
} from "../workspace/permissions"

const PHONE_DIGITS_REGEX = /^\d{9,11}$/

export function normalizeVietnamesePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "")
  if (digits.startsWith("84")) {
    digits = `0${digits.slice(2)}`
  }
  return PHONE_DIGITS_REGEX.test(digits) ? digits : null
}
export async function findDuplicatePhoneConversations({
  workspaceId,
  contactId,
  phoneNumber,
  scope,
}: {
  workspaceId: string
  contactId: string
  phoneNumber: string
  scope: MemberInboxScope
}) {
  const normalizedPhone = normalizeVietnamesePhone(phoneNumber)
  const accessibleMatches: Array<{
    conversationId: string
    contactId: string
    contactName: string
    inboxId: string | null
    inboxName: string | null
    channel: string | null
    lastActivityAt: Date | null
    orderCount: number
  }> = []
  if (!normalizedPhone) {
    return {
      normalizedPhone,
      totalMatches: 0,
      accessibleMatches,
      restrictedMatchCount: 0,
    }
  }
  const contacts = await db.query.contactModel.findMany({
    where: {
      workspaceId,
      id: { ne: contactId },
      phoneNumber: { isNotNull: true },
      RAW: (table) =>
        sql`CASE WHEN regexp_replace(${table.phoneNumber}, '[^0-9]', '', 'g') LIKE '84%' THEN '0' || substring(regexp_replace(${table.phoneNumber}, '[^0-9]', '', 'g') from 3) ELSE regexp_replace(${table.phoneNumber}, '[^0-9]', '', 'g') END = ${normalizedPhone}`,
    },
  })
  let restrictedMatchCount = 0
  for (const contact of contacts) {
    const conversation = await db.query.conversationModel.findFirst({
      where: { workspaceId, contactId: contact.id },
      orderBy: { lastActivityAt: "desc", id: "desc" },
      with: { contactInboxes: { with: { inbox: true } } },
    })
    if (!conversation) {
      continue
    }
    if (!canAccessConversation(scope, conversation)) {
      restrictedMatchCount++
      continue
    }
    const inbox = conversation.contactInboxes.find(
      (row) =>
        scope.isFullAccess ||
        scope.allowedInboxIds === null ||
        scope.allowedInboxIds.includes(row.inboxId),
    )
    const orders = await db.query.inboxOrderModel.findMany({
      where: { workspaceId, contactId: contact.id },
      columns: { id: true },
    })
    accessibleMatches.push({
      conversationId: conversation.id,
      contactId: contact.id,
      contactName: [contact.firstName, contact.lastName]
        .filter(Boolean)
        .join(" "),
      inboxId: inbox?.inboxId ?? null,
      inboxName: inbox?.inbox?.name ?? null,
      channel: inbox?.channel ?? null,
      lastActivityAt: conversation.lastActivityAt,
      orderCount: orders.length,
    })
  }
  return {
    normalizedPhone,
    totalMatches: accessibleMatches.length + restrictedMatchCount,
    accessibleMatches,
    restrictedMatchCount,
  }
}
