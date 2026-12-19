"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { CheckIcon, CopyIcon, PhoneIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "../../chat/store/chat-store-provider"
import { updateContactFieldAction } from "../actions/update-contact-field.action"

export function InlineContactPhone({
  workspaceId,
  contactId,
  phoneNumber,
}: {
  workspaceId: string
  contactId: string
  phoneNumber?: string | null
}) {
  const t = useTranslations()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(phoneNumber ?? "")
  const updateContact = useChatStore((state) => state.updateContact)
  const { execute, isExecuting } = useAction(
    updateContactFieldAction.bind(null, workspaceId, contactId),
    {
      onSuccess: ({ input }) => {
        updateContact(contactId, { phoneNumber: input.phoneNumber })
        setEditing(false)
      },
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
        }
      },
    },
  )
  if (!editing) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <Button
          className="h-6 max-w-full justify-start px-0 text-xs"
          onClick={() => {
            setValue(phoneNumber ?? "")
            setEditing(true)
          }}
          size="sm"
          variant="ghost"
        >
          <PhoneIcon className="size-3" />
          {phoneNumber || t("actions.clickToEdit")}
        </Button>
        {phoneNumber && (
          <Button
            aria-label={t("inboxUpgrade.copyPhone")}
            className="size-6 shrink-0"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(phoneNumber)
                toast.success(t("inboxUpgrade.phoneCopied"))
              } catch {
                toast.error(t("inboxUpgrade.copyError"))
              }
            }}
            size="icon"
            type="button"
            variant="ghost"
          >
            <CopyIcon className="size-3" />
          </Button>
        )}
      </div>
    )
  }
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault()
        if (!isExecuting) {
          execute({ phoneNumber: value.trim() })
        }
      }}
    >
      <Input
        aria-label={t("fields.phoneNumber.label")}
        className="h-7 min-w-0 text-xs"
        disabled={isExecuting}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setEditing(false)
          }
        }}
        type="tel"
        value={value}
      />
      <Button
        aria-label={t("actions.save")}
        className="size-6"
        disabled={isExecuting}
        size="icon"
        type="submit"
        variant="ghost"
      >
        <CheckIcon className="size-3" />
      </Button>
      <Button
        aria-label={t("actions.cancel")}
        className="size-6"
        disabled={isExecuting}
        onClick={() => setEditing(false)}
        size="icon"
        type="button"
        variant="ghost"
      >
        <XIcon className="size-3" />
      </Button>
    </form>
  )
}
