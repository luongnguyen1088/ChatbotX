"use client"

import type {
  ChannelType,
  CustomFieldType,
} from "@chatbotx.io/database/partials"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { AtSignIcon, PhoneIcon, TextIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useMemo, useState } from "react"
import { useWorkspaceId } from "@/hooks/routing"
import { useChatStore } from "../chat/store/chat-store-provider"
import { ContactCustomFieldManage } from "../custom-fields/contact-custom-field-manage"
import { customFieldIconsMap } from "../custom-fields/provider/custom-field-hook"
import { useCustomFieldStore } from "../custom-fields/provider/custom-field-store-context"
import { InboxIcon } from "../inboxes/components/inbox-icon"
import { InlineContactPhone } from "./components/inline-contact-phone"
import { EditContactField } from "./edit-contact-field"
import type { GetContactResponse } from "./schemas/query"
import type { ContactEditableField } from "./schemas/resource"
import {
  getContactAvatarColor,
  getContactInitials,
  useAvatarUrl,
} from "./utils"

export const ContactDetail = ({
  activeConversationId,
  contact,
  details,
  orderCount = 0,
  totalSpend = 0,
}: {
  activeConversationId: string | null
  details?: React.ReactNode
  orderCount?: number
  totalSpend?: number
  contact: GetContactResponse | null
}) => {
  const t = useTranslations()
  const [expanded, setExpanded] = useState(false)

  const workspaceId = useWorkspaceId()
  const { conversations } = useChatStore((state) => state)
  const avatarUrl = useAvatarUrl(contact)

  const [selectedField, setSelectedField] =
    useState<ContactEditableField | null>(null)

  const { customFields, initialized: initializedCustomFields } =
    useCustomFieldStore((state) => state)

  const [contactFields, setContactFields] = useState<ContactEditableField[]>([])

  const handleCustomFieldDeleted = (customFieldId: string) => {
    setContactFields((previous) =>
      previous.filter((field) => field.key !== customFieldId),
    )
  }

  const handleCustomFieldUpdated = (customFieldId: string, value: string) => {
    setContactFields((previous) =>
      previous.map((field) =>
        field.key === customFieldId ? { ...field, value } : field,
      ),
    )
  }

  const handleChooseCustomField = (customFieldId: string) => {
    const targetCustomField = customFields.find(
      (field) => field.id.toString() === customFieldId,
    )
    if (!targetCustomField) {
      return
    }
    setContactFields([
      ...contactFields,
      {
        key: customFieldId,
        icon: customFieldIconsMap[targetCustomField.type as CustomFieldType],
        label: targetCustomField.name,
        value: "",
        type: targetCustomField.type as CustomFieldType,
      },
    ])
  }

  const customFieldMap = useMemo(() => {
    const map = new Map()
    for (const field of customFields) {
      map.set(field.id, field)
    }
    return map
  }, [customFields])

  useEffect(() => {
    if (activeConversationId && initializedCustomFields) {
      const conversation = conversations.find(
        (item) => item.id === activeConversationId,
      )

      if (conversation?.contact) {
        const tmpContactFields: ContactEditableField[] = [
          {
            key: "email",
            icon: AtSignIcon,
            label: t("fields.email.label"),
            value: conversation.contact.email,
            type: "shortText",
          },
          {
            key: "firstName",
            icon: TextIcon,
            label: t("fields.firstName.label"),
            value: conversation.contact.firstName,
            type: "shortText",
          },
          {
            key: "lastName",
            icon: TextIcon,
            label: t("fields.lastName.label"),
            value: conversation.contact.lastName,
            type: "shortText",
          },
          {
            key: "phoneNumber",
            icon: PhoneIcon,
            label: t("fields.phoneNumber.label"),
            value: conversation.contact.phoneNumber,
            type: "shortText",
          },
        ]

        for (const contactCustomField of contact?.customFields ?? []) {
          const targetCustomField = customFieldMap.get(contactCustomField.id)
          if (targetCustomField) {
            tmpContactFields.push({
              key: contactCustomField.id,
              icon: customFieldIconsMap[
                targetCustomField.type as CustomFieldType
              ],
              label: targetCustomField.name,
              value: contactCustomField.value,
              type: targetCustomField.type as CustomFieldType,
            })
          }
        }

        setContactFields(tmpContactFields)
      } else {
        setContactFields([])
      }
    } else {
      setContactFields([])
    }
  }, [
    activeConversationId,
    conversations,
    initializedCustomFields,
    contact,
    customFieldMap,
    t,
  ])

  return contact ? (
    <div className="flex flex-col">
      <div className="my-2 flex items-center gap-3 rounded-lg border bg-white p-2 dark:bg-zinc-900">
        <Avatar className="size-10">
          <AvatarImage
            alt={contact.firstName ?? ""}
            className="object-cover"
            src={avatarUrl}
          />
          <AvatarFallback
            className={`font-medium text-2xl ${getContactAvatarColor(contact.id)}`}
          >
            {getContactInitials(contact)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-sm">{contact.fullName}</p>
          {conversations.find((item) => item.id === activeConversationId)
            ?.contactInboxes[0]?.channel && (
            <InboxIcon
              channel={
                (conversations.find((item) => item.id === activeConversationId)
                  ?.contactInboxes[0]?.channel as ChannelType) ?? "omnichannel"
              }
              showLabel={false}
              size="small"
            />
          )}
          <InlineContactPhone
            contactId={contact.id}
            key={contact.id}
            phoneNumber={
              conversations.find((item) => item.id === activeConversationId)
                ?.contact?.phoneNumber ?? contact.phoneNumber
            }
            workspaceId={workspaceId}
          />
        </div>
        <Button
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          size="sm"
          variant="ghost"
        >
          {t("inboxUpgrade.details")}
        </Button>
      </div>
      <div className="mb-2 grid grid-cols-2 gap-2 rounded-lg border bg-white p-2 text-xs dark:bg-zinc-900">
        <div className="min-w-0">
          {t("smartSales.orderCount")}
          <strong className="block truncate text-base">{orderCount}</strong>
        </div>
        <div className="min-w-0">
          {t("smartSales.totalSpend")}
          <strong className="block truncate text-base">
            {new Intl.NumberFormat(undefined, {
              style: "currency",
              currency: "VND",
            }).format(totalSpend)}
          </strong>
        </div>
      </div>
      <div className="flex flex-col gap-1 font-medium text-[12px] text-slate-600 dark:text-zinc-300">
        <Button
          aria-expanded={expanded}
          className="justify-start rounded-none border-t p-2 text-xs"
          onClick={() => setExpanded(!expanded)}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("fields.customFields.label")}
        </Button>
        {expanded &&
          contactFields
            .filter((field) => field.key !== "phoneNumber")
            .map((editable) => (
              <div
                className="flex w-full items-center gap-1"
                key={editable.key}
              >
                <div className="flex basis-1/3 flex-wrap items-center gap-1 truncate">
                  <editable.icon className="size-4" />
                  <div className="flex-1 truncate dark:text-gray-400">
                    {editable.label}
                  </div>
                </div>

                <Button
                  className="flex-1 justify-start truncate text-[12px]"
                  onClick={() => setSelectedField(editable)}
                  size="sm"
                  variant="ghost"
                >
                  {editable.value && editable.value.length > 0 ? (
                    <span className="truncate dark:text-white">
                      {editable.value}
                    </span>
                  ) : (
                    <span className="italic">
                      -- {t("actions.clickToEdit")} --
                    </span>
                  )}
                </Button>
              </div>
            ))}
        {expanded && (
          <ContactCustomFieldManage
            disabledIds={contactFields.map((field) => field.key)}
            onChooseCustomField={handleChooseCustomField}
            workspaceId={workspaceId}
          />
        )}
      </div>

      {details}
      <EditContactField
        contactId={contact.id}
        onDeleted={handleCustomFieldDeleted}
        onOpenChange={() => setSelectedField(null)}
        onUpdated={handleCustomFieldUpdated}
        open={Boolean(selectedField)}
        targetField={selectedField}
        workspaceId={workspaceId}
      />
    </div>
  ) : null
}
