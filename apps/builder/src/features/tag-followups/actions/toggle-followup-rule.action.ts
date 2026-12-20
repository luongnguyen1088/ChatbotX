"use server"
import { toggleTagFollowupRule } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { assertFollowupAccess } from "../access"
export const toggleFollowupRuleAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(z.object({ id: zodBigintAsString(), enabled: z.boolean() }))
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    await assertFollowupAccess(
      workspaceId,
      parsedInput.id,
      scope.allowedInboxIds,
    )
    return toggleTagFollowupRule({ ...parsedInput, workspaceId })
  })
