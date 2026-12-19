"use server"
import { conversationService } from "@chatbotx.io/business"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

export async function getConversationCounts(workspaceId: string) {
  const { user } = await assertCurrentUserCanAccessChatbot(workspaceId)
  return conversationService.getInboxCounts({ workspaceId, userId: user.id })
}
