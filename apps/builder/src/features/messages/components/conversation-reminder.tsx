"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { format } from "date-fns"
import { ClockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useId, useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "../../chat/store/chat-store-provider"
import { setConversationReminderAction } from "../../conversations/actions/set-conversation-reminder.action"
import type { ListConversationItemResource } from "../../conversations/schema/resource"
export function reminderPreset(
  minutes: number | "tomorrow",
  now = new Date(),
): Date {
  const date = new Date(now)
  if (minutes === "tomorrow") {
    date.setDate(date.getDate() + 1)
    date.setHours(9, 0, 0, 0)
  } else {
    date.setTime(date.getTime() + minutes * 60_000)
  }
  return date
}
export function ConversationReminder({
  conversation,
  workspaceId,
}: {
  conversation: ListConversationItemResource
  workspaceId: string
}) {
  const t = useTranslations("inboxWave2")
  const { updateConversation, loadInboxCounts } = useChatStore((s) => s)
  const timeId = useId()
  const noteId = useId()
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setDate(
      conversation.reminderAt
        ? format(new Date(conversation.reminderAt), "yyyy-MM-dd'T'HH:mm")
        : "",
    )
    setNote(conversation.reminderNote ?? "")
  }, [conversation.reminderAt, conversation.reminderNote])
  async function save(at: Date | null) {
    if (busy) {
      return
    }
    if (at && (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now())) {
      toast.error(t("invalidReminder"))
      return
    }
    setBusy(true)
    try {
      const result = await setConversationReminderAction.bind(
        null,
        workspaceId,
      )({
        conversationId: conversation.id,
        reminderAt: at,
        reminderNote: at ? note : null,
        reminderUserId:
          at && typeof conversation.reminderUserId === "string"
            ? conversation.reminderUserId
            : null,
      })
      if (!result?.data) {
        throw new Error("Reminder action failed")
      }
      updateConversation(conversation.id, {
        reminderAt: result.data.reminderAt,
        reminderNote: result.data.reminderNote,
        reminderUserId: result.data.reminderUserId,
      })
      await loadInboxCounts(workspaceId)
      toast.success(t("reminderSaved"))
      setOpen(false)
    } catch {
      toast.error(t("error"))
    } finally {
      setBusy(false)
    }
  }
  const due =
    conversation.reminderAt &&
    new Date(conversation.reminderAt).getTime() <= Date.now()
  const activeColor = due
    ? "text-red-700 dark:text-red-300"
    : "text-amber-700 dark:text-amber-300"
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={t("reminder")}
          className={`size-8 transition-colors ${conversation.reminderAt ? activeColor : ""}`}
          size="icon"
          title={t("reminder")}
          type="button"
          variant="ghost"
        >
          <ClockIcon className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3" key={conversation.id}>
        <p className="font-semibold text-sm">{t("reminder")}</p>
        <div className="flex gap-1">
          {(
            [
              [30, "minutes30"],
              [120, "hours2"],
              ["tomorrow", "tomorrow9"],
            ] as const
          ).map(([value, key]) => (
            <Button
              className="h-7 px-2 text-xs"
              disabled={busy}
              key={key}
              onClick={() =>
                setDate(format(reminderPreset(value), "yyyy-MM-dd'T'HH:mm"))
              }
              type="button"
              variant="outline"
            >
              {t(key)}
            </Button>
          ))}
        </div>
        <label className="block space-y-1 text-xs" htmlFor={timeId}>
          <span>{t("reminderTime")}</span>
          <Input
            id={timeId}
            onChange={(e) => setDate(e.target.value)}
            type="datetime-local"
            value={date}
          />
        </label>
        <label className="block space-y-1 text-xs" htmlFor={noteId}>
          <span>{t("reminderNote")}</span>
          <Input
            id={noteId}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            value={note}
          />
        </label>
        <div className="flex gap-2">
          <Button
            className="bg-blue-600 text-white hover:bg-blue-700"
            disabled={busy || !date}
            onClick={() => save(new Date(date))}
            type="button"
          >
            {t("saveReminder")}
          </Button>
          {conversation.reminderAt && (
            <Button
              disabled={busy}
              onClick={() => save(null)}
              type="button"
              variant="outline"
            >
              {t("cancelReminder")}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
