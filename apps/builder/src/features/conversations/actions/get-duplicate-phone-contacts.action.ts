"use server"
import {
  findDuplicatePhoneConversations,
  maskPhoneNumber,
} from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { assertCurrentMemberConversationAccess } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"

export const getDuplicatePhoneContactsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(z.object({ conversationId: zodBigintAsString() }))
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope, conversation } = await assertCurrentMemberConversationAccess(
      workspaceId,
      parsedInput.conversationId,
    )
    const result = await findDuplicatePhoneConversations({
      workspaceId,
      contactId: conversation.contactId,
      phoneNumber: conversation.contact?.phoneNumber ?? "",
      scope,
    })
    return {
      ...result,
      normalizedPhone: scope.canViewContactPii
        ? result.normalizedPhone
        : maskPhoneNumber(result.normalizedPhone),
    }
  })
