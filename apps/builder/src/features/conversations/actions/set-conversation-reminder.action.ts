"use server"

import { conversationService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceActionClient as workspaceAuthorizedActionClient } from "@/lib/safe-action"

import { assertCurrentMemberConversationAccess } from "../queries/member-inbox-scope"

export const setConversationReminderAction = workspaceAuthorizedActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      conversationId: zodBigintAsString(),
      reminderAt: z.coerce.date().nullable(),
      reminderNote: z.string().max(500).nullish(),
      reminderUserId: zodBigintAsString().nullish(),
    }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertCurrentMemberConversationAccess(
      workspaceId,
      parsedInput.conversationId,
    )
    return conversationService.setConversationReminder({
      ...parsedInput,
      workspaceId,
    })
  })
