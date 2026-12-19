"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { CheckCheckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "../chat/store/chat-store-provider"
import { markAllReadAction } from "./actions/mark-all-read.action"
export function MarkAllReadMenu({
  workspaceId,
  inboxName,
}: {
  workspaceId: string
  inboxName?: string
}) {
  const t = useTranslations("inboxWave2")
  const {
    filters,
    inboxCounts,
    resetState,
    loadMoreConversations,
    loadInboxCounts,
  } = useChatStore((s) => s)
  const [scope, setScope] = useState<"all" | "older_than_7d" | null>(null)
  const [busy, setBusy] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <>
      <DropdownMenu onOpenChange={setMenuOpen} open={menuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("markRead")}
            className="size-7"
            size="icon"
            title={t("markRead")}
            type="button"
            variant="ghost"
          >
            <CheckCheckIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {(["all", "older_than_7d"] as const).map((value) => (
            <DropdownMenuItem
              key={value}
              onSelect={() => {
                setMenuOpen(false)
                setScope(value)
              }}
            >
              {t(value === "all" ? "readAll" : "readOlder")}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        onOpenChange={(open) => {
          if (!(open || busy)) {
            setScope(null)
          }
        }}
        open={scope !== null}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("markRead")}</DialogTitle>
            <DialogDescription>
              {t(
                scope === "older_than_7d"
                  ? "readOlderConfirm"
                  : "readAllConfirm",
                { count: inboxCounts?.unread ?? 0 },
              )}{" "}
              {t("readPageScope", {
                page:
                  inboxName ??
                  (filters.inboxId && filters.inboxId !== "all"
                    ? filters.inboxId
                    : t("allPages")),
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              disabled={busy}
              onClick={() => setScope(null)}
              type="button"
              variant="outline"
            >
              {t("cancel")}
            </Button>
            <Button
              className="bg-blue-600 text-white hover:bg-blue-700"
              disabled={busy}
              onClick={async () => {
                if (!scope || busy) {
                  return
                }
                setBusy(true)
                try {
                  const result = await markAllReadAction.bind(
                    null,
                    workspaceId,
                  )({ scope, inboxId: filters.inboxId ?? "all" })
                  if (!result?.data) {
                    throw new Error("Mark read action failed")
                  }
                  toast.success(
                    t("markedRead", { count: result.data.updatedCount }),
                  )
                  resetState()
                  await Promise.all([
                    loadMoreConversations(workspaceId),
                    loadInboxCounts(workspaceId),
                  ])
                  setScope(null)
                } catch {
                  toast.error(t("error"))
                } finally {
                  setBusy(false)
                }
              }}
              type="button"
            >
              {t("confirm")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
