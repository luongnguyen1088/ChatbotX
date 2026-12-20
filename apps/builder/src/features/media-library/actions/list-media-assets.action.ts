"use server"
import { listMediaAssets } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"

export const listMediaAssetsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      category: z.string().max(100).optional(),
      search: z.string().max(200).optional(),
    }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await getCurrentMemberInboxScope(workspaceId)
    return listMediaAssets({ ...parsedInput, workspaceId })
  })
