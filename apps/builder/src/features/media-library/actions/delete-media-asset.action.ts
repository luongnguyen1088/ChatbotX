"use server"
import { deleteMediaAsset } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"

export const deleteMediaAssetAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(z.object({ assetId: zodBigintAsString() }))
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { user, scope } = await getCurrentMemberInboxScope(workspaceId)
    return deleteMediaAsset({
      ...parsedInput,
      workspaceId,
      requesterUserId: user.id,
      isFullAccess: scope.isFullAccess,
    })
  })
