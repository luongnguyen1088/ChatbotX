"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { XIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useContext, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  SavedReplyStoreContext,
  useSavedReplyStore,
} from "../saved-replies/provider/saved-reply-store-context"
import { useTagStore } from "../tags/provider/tag-store-context"
import { seedInboxPresetsAction } from "../workspaces/actions/seed-inbox-presets.action"
export function StarterPresetsButton({
  workspaceId,
  onCreated,
  full = false,
}: {
  workspaceId: string
  onCreated?: () => Promise<void>
  full?: boolean
}) {
  const t = useTranslations("inboxWave2")
  const [busy, setBusy] = useState(false)
  return (
    <Button
      className="h-auto min-h-7 whitespace-normal bg-blue-600 px-2 text-white text-xs transition-colors hover:bg-blue-700"
      disabled={busy}
      onClick={async () => {
        if (busy) {
          return
        }
        setBusy(true)
        try {
          const result = await seedInboxPresetsAction.bind(null, workspaceId)()
          if (!result?.data) {
            throw new Error("Preset action failed")
          }
          const { tagsCreated, savedRepliesCreated } = result.data
          toast.success(
            tagsCreated || savedRepliesCreated
              ? t("presetsCreated", {
                  tags: tagsCreated,
                  replies: savedRepliesCreated,
                })
              : t("presetsExist"),
          )
          await onCreated?.()
        } catch {
          toast.error(t("error"))
        } finally {
          setBusy(false)
        }
      }}
      type="button"
    >
      {t(full ? "createPresets" : "quickCreate")}
    </Button>
  )
}
function StarterBannerContent({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("inboxWave2")
  const tags = useTagStore((s) => s)
  const replies = useSavedReplyStore((s) => s)
  const [dismissed, setDismissed] = useState(true)
  const key = `chatbotx:dismiss-starter-banner:${workspaceId}`
  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(key) === "true")
    } catch {
      setDismissed(true)
    }
  }, [key])
  if (
    dismissed ||
    !tags.initialized ||
    tags.loading ||
    tags.error ||
    !replies.initialized ||
    replies.isLoading ||
    replies.error ||
    tags.tags.length ||
    replies.savedReplies.length
  ) {
    return null
  }
  return (
    <aside className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-2 text-xs dark:border-blue-900 dark:bg-blue-950/40">
      <span className="min-w-0 flex-1">{t("starterHint")}</span>
      <StarterPresetsButton
        onCreated={async () => {
          await Promise.all([
            tags.getAllActiveTags(),
            replies.getAllSavedReplies(),
          ])
        }}
        workspaceId={workspaceId}
      />
      <Link
        className="shrink-0 text-blue-700 underline dark:text-blue-300"
        href={`/space/${workspaceId}/settings/inbox-settings`}
      >
        {t("settings")}
      </Link>
      <Button
        aria-label={t("dismiss")}
        className="size-6 shrink-0"
        onClick={() => {
          setDismissed(true)
          try {
            localStorage.setItem(key, "true")
          } catch {
            /* Dismiss for this session. */
          }
        }}
        size="icon"
        type="button"
        variant="ghost"
      >
        <XIcon className="size-3" />
      </Button>
    </aside>
  )
}
export function StarterPresetsBanner({ workspaceId }: { workspaceId: string }) {
  const context = useContext(SavedReplyStoreContext)
  return context ? <StarterBannerContent workspaceId={workspaceId} /> : null
}
