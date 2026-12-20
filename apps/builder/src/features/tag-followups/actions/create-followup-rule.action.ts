"use server"
import { createTagFollowupRule } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { assertFollowupScope } from "../access"
import { followupRuleSchema } from "../schema"
export const createFollowupRuleAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(followupRuleSchema)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    assertFollowupScope(parsedInput.inboxIds, scope.allowedInboxIds)
    return createTagFollowupRule({ ...parsedInput, workspaceId })
  })
