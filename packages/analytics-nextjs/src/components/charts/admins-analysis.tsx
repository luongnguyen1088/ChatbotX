"use client"

import type { HumanAgentStats } from "@chatbotx.io/analytics"
import { DataTable } from "@chatbotx.io/ui/components/data-table/data-table"
import { DataTableColumnHeader } from "@chatbotx.io/ui/components/data-table/data-table-column-header"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import { useDataTable } from "@chatbotx.io/ui/hooks/use-data-table"
import type { ColumnDef } from "@chatbotx.io/ui/types/data-table"
import { useLocale, useTranslations } from "next-intl"
import { useMemo } from "react"
import { useAnalysisStore } from "../../provider/analysis-store-context"

type AdminsAnalysisData = HumanAgentStats

export function AdminsAnalysis() {
  const t = useTranslations()
  const locale = useLocale()
  const loading = useAnalysisStore((state) => state.loading)
  const humanAgentStats = useAnalysisStore((state) => state.humanAgentStats)

  const data = useMemo(() => humanAgentStats, [humanAgentStats])

  const columns = useMemo<ColumnDef<AdminsAnalysisData>[]>(
    () => [
      {
        id: "name",
        accessorKey: "userName",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t("fields.name.label")}
          />
        ),
        cell: ({ row }) => (
          <div>
            {row.original.userName ||
              row.original.userEmail ||
              row.original.adminId}
          </div>
        ),
        enableSorting: true,
        enableHiding: false,
      },
      {
        id: "messagesSent",
        accessorKey: "messagesSent",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.messagesSent.toLocaleString(locale)}
          </span>
        ),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t("analytics.messagesSent")}
          />
        ),
        enableSorting: true,
        enableHiding: false,
      },
      {
        id: "uniqueContacts",
        accessorKey: "uniqueContacts",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.uniqueContacts.toLocaleString(locale)}
          </span>
        ),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t("analytics.contacts")}
          />
        ),
        enableSorting: true,
        enableHiding: false,
      },
      // {
      //   id: "responseTime",
      //   accessorKey: "responseTime",
      //   header: ({ column }) => (
      //     <DataTableColumnHeader
      //       column={column}
      //       title="Avg. Response Time (mins)"
      //     />
      //   ),
      //   enableSorting: true,
      //   enableHiding: false,
      // },
      // {
      //   id: "firstResponseTime",
      //   accessorKey: "firstResponseTime",
      //   header: ({ column }) => (
      //     <DataTableColumnHeader
      //       column={column}
      //       title="Avg. First Response Time (mins)"
      //     />
      //   ),
      //   enableSorting: true,
      //   enableHiding: false,
      // },
      {
        id: "assignedConversations",
        accessorKey: "assignedConversations",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.assignedConversations.toLocaleString(locale)}
          </span>
        ),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t("analytics.assignedConversations.title")}
          />
        ),
        enableSorting: true,
        enableHiding: false,
      },
    ],
    [t, locale],
  )

  const { table } = useDataTable({
    data,
    columns,
    pageCount: 1,
    initialState: {
      sorting: [{ id: "messagesSent", desc: true }],
      columnPinning: { right: ["actions"] },
    },
    getRowId: (originalRow) => originalRow.adminId,
    shallow: false,
    clearOnDefault: true,
  })

  return (
    <Card className="w-full min-w-0 lg:col-span-2">
      <CardHeader>
        <CardTitle>{t("analytics.admins")}</CardTitle>
      </CardHeader>
      <CardContent aria-busy={loading} className="overflow-x-auto">
        {loading && data.length === 0 ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : (
          <DataTable table={table} />
        )}
      </CardContent>
    </Card>
  )
}
