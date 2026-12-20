"use client"
import type {
  listTagFollowupDeliveries,
  listTagFollowupRules,
} from "@chatbotx.io/business"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { deleteFollowupRuleAction } from "../actions/delete-followup-rule.action"
import { listFollowupDeliveriesAction } from "../actions/list-followup-deliveries.action"
import { toggleFollowupRuleAction } from "../actions/toggle-followup-rule.action"
import type { FollowupRuleInput } from "../schema"
import { type Choice, FollowupRuleDialog } from "./followup-rule-dialog"
export type FollowupRulesPageClientProps = {
  workspaceId: string
  rules: Awaited<ReturnType<typeof listTagFollowupRules>>
  deliveries: Awaited<ReturnType<typeof listTagFollowupDeliveries>>
  tags: Choice[]
  inboxes: Choice[]
  restricted?: boolean
}
export function FollowupRulesPageClient({
  workspaceId,
  rules,
  deliveries,
  tags,
  inboxes,
  restricted = false,
}: FollowupRulesPageClientProps) {
  const t = useTranslations("tagFollowups")
  const router = useRouter()
  const [editing, setEditing] = useState<
    (FollowupRuleInput & { id?: string }) | null
  >(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [tab, setTab] = useState("rules")
  const [history, setHistory] = useState(deliveries)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const start = (preset?: number) => {
    const key = preset ?? 0
    const matching = tags.find((tag) =>
      tag.name
        .toLocaleLowerCase()
        .includes(t(`templates.${key}.tag`).toLocaleLowerCase()),
    )
    setEditing({
      name: preset === undefined ? "" : t(`templates.${key}.title`),
      tagId: matching?.id ?? "",
      inboxIds: restricted ? inboxes.map((inbox) => inbox.id) : [],
      delayMinutes: [360, 720, 1200][key] ?? 360,
      messageText:
        preset === undefined
          ? ""
          : t(`templates.${key}.message`, { customerName: "{{contact.name}}" }),
      imageUrl: null,
      stopOnOrder: true,
      enabled: true,
    })
  }
  const toggle = async (id: string, enabled: boolean) => {
    setBusy(true)
    setError(false)
    try {
      const result = await toggleFollowupRuleAction.bind(
        null,
        workspaceId,
      )({ id, enabled })
      if (result?.data) {
        router.refresh()
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    if (!deleting) {
      return
    }
    setBusy(true)
    setError(false)
    try {
      const result = await deleteFollowupRuleAction.bind(
        null,
        workspaceId,
      )({ id: deleting })
      if (result?.data) {
        setDeleting(null)
        router.refresh()
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  const refresh = async () => {
    try {
      const result = await listFollowupDeliveriesAction.bind(
        null,
        workspaceId,
      )()
      if (result?.data) {
        setHistory(result.data)
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    }
  }
  return (
    <main className="space-y-6 bg-slate-50 p-4 md:p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-semibold text-2xl">{t("title")}</h1>
        <Button
          className="bg-blue-600 hover:bg-blue-700"
          onClick={() => start()}
        >
          {t("create")}
        </Button>
      </header>
      <div className="rounded border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
        <Badge className="bg-[#059669]">{t("safeWindow")}</Badge>
        <p className="mt-2 text-sm">{t("safeDescription")}</p>
      </div>
      {error && <p role="alert">{t("error")}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <button
            className="space-y-2 rounded border bg-white p-4 text-left hover:border-blue-600"
            key={key}
            onClick={() => start(key)}
            type="button"
          >
            <h2 className="font-medium">{t(`templates.${key}.title`)}</h2>
            <p className="text-muted-foreground text-sm">
              {t("hours", { count: [6, 12, 20][key] ?? 6 })}
            </p>
          </button>
        ))}
      </div>
      <div aria-label={t("title")} className="flex gap-2" role="tablist">
        {["rules", "deliveries"].map((key) => (
          <Button
            aria-selected={tab === key}
            key={key}
            onClick={() => setTab(key)}
            role="tab"
            variant={tab === key ? "default" : "outline"}
          >
            {t(key)}
          </Button>
        ))}
      </div>
      {tab === "rules" ? (
        <div className="space-y-3" role="tabpanel">
          {rules.length === 0 && <p>{t("empty")}</p>}
          {rules.map((rule) => (
            <article
              className="flex flex-wrap items-center justify-between gap-4 rounded border bg-white p-4"
              key={rule.id}
            >
              <div className="space-y-2">
                <h2 className="font-medium">{rule.name}</h2>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{rule.tagName}</Badge>
                  <Badge variant="outline">
                    {rule.inboxIds?.length
                      ? t("inboxCount", { count: rule.inboxIds.length })
                      : t("allInboxes")}
                  </Badge>
                  <Badge variant="outline">
                    {t("delayValue", { count: rule.delayMinutes })}
                  </Badge>
                  {rule.stopOnOrder && (
                    <Badge variant="outline">{t("stopOnOrder")}</Badge>
                  )}
                  <span className="text-sm">
                    {t("sent", { count: rule.sentCount })}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  aria-label={t("enabled")}
                  checked={rule.enabled}
                  disabled={busy}
                  onCheckedChange={(enabled: boolean) =>
                    toggle(rule.id, enabled)
                  }
                />
                <Button
                  onClick={() =>
                    setEditing({ ...rule, inboxIds: rule.inboxIds ?? [] })
                  }
                  variant="outline"
                >
                  {t("edit")}
                </Button>
                <Button onClick={() => setDeleting(rule.id)} variant="outline">
                  {t("delete")}
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="space-y-3" role="tabpanel">
          <Button onClick={refresh} variant="outline">
            {t("refresh")}
          </Button>
          {history.length === 0 && <p>{t("empty")}</p>}
          {history.map((delivery) => (
            <article
              className="flex flex-wrap gap-3 rounded border bg-white p-4"
              key={delivery.id}
            >
              <span>
                {delivery.fullName ||
                  [delivery.firstName, delivery.lastName]
                    .filter(Boolean)
                    .join(" ")}
              </span>
              <span>{delivery.ruleName}</span>
              <Badge variant="outline">{t(`status.${delivery.status}`)}</Badge>
              {delivery.errorMessage && (
                <span title={delivery.errorMessage}>
                  {delivery.errorMessage}
                </span>
              )}
              <time>
                {new Date(
                  delivery.sentAt ?? delivery.createdAt,
                ).toLocaleString()}
              </time>
            </article>
          ))}
        </section>
      )}
      {editing && (
        <FollowupRuleDialog
          inboxes={inboxes}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => router.refresh()}
          restricted={restricted}
          tags={tags}
          workspaceId={workspaceId}
        />
      )}
      <Dialog
        onOpenChange={(open) => {
          if (!(open || busy)) {
            setDeleting(null)
          }
        }}
        open={deleting !== null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("delete")}</DialogTitle>
            <DialogDescription>{t("deleteConfirm")}</DialogDescription>
          </DialogHeader>
          <Button disabled={busy} onClick={remove} variant="destructive">
            {t("delete")}
          </Button>
        </DialogContent>
      </Dialog>
    </main>
  )
}
