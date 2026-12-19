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
  compact = false,
}: {
  compact?: boolean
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

  const select = (
    <Select
      name="inboxId"
      onValueChange={(value) => setValue("inboxId", value)}
      value={inboxId ?? "all"}
    >
      <SelectTrigger
        aria-label={t("fields.inbox.label")}
        className={
          compact
            ? "h-8 w-full min-w-0 border-slate-200/80 bg-slate-50/80 font-medium text-xs dark:border-zinc-700 dark:bg-zinc-800 [&_[data-slot=select-value]]:truncate"
            : "w-full min-w-0 [&_[data-slot=select-value]]:truncate"
        }
        size={compact ? "sm" : "default"}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t("conversationFilters.allPages")}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
  if (compact) {
    return select
  }
  return (
    <FormFieldWrapper<Pick<ConversationFilters, "inboxId">>
      label={showLabel ? t("fields.inbox.label") : undefined}
      name="inboxId"
      required
    >
      {() => select}
    </FormFieldWrapper>
  )
}
