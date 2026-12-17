"use client"

import { FormFieldWrapper } from "@chatbotx.io/ui/components/form/field-wrapper"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { useFormContext, useWatch } from "react-hook-form"
import type { ConversationFilters } from "../chat/store/chat-store"
import { useInboxOptionsByChannel } from "../inboxes/provider/inbox-hook"

export function ConversationInboxFilter({
  showLabel = false,
}: {
  showLabel?: boolean
}) {
  const t = useTranslations()
  const { control, setValue } = useFormContext<ConversationFilters>()
  const channel = useWatch({ control, name: "channel" })
  const inboxId = useWatch({ control, name: "inboxId" })
  const options = useInboxOptionsByChannel(channel)

  useEffect(() => {
    if (
      inboxId &&
      inboxId !== "all" &&
      !options.some((option) => option.value === inboxId)
    ) {
      setValue("inboxId", "all")
    }
  }, [inboxId, options, setValue])

  return (
    <FormFieldWrapper<Pick<ConversationFilters, "inboxId">>
      label={showLabel ? t("fields.inbox.label") : undefined}
      name="inboxId"
      required
    >
      {(field) => (
        <Select
          name="inboxId"
          onValueChange={field.onChange}
          value={field.value ?? "all"}
        >
          <SelectTrigger
            aria-label={t("fields.inbox.label")}
            className="w-full min-w-0 truncate [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("conversationFilters.allPages")}
            </SelectItem>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormFieldWrapper>
  )
}
