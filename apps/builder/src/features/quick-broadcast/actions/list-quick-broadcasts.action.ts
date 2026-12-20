"use server"
import { listQuickBroadcasts } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { canManageFollowup } from "@/features/tag-followups/access"
import { workspaceActionClient } from "@/lib/safe-action"
export const listQuickBroadcastsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .action(async ({ bindArgsParsedInputs: [workspaceId] }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    return (await listQuickBroadcasts(workspaceId, 25)).filter((item) =>
      canManageFollowup(item.inboxIds, scope.allowedInboxIds),
    )
  })
