"use server"
import { conversationService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { assertCurrentMemberConversationAccess } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"

export const pinConversationAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({ conversationId: zodBigintAsString(), pinned: z.boolean() }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertCurrentMemberConversationAccess(
      workspaceId,
      parsedInput.conversationId,
    )
    return conversationService.toggleConversationPin({
      ...parsedInput,
      workspaceId,
    })
  })
