"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { CopyIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { client } from "@/lib/orpc/orpc"
import { useChatStore } from "../../chat/store/chat-store-provider"
import { getDuplicatePhoneContactsAction } from "../actions/get-duplicate-phone-contacts.action"

type Duplicates = NonNullable<
  Awaited<ReturnType<typeof getDuplicatePhoneContactsAction>>
>["data"]
export function DuplicatePhoneAlert({
  workspaceId,
  conversationId,
  phoneNumber,
}: {
  workspaceId: string
  conversationId: string | null
  phoneNumber?: string | null
}) {
  const t = useTranslations("inboxWave3a")
  const format = useFormatter()
  const { setActiveConversationId, conversations, prependConversation } =
    useChatStore((state) => state)
  const [result, setResult] = useState<{
    conversationId: string
    data: Duplicates
  } | null>(null)
  useEffect(() => {
    setResult(null)
    if (!(conversationId && phoneNumber)) {
      return
    }
    let live = true
    getDuplicatePhoneContactsAction
      .bind(
        null,
        workspaceId,
      )({ conversationId })
      .then((response) => {
        if (live) {
          setResult({ conversationId, data: response?.data })
        }
      })
      .catch(() => {
        if (live) {
          setResult(null)
        }
      })
    return () => {
      live = false
    }
  }, [workspaceId, conversationId, phoneNumber])
  const data = result?.conversationId === conversationId ? result.data : null
  if (!data?.totalMatches) {
    return null
  }
  return (
    <section
      aria-label={t("duplicates")}
      className="min-w-0 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950"
    >
      <p className="flex items-center gap-2 font-medium text-sm">
        <CopyIcon className="size-4 shrink-0" />
        {t("duplicates")}
      </p>
      {data.accessibleMatches.map((match) => (
        <div
          className="min-w-0 space-y-1 border-amber-200 border-t pt-2 text-xs"
          key={match.conversationId}
        >
          <span className="inline-block max-w-full truncate rounded bg-white px-2 py-1">
            {match.inboxName ?? t("unknownInbox")}
          </span>
          <p className="break-words font-medium">{match.contactName}</p>
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="rounded bg-amber-100 px-1.5 py-0.5">
              {t("orderCount", { count: match.orderCount })}
            </span>
            {match.lastActivityAt && (
              <time dateTime={new Date(match.lastActivityAt).toISOString()}>
                {format.dateTime(new Date(match.lastActivityAt), {
                  dateStyle: "short",
                })}
              </time>
            )}
          </div>
          <Button
            className="h-7 bg-white text-xs"
            onClick={async () => {
              try {
                if (
                  !conversations.some(
                    (conversation) => conversation.id === match.conversationId,
                  )
                ) {
                  const result =
                    await client.conversationsAPI.findConversationAuthenticatedAPI(
                      { workspaceId, id: match.conversationId },
                    )
                  prependConversation(result.data)
                }
                // A match may be outside the currently loaded/filtered page.
                const url = new URL(window.location.href)
                url.searchParams.set("conversationId", match.conversationId)
                window.history.replaceState(null, "", url)
                setActiveConversationId(match.conversationId)
              } catch {
                toast.error(t("error"))
              }
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("openConversation")}
          </Button>
        </div>
      ))}
      {data.restrictedMatchCount > 0 && (
        <p className="text-xs">
          {t("restrictedMatches", { count: data.restrictedMatchCount })}
        </p>
      )}
    </section>
  )
}
