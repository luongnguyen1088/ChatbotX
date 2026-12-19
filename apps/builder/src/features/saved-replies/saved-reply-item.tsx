"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { PencilIcon, Trash2Icon } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { toast } from "sonner"
import { deleteSavedReplyAction } from "./actions/delete-saved-reply.action"
import type { SavedReplyResource } from "./schema/resource"

type SavedReplyItemProps = {
  workspaceId: string
  isLast: boolean
  item: SavedReplyResource
  onDeleteSuccess: (id: string) => void
  onEdit: (item: SavedReplyResource) => void
  onSelect: (item: SavedReplyResource) => void
}

export const SavedReplyItem = ({
  workspaceId,
  isLast,
  item,
  onDeleteSuccess,
  onEdit,
  onSelect,
}: SavedReplyItemProps) => {
  const t = useTranslations("inboxPass2")
  const { executeAsync: deleteSavedReply, isPending: isDeletingSavedReply } =
    useAction(deleteSavedReplyAction.bind(null, workspaceId, item.id), {
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
        }
      },
    })

  const onDelete = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()

    await deleteSavedReply()
    onDeleteSuccess(item.id)
  }

  return (
    <div
      className={`flex h-auto w-full items-start justify-between gap-3 rounded-none border-b px-4 py-3 text-left hover:bg-accent ${isLast ? "border-b-0" : ""}`}
    >
      <button
        className="min-w-0 flex-1 text-left"
        onClick={() => onSelect(item)}
        type="button"
      >
        {item.category && (
          <span className="rounded-full bg-secondary px-2 text-xs">
            {item.category}
          </span>
        )}
        {!!item.attachments?.length && (
          <span className="text-muted-foreground text-xs">
            {t("imageCount", { count: item.attachments.length })}
          </span>
        )}
        <span className="flex gap-1">
          {item.attachments?.map((attachment) => (
            <Image
              alt={attachment.name ?? t("images")}
              className="size-7 rounded object-cover"
              height={28}
              key={attachment.url}
              src={attachment.url}
              unoptimized
              width={28}
            />
          ))}
        </span>
        <p className="truncate font-semibold">/{item.shortcut}</p>
        <p className="wrap-break-word line-clamp-2 whitespace-normal text-muted-foreground text-sm">
          {item.text}
        </p>
      </button>

      <div className="flex items-center gap-1">
        <Button
          aria-label={t("editReply")}
          onClick={(event) => {
            event.stopPropagation()
            onEdit(item)
          }}
          size="icon"
          type="button"
          variant="ghost"
        >
          <PencilIcon />
        </Button>
        <Button
          aria-label={t("deleteReply")}
          className="text-destructive"
          disabled={isDeletingSavedReply}
          onClick={onDelete}
          size="icon"
          type="button"
          variant="ghost"
        >
          <Trash2Icon />
        </Button>
      </div>
    </div>
  )
}
