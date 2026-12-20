"use server"
import { createMediaAsset } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { createMediaAssetRequest } from "../schema/mutation"

export const createMediaAssetAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(createMediaAssetRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { user } = await getCurrentMemberInboxScope(workspaceId)
    return createMediaAsset({
      ...parsedInput,
      workspaceId,
      createdByUserId: user.id,
    })
  })
