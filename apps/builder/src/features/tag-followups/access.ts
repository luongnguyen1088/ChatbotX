import { listTagFollowupRules } from "@chatbotx.io/business"
export function canManageFollowup(
  inboxIds: string[] | null | undefined,
  allowedInboxIds: string[] | null,
) {
  return (
    allowedInboxIds === null ||
    Boolean(
      inboxIds?.length && inboxIds.every((id) => allowedInboxIds.includes(id)),
    )
  )
}
export function assertFollowupScope(
  inboxIds: string[] | null | undefined,
  allowedInboxIds: string[] | null,
) {
  if (!canManageFollowup(inboxIds, allowedInboxIds)) {
    throw new Error("Inbox access denied")
  }
}
export async function assertFollowupAccess(
  workspaceId: string,
  id: string,
  allowedInboxIds: string[] | null,
) {
  const rule = (await listTagFollowupRules(workspaceId)).find(
    (item) => item.id === id,
  )
  if (!rule) {
    throw new Error("Follow-up rule not found")
  }
  assertFollowupScope(rule.inboxIds, allowedInboxIds)
}
