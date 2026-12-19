"use client"

import {
  assignerFilterTypes,
  conversationStatuses,
} from "@chatbotx.io/database/partials"
import { ComboboxField } from "@chatbotx.io/ui/components/form/combobox-field"
import { MultiSelectField } from "@chatbotx.io/ui/components/form/multi-select-field"
import { SelectField } from "@chatbotx.io/ui/components/form/select-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import {
  ArchiveIcon,
  CornerUpLeftIcon,
  FilterIcon,
  MailIcon,
  StarIcon,
  UserLockIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useChatStore } from "../chat/store/chat-store-provider"
import { ContactFilterDialog } from "../contacts/components/contact-filter-dialog"
import { useConfiguredInboxTypeOptions } from "../inboxes/provider/inbox-hook"
import { useContactAssigneeOptions } from "../users/provider/user-hook"
import { ConversationInboxFilter } from "./conversation-inbox-filter"

export function ConversationFilter() {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  const { filters } = useChatStore((state) => state)

  const inboxOptions = useConfiguredInboxTypeOptions()

  const hasFilter = Boolean(
    (filters.botCategory && filters.botCategory !== "all") ||
      Boolean(filters.contactTagIds?.length) ||
      (filters.inboxId && filters.inboxId !== "all") ||
      (filters.channel && filters.channel !== "omnichannel") ||
      (filters.assignedId &&
        filters.assignedId !== assignerFilterTypes.enum.all) ||
      filters.status ||
      filters.tags?.length ||
      (filters.kind && filters.kind !== "all") ||
      (filters.hasPhone && filters.hasPhone !== "all"),
  )
  const contactAssigneeOptions = useContactAssigneeOptions({
    includeAll: true,
    includeUnassigned: true,
  })

  const conversationStatusOptions = [
    {
      label: t("condition.fields.noAdminReply"),
      value: conversationStatuses.enum.noAdminReply,
      icon: CornerUpLeftIcon,
    },
    {
      label: t("condition.fields.unread"),
      value: conversationStatuses.enum.unread,
      icon: MailIcon,
    },
    {
      label: t("condition.fields.followUp"),
      value: conversationStatuses.enum.followUp,
      icon: StarIcon,
    },
    {
      label: t("condition.fields.archived"),
      value: conversationStatuses.enum.archived,
      icon: ArchiveIcon,
    },
    {
      label: t("condition.fields.blocked"),
      value: conversationStatuses.enum.blocked,
      icon: UserLockIcon,
    },
  ]

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={t("inboxUpgrade.quickFilters")}
          className="relative size-7 rounded-lg"
          size="icon"
          type="button"
          variant="ghost"
        >
          {hasFilter && (
            <span className="absolute top-1 right-1 size-1.5 rounded-full bg-blue-600" />
          )}
          <FilterIcon className={hasFilter ? "text-primary" : ""} />
        </Button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="flex flex-col gap-4">
          <SelectField
            name="botCategory"
            options={(["all", "human", "bot"] as const).map((value) => ({
              value,
              label: t(`conversationFilters.${value}`),
            }))}
          />
          <SelectField
            label={t("fields.channel.label")}
            name="channel"
            options={inboxOptions}
            required
          />

          <ConversationInboxFilter showLabel />
          <SelectField
            label={t("inboxUpgrade.kind")}
            name="kind"
            options={["all", "message", "comment"].map((value) => ({
              value,
              label: t(
                `inboxUpgrade.${value as "all" | "message" | "comment"}`,
              ),
            }))}
          />
          <SelectField
            label={t("inboxUpgrade.phone")}
            name="hasPhone"
            options={["all", "with_phone", "without_phone"].map((value) => ({
              value,
              label: t(
                `inboxUpgrade.${value as "all" | "with_phone" | "without_phone"}`,
              ),
            }))}
          />

          <ComboboxField
            label={t("fields.assignedId.label")}
            name="assignedId"
            options={[
              { value: "mine", label: t("inboxUpgrade.mine") },
              ...contactAssigneeOptions.map((option) =>
                option.value === "unassigned"
                  ? { ...option, label: t("inboxUpgrade.unassigned") }
                  : option,
              ),
            ]}
            required
          />

          <MultiSelectField
            label={t("fields.tags.label")}
            name="tags"
            options={conversationStatusOptions}
            placeholder={`${t("condition.fields.unread")}, ${t("condition.fields.followUp")}, ... `}
            required
          />

          <ContactFilterDialog />
        </div>
      </PopoverContent>
    </Popover>
  )
}
