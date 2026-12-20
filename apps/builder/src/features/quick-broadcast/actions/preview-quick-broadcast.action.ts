"use server"
import { previewQuickBroadcastAudience } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"

import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { quickAudienceSchema } from "../schema"
export const previewQuickBroadcastAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(quickAudienceSchema)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    return previewQuickBroadcastAudience({
      ...parsedInput,
      workspaceId,
      allowedInboxIds: scope.allowedInboxIds,
    })
  })
