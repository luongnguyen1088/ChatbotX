"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { useTagStore } from "@/features/tags/provider/tag-store-context"
import { useUserStore } from "@/features/users/provider/user-store-context"
import { bulkUpdateConversationsAction } from "./actions/bulk-update-conversations.action"
export function BulkConversationBar({
  workspaceId,
  selected,
  onSelectAll,
  onExit,
}: {
  workspaceId: string
  selected: string[]
  onSelectAll: () => void
  onExit: () => void
}) {
  const t = useTranslations("inboxPass2")
  const tags = useTagStore((s) => s.tags)
  const members = useUserStore((s) => s.workspaceMembers)
  const state = useChatStore((s) => s)
  const [busy, setBusy] = useState(false)
  async function dispatch(
    action: "mark_read" | "archive" | "assign" | "add_tag",
    value?: string,
  ) {
    if (!selected.length || busy) {
      return
    }
    setBusy(true)
    try {
      const result = await bulkUpdateConversationsAction.bind(
        null,
        workspaceId,
      )({
        conversationIds: selected,
        action,
        ...(action === "assign" ? { assignedUserId: value } : {}),
        ...(action === "add_tag" ? { tagName: value } : {}),
      })
      if (!result?.data) {
        throw new Error("Inbox action failed")
      }
      state.resetState()
      await Promise.all([
        state.loadMoreConversations(workspaceId),
        state.loadInboxCounts(workspaceId),
      ])
      toast.success(t("bulkSuccess"))
      onExit()
    } catch {
      toast.error(t("error"))
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset
      aria-label={t("bulkSelect")}
      className="sticky top-0 z-10 flex min-w-0 shrink-0 flex-wrap items-center gap-1 border-b bg-blue-50 p-2 text-xs dark:bg-blue-950"
      disabled={busy}
    >
      <span aria-live="polite">
        {t("selected", { count: selected.length })}
      </span>
      <Button onClick={onSelectAll} size="sm" type="button" variant="ghost">
        {t("selectAll")}
      </Button>
      <Button
        disabled={!selected.length}
        onClick={() => dispatch("mark_read")}
        size="sm"
        type="button"
        variant="ghost"
      >
        {t("markRead")}
      </Button>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            disabled={!selected.length}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("addTag")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="max-h-64 w-56 overflow-y-auto">
          {tags.map((tag) => (
            <Button
              disabled={busy}
              key={tag.id}
              onClick={() => dispatch("add_tag", tag.name)}
              type="button"
              variant="ghost"
            >
              {tag.name}
            </Button>
          ))}
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            disabled={!selected.length}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("assign")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="max-h-64 w-56 overflow-y-auto">
          {members.map((member) => (
            <Button
              disabled={busy}
              key={member.id}
              onClick={() => dispatch("assign", member.user.id)}
              type="button"
              variant="ghost"
            >
              {member.user.name}
            </Button>
          ))}
        </PopoverContent>
      </Popover>
      <Button
        disabled={!selected.length}
        onClick={() => dispatch("archive")}
        size="sm"
        type="button"
        variant="ghost"
      >
        {t("archive")}
      </Button>
      <Button onClick={onExit} size="sm" type="button" variant="ghost">
        {t("exit")}
      </Button>
    </fieldset>
  )
}
