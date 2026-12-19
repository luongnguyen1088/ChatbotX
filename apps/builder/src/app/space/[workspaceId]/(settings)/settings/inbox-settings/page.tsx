import { listWorkspaceMembers } from "@/features/workspace-members/queries"
import { getInboxSettingsAction } from "@/features/workspaces/actions/inbox-settings.action"
import { InboxSettingsForm } from "@/features/workspaces/components/inbox-settings-form"

export default async function InboxSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params
  const [settings, members] = await Promise.all([
    getInboxSettingsAction.bind(null, workspaceId)(),
    listWorkspaceMembers({
      workspaceId,
      perPage: 500,
      keyword: null,
      sort: undefined,
    }),
  ])
  if (!settings?.data) {
    throw new Error("Unable to load inbox settings")
  }
  return (
    <InboxSettingsForm
      initialSettings={settings.data}
      members={members.data.map((member) => ({
        id: member.user.id,
        name: member.user.name ?? member.user.id,
        image: member.user.image,
      }))}
      workspaceId={workspaceId}
    />
  )
}
