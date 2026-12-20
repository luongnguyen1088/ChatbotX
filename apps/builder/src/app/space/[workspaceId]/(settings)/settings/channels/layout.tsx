import { getWorkspaceChannelSetupSummary } from "@chatbotx.io/business"
import { Suspense } from "react"
import {
  type ChannelSlots,
  ChannelsSettingsShell,
} from "@/features/channel-setup-center/channels-settings-shell"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
export default async function SettingsChannelsPage({
  params,
  ...slots
}: ChannelSlots & { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params
  await getCurrentMemberInboxScope(workspaceId)
  const summary = await getWorkspaceChannelSetupSummary(workspaceId)
  return (
    <Suspense>
      <ChannelsSettingsShell {...slots} summary={summary} />
    </Suspense>
  )
}
