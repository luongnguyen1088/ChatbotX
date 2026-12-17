"use client"

import type { ContactNoteModel } from "@chatbotx.io/database/types"
import { TextareaField } from "@chatbotx.io/ui/components/form/textarea-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useHookFormAction } from "@next-safe-action/adapter-react-hook-form/hooks"
import { useTranslations } from "next-intl"
import { useRef } from "react"
import { toast } from "sonner"
import { createContactNoteAction } from "./actions/create-contact-note.action"
import { addContactNoteRequest } from "./schemas/action"

export function AddContactForm({
  workspaceId,
  contactId,
  onCancel,
  inline = false,
  onSuccess,
}: {
  workspaceId: string
  contactId: string | undefined
  inline?: boolean
  onCancel: () => void
  onSuccess: (data: ContactNoteModel) => void
}) {
  const t = useTranslations()
  const submitting = useRef(false)

  const { form, handleSubmitWithAction, resetFormAndAction } =
    useHookFormAction(
      createContactNoteAction.bind(null, workspaceId, contactId ?? ""),
      zodResolver(addContactNoteRequest),
      {
        actionProps: {
          onSuccess: ({ data }) => {
            toast.success(
              t("messages.createdSuccess", {
                feature: t("fields.contactNote.label"),
              }),
            )
            resetFormAndAction()
            onSuccess(data)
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
            text: "",
          },
        },
        errorMapProps: {},
      },
    )

  return (
    <Form {...form}>
      <form
        className="flex w-full flex-col gap-3"
        onSubmit={handleSubmitWithAction}
      >
        <TextareaField
          aria-label={t("fields.notes.label")}
          disabled={form.formState.isSubmitting || !contactId}
          name="text"
          onKeyDown={(event: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (
              inline &&
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              if (
                !(submitting.current || form.formState.isSubmitting) &&
                form.getValues("text").trim() &&
                contactId
              ) {
                submitting.current = true
                Promise.resolve(handleSubmitWithAction()).finally(() => {
                  submitting.current = false
                })
              }
            }
          }}
          placeholder={t("inboxUpgrade.quickNote")}
          required
        />

        <div className="flex justify-end gap-2">
          {!inline && (
            <Button onClick={onCancel} size="sm" type="button" variant="ghost">
              {t("actions.cancel")}
            </Button>
          )}

          <Button
            disabled={
              form.formState.isSubmitting ||
              !contactId ||
              !form.watch("text").trim()
            }
            size="sm"
            type="submit"
          >
            {t("actions.save")}
          </Button>
        </div>
      </form>
    </Form>
  )
}
