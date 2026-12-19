"use client"

import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import { TextareaField } from "@chatbotx.io/ui/components/form/textarea-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useHookFormAction } from "@next-safe-action/adapter-react-hook-form/hooks"
import { Loader2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { editSavedReplyAction } from "./actions/edit-saved-reply.action"
import { SavedReplyExtras } from "./saved-reply-extras"
import { editSavedReplyRequest } from "./schema/mutation"
import type { SavedReplyResource } from "./schema/resource"

type SavedReplyEditFormProps = {
  workspaceId: string
  editingSavedReply: SavedReplyResource
  onCancel: () => void
  onSaved: (item: SavedReplyResource) => void
}

const SavedReplyEditForm = ({
  workspaceId,
  editingSavedReply,
  onCancel,
  onSaved,
}: SavedReplyEditFormProps) => {
  const [uploading, setUploading] = useState(false)
  const t = useTranslations()

  const {
    form,
    handleSubmitWithAction,
    resetFormAndAction: resetForm,
  } = useHookFormAction(
    editSavedReplyAction.bind(null, workspaceId, editingSavedReply.id),
    zodResolver(editSavedReplyRequest),
    {
      actionProps: {
        onSuccess: ({ data }) => {
          if (data) {
            onSaved({
              ...editingSavedReply,
              shortcut: data.shortcut,
              text: data.text,
              category: data.category,
              attachments: data.attachments,
            })
          }

          toast.success(t("messages.savedSuccessfully"))
          resetForm()
          onCancel()
        },
        onError: ({ error }) => {
          if (error.serverError) {
            toast.error(error.serverError)
          }
        },
      },
      formProps: {
        mode: "onChange",
        defaultValues: {
          category: "",
          attachments: [],
          shortcut: "",
          text: "",
        },
      },
      errorMapProps: {},
    },
  )

  useEffect(() => {
    form.reset({
      category: editingSavedReply.category ?? "",
      attachments: editingSavedReply.attachments ?? [],
      shortcut: editingSavedReply.shortcut,
      text: editingSavedReply.text,
    })
  }, [editingSavedReply, form])

  return (
    <Form {...form}>
      <form className="space-y-4 p-4" onSubmit={handleSubmitWithAction}>
        <InputField
          label={t("fields.shortcut.label")}
          name="shortcut"
          placeholder={t("inboxPass2.shortcutPlaceholder")}
          required
        />

        <TextareaField
          label={t("fields.messages.label")}
          name="text"
          placeholder={t("inboxPass2.replyPlaceholder")}
          required
        />

        <SavedReplyExtras
          onUploadingChange={setUploading}
          workspaceId={workspaceId}
        />
        <div className="flex items-center justify-between pt-2">
          <Button onClick={onCancel} type="button" variant="outline">
            {t("actions.cancel")}
          </Button>
          <Button
            disabled={
              uploading ||
              !form.formState.isValid ||
              form.formState.isSubmitting
            }
            type="submit"
          >
            {form.formState.isSubmitting ? (
              <Loader2Icon className="animate-spin" />
            ) : null}
            {t("actions.save")}
          </Button>
        </div>
      </form>
    </Form>
  )
}

export { SavedReplyEditForm }
