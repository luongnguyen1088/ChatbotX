"use client"

import { useAnalysisStore } from "@chatbotx.io/analytics-nextjs/provider/analysis-store-context"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Card, CardContent } from "@chatbotx.io/ui/components/ui/card"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import {
  ActivityIcon,
  ShieldBanIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"

export default function InboxStatsList() {
  const t = useTranslations()
  const locale = useLocale()
  const {
    loading,
    inboxTotalContacts,
    inboxNewContacts,
    inboxActiveContacts,
    inboxBlockedContacts,
    errors,
    loadAnalysisData,
  } = useAnalysisStore((s) => s)
  const cards = [
    {
      label: t("analytics.contacts"),
      value: inboxTotalContacts,
      Icon: UsersIcon,
    },
    {
      label: t("analytics.newContacts"),
      value: inboxNewContacts,
      Icon: UserPlusIcon,
    },
    {
      label: t("analytics.activeContacts"),
      value: inboxActiveContacts,
      Icon: ActivityIcon,
    },
    {
      label: t("analytics.blockedContacts"),
      value: inboxBlockedContacts,
      Icon: ShieldBanIcon,
    },
  ]
  return (
    <div className="space-y-3">
      {errors.size > 0 && (
        <div
          className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive text-sm"
          role="alert"
        >
          <span>{t("analytics.partialLoadError")}</span>
          <Button
            disabled={loading}
            onClick={() => loadAnalysisData()}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("analytics.retry")}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, Icon }) => (
          <Card aria-busy={loading} className="py-4" key={label}>
            <CardContent className="space-y-3 px-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium text-muted-foreground text-xs">
                  {label}
                </h3>
                <span className="rounded-md bg-muted/60 p-2 text-muted-foreground">
                  <Icon className="size-4" />
                </span>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <p className="font-semibold text-2xl tabular-nums tracking-tight">
                  {value.toLocaleString(locale)}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
