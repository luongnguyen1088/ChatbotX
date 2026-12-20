import { and, db, eq, sql } from "@chatbotx.io/database/client"
import {
  invitationModel,
  workspaceMemberModel,
} from "@chatbotx.io/database/schema"
import type { WorkspaceMemberModel } from "@chatbotx.io/database/types"
import { invalidateCacheByTags } from "@chatbotx.io/redis"
import { ChatbotXException, notFoundException } from "../errors"

export type MemberInboxScope = {
  isFullAccess: boolean
  allowedInboxIds: string[] | null
  onlyAssignedToUserId: string | null
  allowedTeamIds: string[]
  canViewContactPii: boolean
}
type ScopeMember = Pick<WorkspaceMemberModel, "role" | "permissions" | "userId">
export function resolveMemberInboxScope(
  member: ScopeMember,
  allowedTeamIds: string[] = [],
): MemberInboxScope {
  if (member.role === "owner" || member.permissions.superAdmin === true) {
    return {
      isFullAccess: true,
      allowedInboxIds: null,
      onlyAssignedToUserId: null,
      allowedTeamIds: [],
      canViewContactPii: true,
    }
  }
  return {
    isFullAccess: false,
    allowedInboxIds: Array.isArray(member.permissions.allowedInboxIds)
      ? member.permissions.allowedInboxIds
      : null,
    onlyAssignedToUserId: member.permissions.onlyAssignedContacts
      ? member.userId
      : null,
    allowedTeamIds,
    canViewContactPii: member.permissions.emailAndPhone !== false,
  }
}
export function assertInboxAllowed(
  scope: MemberInboxScope,
  inboxId: string,
): void {
  if (
    !scope.isFullAccess &&
    scope.allowedInboxIds !== null &&
    !scope.allowedInboxIds.includes(inboxId)
  ) {
    throw new ChatbotXException("Inbox access denied", "forbidden", 403)
  }
}
export function canAccessConversation(
  scope: MemberInboxScope,
  conversation: {
    assignedUserId?: string | null
    assignedInboxTeamId?: string | null
    contactInboxes?: Array<{ inboxId: string }>
  },
): boolean {
  if (scope.isFullAccess) {
    return true
  }
  if (
    scope.allowedInboxIds !== null &&
    !conversation.contactInboxes?.some((inbox) =>
      scope.allowedInboxIds?.includes(inbox.inboxId),
    )
  ) {
    return false
  }
  return (
    !scope.onlyAssignedToUserId ||
    conversation.assignedUserId === scope.onlyAssignedToUserId ||
    (!!conversation.assignedInboxTeamId &&
      scope.allowedTeamIds.includes(conversation.assignedInboxTeamId))
  )
}
export function maskPhoneNumber(raw?: string | null): string | null {
  if (raw == null) {
    return null
  }
  return raw.length >= 7 ? `${raw.slice(0, 3)}***${raw.slice(-3)}` : "***"
}
export function maskEmailAddress(raw?: string | null): string | null {
  if (raw == null) {
    return null
  }
  const at = raw.lastIndexOf("@")
  return at > 0 ? `${raw[0]}***${raw.slice(at)}` : "***"
}
export function redactContactPii<
  T extends { phoneNumber?: string | null; email?: string | null },
>(contact: T, canViewContactPii: boolean): T {
  return canViewContactPii
    ? contact
    : {
        ...contact,
        phoneNumber: maskPhoneNumber(contact.phoneNumber),
        email: maskEmailAddress(contact.email),
      }
}
export async function getUserInboxTeamIds(
  workspaceId: string,
  userId: string,
): Promise<string[]> {
  const rows = await db.query.inboxTeamMemberModel.findMany({
    where: { userId, inboxTeam: { workspaceId } },
    columns: { inboxTeamId: true },
  })
  return rows.map((row) => row.inboxTeamId)
}
export async function validateWorkspaceInboxIds(
  workspaceId: string,
  inboxIds: string[],
): Promise<string[]> {
  const ids = [...new Set(inboxIds)]
  if (!ids.length) {
    return []
  }
  const rows = await db.query.inboxModel.findMany({
    where: { workspaceId, id: { in: ids } },
    columns: { id: true },
  })
  if (rows.length !== ids.length) {
    throw new ChatbotXException("Inbox must belong to workspace")
  }
  return ids
}
export async function updateWorkspaceMemberWithValidation(props: {
  workspaceId: string
  id: string
  data: Partial<typeof workspaceMemberModel.$inferInsert>
}) {
  const { workspaceId, id, data } = props
  const permissions = data.permissions
  if (permissions?.allowedInboxIds != null) {
    await validateWorkspaceInboxIds(workspaceId, permissions.allowedInboxIds)
  }
  const [updated] = await db
    .update(workspaceMemberModel)
    .set(data)
    .where(
      and(
        eq(workspaceMemberModel.id, id),
        eq(workspaceMemberModel.workspaceId, workspaceId),
      ),
    )
    .returning()
  if (!updated) {
    throw notFoundException("Workspace member not found")
  }
  await invalidateCacheByTags([
    `workspaces:${workspaceId}:workspace-members`,
    `users:${updated.userId}:workspace-members`,
  ])
  return updated
}
export async function createWorkspaceInvitationWithValidation(
  data: typeof invitationModel.$inferInsert & { workspaceId: string },
) {
  if (data.permissions.allowedInboxIds != null) {
    await validateWorkspaceInboxIds(
      data.workspaceId,
      data.permissions.allowedInboxIds,
    )
  }
  const [created] = await db.insert(invitationModel).values(data).returning()
  return created
}
// Shared SQL predicate for aggregates and bulk mutations. Empty inbox scopes deny every row.
export function memberInboxScopeSql(scope?: {
  allowedInboxIds?: string[] | null
  onlyAssignedToUserId?: string | null
  allowedTeamIds?: string[]
}) {
  const inboxIds = scope?.allowedInboxIds
  let inboxClause: ReturnType<typeof sql> | undefined
  if (inboxIds != null) {
    inboxClause = inboxIds.length
      ? sql`EXISTS (SELECT 1 FROM "ContactInbox" ci INNER JOIN "Inbox" i ON i.id = ci."inboxId" WHERE ci."contactId" = "Conversation"."contactId" AND i."workspaceId" = "Conversation"."workspaceId" AND ci."inboxId" IN (${sql.join(
          inboxIds.map((id) => sql`${id}`),
          sql`, `,
        )}))`
      : sql`false`
  }
  return and(
    inboxClause,
    scope?.onlyAssignedToUserId
      ? sql`("Conversation"."assignedUserId" = ${scope.onlyAssignedToUserId} OR ${
          scope.allowedTeamIds?.length
            ? sql`"Conversation"."assignedInboxTeamId" IN (${sql.join(
                scope.allowedTeamIds.map((id) => sql`${id}`),
                sql`, `,
              )})`
            : sql`false`
        })`
      : undefined,
  )
}
