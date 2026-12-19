"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { privateReplyCommentAction } from "../actions/private-reply-comment.action"
import type { MessageResourceWithRelations } from "../schema/resource"
export function PrivateReply({
  message,
}: {
  message: MessageResourceWithRelations
}) {
  const channel = useChatStore(
    (state) =>
      state.conversations.find((item) => item.id === message.conversationId)
        ?.contactInboxes[0]?.channel,
  )
  const t = useTranslations("inboxPass2")
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  if (channel !== "messenger" || !message.sourceId) {
    return null
  }
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button size="sm" type="button" variant="ghost">
          {t("privateReply")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2">
        <Textarea
          aria-label={t("privateReply")}
          maxLength={2000}
          onChange={(event) => setText(event.target.value)}
          value={text}
        />
        <Button
          disabled={busy || !text.trim()}
          onClick={async () => {
            setBusy(true)
            try {
              const result = await privateReplyCommentAction.bind(
                null,
                message.workspaceId,
                message.conversationId,
              )({ messageId: message.id, createdAt: message.createdAt, text })
              if (!result?.data) {
                throw new Error("Inbox action failed")
              }
              toast.success(t("sent"))
              setText("")
              setOpen(false)
            } catch {
              toast.error(t("error"))
            } finally {
              setBusy(false)
            }
          }}
          type="button"
        >
          {t("sendNow")}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
