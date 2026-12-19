"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { XIcon } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useFormContext } from "react-hook-form"
import { toast } from "sonner"
import { uploadSavedReplyAttachmentsAction } from "./actions/upload-saved-reply-attachments.action"
import { useSavedReplyStore } from "./provider/saved-reply-store-context"
import type { CreateSavedReplyRequest } from "./schema/mutation"

export function SavedReplyExtras({
  workspaceId,
  onUploadingChange,
}: {
  workspaceId: string
  onUploadingChange?: (uploading: boolean) => void
}) {
  const t = useTranslations("inboxPass2")
  const { register, watch, setValue, getValues } =
    useFormContext<CreateSavedReplyRequest>()
  const replies = useSavedReplyStore((s) => s.savedReplies)
  const categories = [
    ...new Set(replies.flatMap((r) => (r.category ? [r.category] : []))),
  ]
  const attachments = watch("attachments") ?? []
  const [busy, setBusy] = useState(false)
  return (
    <div className="space-y-3">
      <label className="block space-y-1" htmlFor="saved-reply-category">
        <span className="text-sm">{t("category")}</span>
        <Input
          id="saved-reply-category"
          {...register("category")}
          list="saved-reply-categories"
        />
        <datalist id="saved-reply-categories">
          {categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
      </label>
      <div className="flex flex-wrap gap-1">
        {["ten_khach", "sdt", "ten_nhan_vien", "ten_page"].map((variable) => (
          <Button
            key={variable}
            onClick={(event) => {
              const textarea = event.currentTarget
                .closest("form")
                ?.querySelector<HTMLTextAreaElement>('textarea[name="text"]')
              const text = getValues("text") ?? ""
              const start = textarea?.selectionStart ?? text.length
              const end = textarea?.selectionEnd ?? start
              const value = `{{${variable}}}`
              setValue("text", text.slice(0, start) + value + text.slice(end), {
                shouldValidate: true,
                shouldDirty: true,
              })
              textarea?.focus()
              requestAnimationFrame(() =>
                textarea?.setSelectionRange(
                  start + value.length,
                  start + value.length,
                ),
              )
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            {`{{${variable}}}`}
          </Button>
        ))}
      </div>
      <label className="block space-y-1" htmlFor="saved-reply-images">
        <span className="text-sm">{t("images")}</span>
        <Input
          accept="image/png,image/jpeg,image/gif,image/webp"
          disabled={busy || attachments.length >= 6}
          id="saved-reply-images"
          multiple
          onChange={async (event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ""
            if (!files.length) {
              return
            }
            if (
              files.length + attachments.length > 6 ||
              files.some((file) => file.size > 5_000_000)
            ) {
              toast.error(t("imageLimit"))
              return
            }
            setBusy(true)
            onUploadingChange?.(true)
            try {
              const result = await uploadSavedReplyAttachmentsAction.bind(
                null,
                workspaceId,
              )({ files })
              if (!result?.data) {
                throw new Error("Inbox action failed")
              }
              setValue("attachments", [...attachments, ...result.data], {
                shouldValidate: true,
                shouldDirty: true,
              })
            } catch {
              toast.error(t("error"))
            } finally {
              setBusy(false)
              onUploadingChange?.(false)
            }
          }}
          type="file"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {attachments.map((attachment, index) => (
          <div className="relative" key={attachment.url}>
            <Image
              alt={attachment.name ?? t("images")}
              className="size-14 rounded-lg border object-cover"
              height={56}
              src={attachment.url}
              unoptimized
              width={56}
            />
            <Button
              aria-label={t("removeImage")}
              disabled={busy}
              onClick={() =>
                setValue(
                  "attachments",
                  attachments.filter((_, i) => i !== index),
                  { shouldValidate: true, shouldDirty: true },
                )
              }
              size="sm"
              type="button"
              variant="secondary"
            >
              <XIcon className="size-3" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
