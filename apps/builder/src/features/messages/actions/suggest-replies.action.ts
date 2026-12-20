"use server"
import { suggestReplies } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { assertCurrentMemberConversationAccess } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"

export const suggestRepliesAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      conversationId: zodBigintAsString(),
      agentName: z.string().max(100).optional(),
      pageName: z.string().max(100).optional(),
    }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { user } = await assertCurrentMemberConversationAccess(
      workspaceId,
      parsedInput.conversationId,
    )
    return suggestReplies({ ...parsedInput, workspaceId, userId: user.id })
  })
