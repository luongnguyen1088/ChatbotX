"use client"
import { useTranslations } from "next-intl"
import { useChatStore } from "../chat/store/chat-store-provider"
export function SearchScope({ visible }: { visible: boolean }) {
  const t = useTranslations("inboxWave2")
  const { filters, setFilters } = useChatStore((s) => s)
  if (!visible && (!filters.searchScope || filters.searchScope === "all")) {
    return null
  }
  return (
    <fieldset aria-label={t("searchScope")} className="flex gap-1">
      {(["all", "contact", "message"] as const).map((scope) => (
        <button
          aria-pressed={(filters.searchScope ?? "all") === scope}
          className="rounded-full px-2 py-1 text-[11px] text-slate-700 transition-colors hover:bg-slate-100 aria-pressed:bg-blue-600 aria-pressed:text-white dark:text-zinc-200 dark:hover:bg-zinc-800"
          key={scope}
          onClick={() => setFilters({ ...filters, searchScope: scope })}
          type="button"
        >
          {t(`scope_${scope}`)}
        </button>
      ))}
    </fieldset>
  )
}
