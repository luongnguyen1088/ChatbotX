import { listQuickBroadcasts } from "@chatbotx.io/business"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { listInboxes } from "@/features/inboxes/queries"
import { QuickBroadcastClient } from "@/features/quick-broadcast/components/quick-broadcast-client"
import { canManageFollowup } from "@/features/tag-followups/access"
import { listTagsRSC } from "@/features/tags/queries"
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params
  const { scope } = await getCurrentMemberInboxScope(workspaceId)
  const [broadcasts, tags, inboxes] = await Promise.all([
    listQuickBroadcasts(workspaceId, 25),
    listTagsRSC({ workspaceId, page: 1, perPage: 200 }),
    listInboxes({ workspaceId, page: 1, perPage: 100 }),
  ])

  return (
    <QuickBroadcastClient
      broadcasts={broadcasts.filter((item) =>
        canManageFollowup(item.inboxIds, scope.allowedInboxIds),
      )}
      inboxes={inboxes.data.filter(
        (inbox) =>
          scope.allowedInboxIds === null ||
          scope.allowedInboxIds.includes(inbox.id),
      )}
      tags={tags.data}
      workspaceId={workspaceId}
    />
  )
}
