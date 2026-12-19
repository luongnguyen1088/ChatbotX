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
import { updateContactFieldAction } from "@/features/contacts/actions/update-contact-field.action"
import {
  extractChatOrderHints,
  findPhoneMatchesInText,
} from "@/features/inbox-orders/utils/chat-hints"

export function IncomingPhoneText({
  text,
  workspaceId,
  contactId,
}: {
  text: string
  workspaceId: string
  contactId: string
}) {
  const matches = findPhoneMatchesInText(text)
  let offset = 0
  return (
    <>
      {matches.map((match) => {
        const prefix = text.slice(offset, match.start)
        offset = match.end
        return (
          <span key={match.start}>
            {prefix}
            <PhoneChip
              contactId={contactId}
              messageText={text}
              phone={match.normalized}
              raw={match.raw}
              workspaceId={workspaceId}
            />
          </span>
        )
      })}
      {text.slice(offset)}
    </>
  )
}
function PhoneChip({
  phone,
  raw,
  messageText,
  workspaceId,
  contactId,
}: {
  phone: string
  raw: string
  messageText: string
  workspaceId: string
  contactId: string
}) {
  const captureT = useTranslations("inboxPass2")
  const t = useTranslations("inboxUpgrade")
  const state = useChatStore((store) => store)
  const [busy, setBusy] = useState(false)
  async function createOrder() {
    if (busy) {
      return
    }
    setBusy(true)
    try {
      const contact = state.conversations.find(
        (item) => item.contactId === contactId,
      )?.contact
      if (!contact) {
        return
      }
      if (contact.phoneNumber !== phone) {
        const result = await updateContactFieldAction.bind(
          null,
          workspaceId,
          contactId,
        )({ phoneNumber: phone })
        if (!result || result.serverError || result.validationErrors) {
          throw new Error("Unable to update contact")
        }
        state.updateContact(contactId, { phoneNumber: phone })
      }
      state.setPendingOrderPhone(phone)
      state.setRightPanelOpen(true)
      state.setRightPanelTab("create")
      state.loadInboxCounts(workspaceId)
    } catch {
      toast.error(t("phoneSaveError"))
    } finally {
      setBusy(false)
    }
  }
  return (
    <span>
      <Button
        className="mx-1 h-6 rounded-full px-2 text-xs"
        onClick={() => {
          const hints = extractChatOrderHints([
            {
              text: messageText,
              senderType: "contact",
              messageType: "incoming",
              createdAt: new Date(),
            },
          ])
          state.setOrderPrefill({
            phone,
            address: hints.addresses[0],
            token: Date.now(),
          })
          state.setRightPanelOpen(true)
          state.setRightPanelTab("create")
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {captureT("captureOrder")}
      </Button>
      <Popover>
        <PopoverTrigger asChild>
          <button
            className="inline rounded border border-blue-300 bg-blue-50 px-1 font-medium text-blue-800 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-100"
            type="button"
          >
            {raw}
          </button>
        </PopoverTrigger>
        <PopoverContent className="flex w-64 flex-col gap-1">
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(phone)
                toast.success(t("phoneCopied"))
              } catch {
                toast.error(t("copyError"))
              }
            }}
            type="button"
            variant="ghost"
          >
            {t("copyPhone")}
          </Button>
          <Button disabled={busy} onClick={createOrder} type="button">
            {t("savePhoneOrder")}
          </Button>
        </PopoverContent>
      </Popover>
    </span>
  )
}
