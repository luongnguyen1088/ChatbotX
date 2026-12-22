import { AnalysisStoreProvider } from "../provider/analysis-store-context"
import { DashboardTabs } from "./dashboard-tabs"
import AnalysisFilterForm from "./filter-form"
import InboxStatsList from "./inbox-stats-list"

export function BaseDashboard({
  defaultSearchParams,
  workspaceCreatedAt,
}: {
  defaultSearchParams: { [x: string]: string }
  workspaceCreatedAt?: Date
}) {
  return (
    <AnalysisStoreProvider defaultSearchParams={defaultSearchParams}>
      <AnalysisFilterForm
        defaultPreset="last7"
        showHeader
        workspaceCreatedAt={workspaceCreatedAt}
      />
      <InboxStatsList />

      <DashboardTabs />
    </AnalysisStoreProvider>
  )
}
