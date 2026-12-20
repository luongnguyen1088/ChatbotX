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
import { useFormContext } from "react-hook-form"
import type { ConversationFilters } from "../chat/store/chat-store"
import { useChatStore } from "../chat/store/chat-store-provider"
import { ContactFilterDialog } from "../contacts/components/contact-filter-dialog"
import { useConfiguredInboxTypeOptions } from "../inboxes/provider/inbox-hook"
import { useTagSelectOptions } from "../tags/provider/tag-hook"
import { useContactAssigneeOptions } from "../users/provider/user-hook"
import { ConversationInboxFilter } from "./conversation-inbox-filter"

export function ConversationFilter() {
  const t = useTranslations()
  const wave3a = useTranslations("inboxWave3a")
  const form = useFormContext<ConversationFilters>()
  const tagOptions = useTagSelectOptions()
  const [open, setOpen] = useState(false)
  const { filters } = useChatStore((state) => state)

  const inboxOptions = useConfiguredInboxTypeOptions()

  const hasFilter = Boolean(
    (filters.botCategory && filters.botCategory !== "all") ||
      Boolean(filters.contactTagIds?.length) ||
      Boolean(filters.excludeContactTagIds?.length) ||
      filters.dateFrom ||
      filters.dateTo ||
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
      <PopoverContent className="max-h-[min(80dvh,44rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto border-slate-200 bg-white sm:w-96">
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

          <MultiSelectField
            label={t("fields.tags.label")}
            name="contactTagIds"
            options={tagOptions}
          />
          <fieldset aria-label={wave3a("tagMatchMode")} className="flex gap-2">
            {(["any", "all"] as const).map((mode) => (
              <Button
                aria-pressed={(filters.tagMatchMode ?? "any") === mode}
                key={mode}
                onClick={() => form.setValue("tagMatchMode", mode)}
                size="sm"
                type="button"
                variant={
                  (filters.tagMatchMode ?? "any") === mode
                    ? "default"
                    : "outline"
                }
              >
                {wave3a(mode)}
              </Button>
            ))}
          </fieldset>
          <MultiSelectField
            label={wave3a("excludeTags")}
            name="excludeContactTagIds"
            options={tagOptions}
          />
          <fieldset className="space-y-2">
            <legend className="font-medium text-sm">
              {wave3a("dateRange")}
            </legend>
            <div className="flex flex-wrap gap-2">
              {([1, 7, 30] as const).map((days) => (
                <Button
                  key={days}
                  onClick={() => {
                    const to = new Date()
                    const from = new Date(to)
                    from.setDate(from.getDate() - days + 1)
                    const date = (value: Date) =>
                      `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
                    form.setValue("dateFrom", date(from))
                    form.setValue("dateTo", date(to))
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {wave3a(
                    ({ 1: "today", 7: "days7", 30: "days30" } as const)[days],
                  )}
                </Button>
              ))}
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <label className="min-w-0 text-xs">
                {wave3a("dateFrom")}
                <input
                  className="mt-1 w-full min-w-0 rounded border border-slate-200 p-2"
                  type="date"
                  {...form.register("dateFrom")}
                />
              </label>
              <label className="min-w-0 text-xs">
                {wave3a("dateTo")}
                <input
                  className="mt-1 w-full min-w-0 rounded border border-slate-200 p-2"
                  type="date"
                  {...form.register("dateTo")}
                />
              </label>
            </div>
          </fieldset>
          <ContactFilterDialog />
          <Button
            onClick={() =>
              form.reset({
                channel: "omnichannel",
                inboxId: "all",
                assignedId: "all",
                botCategory: "all",
                kind: "all",
                hasPhone: "all",
                tags: [],
                contactTagIds: [],
                excludeContactTagIds: [],
                tagMatchMode: "any",
                dateFrom: "",
                dateTo: "",
                searchScope: "all",
                keyword: "",
                contactFilter: { operator: "and", conditions: [] },
              })
            }
            type="button"
            variant="outline"
          >
            {wave3a("clearFilters")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
