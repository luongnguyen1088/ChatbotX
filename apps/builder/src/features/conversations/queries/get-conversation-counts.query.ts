"use server"
import { conversationService } from "@chatbotx.io/business"
import { getCurrentMemberInboxScope } from "./member-inbox-scope"
export async function getConversationCounts(workspaceId: string) {
  const { user, scope } = await getCurrentMemberInboxScope(workspaceId)
  return conversationService.getInboxCounts({
    workspaceId,
    userId: user.id,
    scope,
  })
}
