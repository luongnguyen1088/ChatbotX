import { SmartSalesSettings } from "@/features/integration-smart-sales/components/settings"
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params
  return <SmartSalesSettings workspaceId={workspaceId} />
}
