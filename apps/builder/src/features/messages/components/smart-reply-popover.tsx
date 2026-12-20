"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import { RefreshCwIcon, SparklesIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { suggestRepliesAction } from "../actions/suggest-replies.action"

type Suggestions = NonNullable<
  Awaited<ReturnType<typeof suggestRepliesAction>>
>["data"]
export function SmartReplyPopover({
  workspaceId,
  conversationId,
  disabled = false,
  onInsert,
}: {
  workspaceId: string
  conversationId: string
  disabled?: boolean
  onInsert: (text: string) => void
}) {
  const t = useTranslations("inboxWave3a")
  const [open, setOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [result, setResult] = useState<Suggestions>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh explicitly reloads server data.
  useEffect(() => {
    if (!open || disabled) {
      return
    }
    let live = true
    setResult(undefined)
    setLoading(true)
    setError(false)
    suggestRepliesAction
      .bind(
        null,
        workspaceId,
      )({ conversationId })
      .then((response) => {
        if (!live) {
          return
        }
        if (!response?.data) {
          throw new Error("Suggestions unavailable")
        }
        setResult(response.data)
      })
      .catch(() => {
        if (live) {
          setError(true)
        }
      })
      .finally(() => {
        if (live) {
          setLoading(false)
        }
      })
    return () => {
      live = false
    }
  }, [open, disabled, workspaceId, conversationId, refresh])
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={t("smartReply")}
          disabled={disabled}
          size="icon"
          title={t("smartReply")}
          type="button"
          variant="ghost"
        >
          <SparklesIcon className="size-5 text-blue-600" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-80 max-w-[calc(100vw-2rem)] space-y-3 border-slate-200 bg-white sm:w-96"
        side="top"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-sm">{t("smartReply")}</p>
          <Button
            aria-label={t("refresh")}
            disabled={loading}
            onClick={() => setRefresh((value) => value + 1)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <RefreshCwIcon className="size-4" />
          </Button>
        </div>
        <div aria-busy={loading} className="max-h-72 space-y-2 overflow-y-auto">
          {loading && (
            <>
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </>
          )}
          {error && (
            <p className="text-rose-700 text-sm" role="alert">
              {t("error")}
            </p>
          )}
          {!loading &&
            result?.suggestions.slice(0, 3).map((suggestion) => (
              <button
                className="block w-full space-y-1 rounded-lg border border-slate-200 p-3 text-left hover:border-blue-600 hover:bg-blue-50"
                key={suggestion.text}
                onClick={() => {
                  onInsert(suggestion.text)
                  setOpen(false)
                }}
                type="button"
              >
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 text-xs">
                  {t(`source.${suggestion.source}`)}
                </span>
                <span className="block font-medium text-sm">
                  {suggestion.title}
                </span>
                <span className="block break-words text-slate-700 text-sm">
                  {suggestion.text}
                </span>
              </button>
            ))}
        </div>
        {result && (
          <div className="space-y-1 border-slate-200 border-t pt-2 text-slate-600 text-xs">
            <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">
              {result.mode === "ai"
                ? t("aiMode", { provider: result.provider ?? t("source.ai") })
                : t("localMode")}
            </span>
            {result.mode === "local" && (
              <p className="pt-1">
                {t("localHint")}{" "}
                <Link
                  className="text-blue-700 underline"
                  href={`/space/${workspaceId}/integrations`}
                >
                  {t("aiIntegrations")}
                </Link>
              </p>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
