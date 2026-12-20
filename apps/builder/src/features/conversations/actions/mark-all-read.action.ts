"use server"

import { assertInboxAllowed, conversationService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceActionClient as workspaceAuthorizedActionClient } from "@/lib/safe-action"

import { getCurrentMemberInboxScope } from "../queries/member-inbox-scope"

export const markAllReadAction = workspaceAuthorizedActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      scope: z.enum(["all", "older_than_7d"]),
      inboxId: z.union([zodBigintAsString(), z.literal("all")]).optional(),
    }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    if (parsedInput.inboxId && parsedInput.inboxId !== "all") {
      assertInboxAllowed(scope, parsedInput.inboxId)
    }
    return conversationService.markAllConversationsRead({
      ...parsedInput,
      workspaceId,
      memberScope: scope,
    })
  })
