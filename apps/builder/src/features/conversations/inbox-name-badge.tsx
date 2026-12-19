"use client"
import { useTranslations } from "next-intl"
import { useContext } from "react"
import {
  InboxStoreContext,
  useInboxStore,
} from "../inboxes/provider/inbox-store-context"

const colors: Record<string, string> = {
  messenger: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  zalo: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  webchat:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  whatsapp: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  instagram: "bg-pink-50 text-pink-700 dark:bg-pink-950 dark:text-pink-300",
}
function InboxName({
  inboxId,
  channel,
}: {
  inboxId?: string
  channel?: string
}) {
  const t = useTranslations()
  const name = useInboxStore(
    (s) => s.inboxes.find((i) => i.id === inboxId)?.name,
  )
  const label =
    name ??
    (channel && t.has(`fields.${channel}.label`)
      ? t(`fields.${channel}.label`)
      : t("fields.inbox.label"))
  return (
    <span
      className={`inline-flex max-w-[140px] items-center gap-1 rounded px-1.5 text-[10px] leading-5 ${colors[channel ?? ""] ?? "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"}`}
      title={label}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{label}</span>
    </span>
  )
}
export function InboxNameBadge(props: { inboxId?: string; channel?: string }) {
  const context = useContext(InboxStoreContext)
  return context ? <InboxName {...props} /> : null
}
