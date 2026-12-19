"use server"

import { conversationService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceActionClient as workspaceAuthorizedActionClient } from "@/lib/safe-action"

export const markAllReadAction = workspaceAuthorizedActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      scope: z.enum(["all", "older_than_7d"]),
      inboxId: z.union([zodBigintAsString(), z.literal("all")]).optional(),
    }),
  )
  .action(
    async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) =>
      await conversationService.markAllConversationsRead({
        ...parsedInput,
        workspaceId,
      }),
  )
