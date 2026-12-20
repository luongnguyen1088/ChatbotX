"use server"
import { updateTagFollowupRule } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { assertFollowupAccess, assertFollowupScope } from "../access"
import { followupRuleSchema } from "../schema"
export const updateFollowupRuleAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(followupRuleSchema.extend({ id: zodBigintAsString() }))
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    await assertFollowupAccess(
      workspaceId,
      parsedInput.id,
      scope.allowedInboxIds,
    )
    assertFollowupScope(parsedInput.inboxIds, scope.allowedInboxIds)
    return updateTagFollowupRule({ ...parsedInput, workspaceId })
  })
