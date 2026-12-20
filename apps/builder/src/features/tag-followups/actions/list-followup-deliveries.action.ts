"use server"
import {
  listTagFollowupDeliveries,
  listTagFollowupRules,
} from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { canManageFollowup } from "../access"
export const listFollowupDeliveriesAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .action(async ({ bindArgsParsedInputs: [workspaceId] }) => {
    const { scope } = await getCurrentMemberInboxScope(workspaceId)
    const [rules, deliveries] = await Promise.all([
      listTagFollowupRules(workspaceId),
      listTagFollowupDeliveries(workspaceId, 50),
    ])
    const visible = new Set(
      rules
        .filter((rule) =>
          canManageFollowup(rule.inboxIds, scope.allowedInboxIds),
        )
        .map((rule) => rule.id),
    )
    return deliveries.filter((delivery) => visible.has(delivery.ruleId))
  })
