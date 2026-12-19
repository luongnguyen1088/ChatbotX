"use server"

import { markAgentInboxOnline } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"

export const heartbeatInboxPresenceAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .action(async ({ bindArgsParsedInputs: [workspaceId], ctx }) => {
    await markAgentInboxOnline(workspaceId, ctx.user.id)
    return { success: true }
  })
