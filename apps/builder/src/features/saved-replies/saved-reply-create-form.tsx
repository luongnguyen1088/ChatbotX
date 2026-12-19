"use client"

import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import { TextareaField } from "@chatbotx.io/ui/components/form/textarea-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useHookFormAction } from "@next-safe-action/adapter-react-hook-form/hooks"
import { Loader2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { createSavedReplyAction } from "./actions/create-saved-reply.action"
import { SavedReplyExtras } from "./saved-reply-extras"
import { createSavedReplyRequest } from "./schema/mutation"
import type { SavedReplyResource } from "./schema/resource"

type SavedReplyCreateFormProps = {
  workspaceId: string
  onCancel: () => void
  onSaved: (item: SavedReplyResource) => void
}

const SavedReplyCreateForm = ({
  workspaceId,
  onCancel,
  onSaved,
}: SavedReplyCreateFormProps) => {
  const [uploading, setUploading] = useState(false)
  const t = useTranslations()

  const {
    form,
    handleSubmitWithAction,
    resetFormAndAction: resetForm,
  } = useHookFormAction(
    createSavedReplyAction.bind(null, workspaceId),
    zodResolver(createSavedReplyRequest),
    {
      actionProps: {
        onSuccess: ({ data }) => {
          if (data) {
            onSaved(data)
          }

          toast.success(t("messages.createdSuccess"))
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

export { SavedReplyCreateForm }
