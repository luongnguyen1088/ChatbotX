"use server"
import { deleteTagFollowupRule } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { assertFollowupAccess } from "../access"
export const deleteFollowupRuleAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(z.object({ id: zodBigintAsString() }))
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    await assertFollowupAccess(
      workspaceId,
      parsedInput.id,
      scope.allowedInboxIds,
    )
    return deleteTagFollowupRule({ ...parsedInput, workspaceId })
  })
