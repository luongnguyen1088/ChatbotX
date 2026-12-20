import {
  canAccessConversation,
  conversationService,
  getUserInboxTeamIds,
  resolveMemberInboxScope,
} from "@chatbotx.io/business"
import { notFoundException } from "@chatbotx.io/business/errors"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

export async function getCurrentMemberInboxScope(workspaceId: string) {
  const { user, targetWorkspaceMember } =
    await assertCurrentUserCanAccessChatbot(workspaceId)
  const scope = resolveMemberInboxScope(targetWorkspaceMember)
  if (!scope.isFullAccess && scope.onlyAssignedToUserId) {
    scope.allowedTeamIds = await getUserInboxTeamIds(workspaceId, user.id)
  }
  return { scope, user }
}
export async function assertCurrentMemberConversationAccess(
  workspaceId: string,
  conversationId: string,
) {
  const { scope, user } = await getCurrentMemberInboxScope(workspaceId)
  const conversation = await conversationService.findWithFullRelations({
    where: { id: conversationId, workspaceId },
  })
  if (!(conversation && canAccessConversation(scope, conversation))) {
    throw notFoundException("Conversation not found")
  }
  return { scope, user, conversation }
}
