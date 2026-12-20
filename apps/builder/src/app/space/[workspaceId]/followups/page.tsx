import {
  listTagFollowupDeliveries,
  listTagFollowupRules,
} from "@chatbotx.io/business"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { listInboxes } from "@/features/inboxes/queries"
import { canManageFollowup } from "@/features/tag-followups/access"
import { FollowupRulesPageClient } from "@/features/tag-followups/components/followup-rules-page-client"
import { listTagsRSC } from "@/features/tags/queries"
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params
  const { scope } = await getCurrentMemberInboxScope(workspaceId)
  const [rules, deliveries, tags, inboxes] = await Promise.all([
    listTagFollowupRules(workspaceId),
    listTagFollowupDeliveries(workspaceId, 50),
    listTagsRSC({ workspaceId, page: 1, perPage: 200 }),
    listInboxes({ workspaceId, page: 1, perPage: 100 }),
  ])
  const visibleRules = rules.filter((rule) =>
    canManageFollowup(rule.inboxIds, scope.allowedInboxIds),
  )
  const visibleIds = new Set(visibleRules.map((rule) => rule.id))
  return (
    <FollowupRulesPageClient
      deliveries={deliveries.filter((item) => visibleIds.has(item.ruleId))}
      inboxes={inboxes.data.filter(
        (inbox) =>
          scope.allowedInboxIds === null ||
          scope.allowedInboxIds.includes(inbox.id),
      )}
      restricted={scope.allowedInboxIds !== null}
      rules={visibleRules}
      tags={tags.data}
      workspaceId={workspaceId}
    />
  )
}
