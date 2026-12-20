"use client"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@chatbotx.io/ui/components/ui/accordion"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@chatbotx.io/ui/components/ui/tabs"
import { useTranslations } from "next-intl"
import { useEffect, useMemo, useState } from "react"
import { client } from "@/lib/orpc/orpc"
import { useChatStore } from "../chat/store/chat-store-provider"
import { ContactNotesManage } from "../contact-notes/contact-notes-manage"
import type { ContactOnSequenceWithRelations } from "../contact-sequences/schema"
import UpdateContactSequenceField from "../contact-sequences/update-contact-sequence-field"
import { DuplicatePhoneAlert } from "../conversations/components/duplicate-phone-alert"
import { InboxOrdersPanel } from "../inbox-orders/components/orders-panel"
import { SourceAttributionCard } from "../messages/components/source-attribution-card"
import { SequenceStoreProvider } from "../sequences/provider/sequence-store-context"
import type { TagResource } from "../tags/schema/resource"
import UpdateContactTagField from "./components/update-contact-tag-field"
import { ContactDetail } from "./contact-detail"
import type { GetContactResponse } from "./schemas/query"

type AccordionModule = {
  readonly keyName: string
  readonly content: React.ReactNode
}

export const ContactInboxPanel = ({
  workspaceId,
  activeConversationId,
}: {
  workspaceId: string
  activeConversationId: string | null
}) => {
  const t = useTranslations()

  const { conversations, updateContact, rightPanelTab, setRightPanelTab } =
    useChatStore((state) => state)

  const storeContact = useMemo(
    () =>
      conversations.find((c) => c.id === activeConversationId)?.contact ?? null,
    [conversations, activeConversationId],
  )

  const [contactDataState, setContactData] =
    useState<GetContactResponse | null>(null)

  useEffect(() => {
    const contactId = storeContact?.id

    if (!activeConversationId) {
      setContactData(null)
      return
    }

    if (!contactId) {
      setContactData(null)
      return
    }

    let live = true
    setContactData(null)
    client.contactsAPIs
      .getContactAuthenticatedAPI({ workspaceId, contactId })
      .then((data) => {
        if (live) {
          setContactData(data)
        }
      })
      .catch(() => {
        if (live) {
          setContactData(null)
        }
      })
    return () => {
      live = false
    }
  }, [activeConversationId, storeContact?.id, workspaceId])

  const contactData = useMemo(() => {
    if (!contactDataState || contactDataState.id !== storeContact?.id) {
      return null
    }
    return contactDataState.id === storeContact?.id && storeContact.tags
      ? { ...contactDataState, tags: storeContact.tags }
      : contactDataState
  }, [contactDataState, storeContact?.id, storeContact?.tags])

  const accordionModules: AccordionModule[] = useMemo(() => {
    if (!contactData) {
      return []
    }

    return [
      {
        keyName: t("fields.tags.label"),
        content: (
          <UpdateContactTagField
            contact={contactData}
            onSuccess={(updatedTags: TagResource[]) => {
              setContactData({ ...contactData, tags: updatedTags })
              updateContact(contactData.id, { tags: updatedTags })
            }}
            tags={contactData.tags}
            workspaceId={workspaceId}
          />
        ),
      },
      {
        keyName: t("sequences.title"),
        content: (
          <SequenceStoreProvider
            autoInitialize={true}
            workspaceId={workspaceId}
          >
            <UpdateContactSequenceField
              contact={contactData}
              onSuccess={(updatedSequences) => {
                setContactData({
                  ...contactData,
                  contactsOnSequences:
                    updatedSequences as ContactOnSequenceWithRelations[],
                })
              }}
              sequences={
                contactData.contactsOnSequences as ContactOnSequenceWithRelations[]
              }
            />
          </SequenceStoreProvider>
        ),
      },
    ]
  }, [contactData, workspaceId, t, updateContact])

  if (!storeContact) {
    return null
  }

  const information = ({
    orderCount,
    totalSpend,
  }: {
    orderCount: number
    totalSpend: number
  }) => (
    <div className="flex w-full flex-col gap-2">
      <DuplicatePhoneAlert
        conversationId={activeConversationId}
        phoneNumber={storeContact.phoneNumber}
        workspaceId={workspaceId}
      />
      <SourceAttributionCard
        conversation={conversations.find((c) => c.id === activeConversationId)}
      />
      <ContactDetail
        activeConversationId={activeConversationId}
        contact={contactData}
        details={
          <Accordion className="w-full" collapsible type="single">
            {accordionModules.map((module, index) => (
              <AccordionItem
                className="transition-all hover:data-[state=open]:rounded-none"
                key={module.keyName}
                value={module.keyName}
              >
                <AccordionTrigger
                  className={`rounded-none p-2 transition-all ${index === 0 ? "border-t" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    {module.keyName}
                  </div>
                </AccordionTrigger>
                <AccordionContent>{module.content}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        }
        orderCount={orderCount}
        totalSpend={totalSpend}
      />

      <ContactNotesManage
        contactNotes={contactData?.contactNotes ?? []}
        onNotesChange={(contactNotes) =>
          setContactData((previous) =>
            previous ? { ...previous, contactNotes } : previous,
          )
        }
      />
    </div>
  )
  if (!(contactData && contactData.id === storeContact.id)) {
    return (
      <Tabs
        className="flex h-full min-h-0 flex-col gap-0"
        onValueChange={(value) =>
          setRightPanelTab(value as "information" | "orders" | "create")
        }
        value={rightPanelTab}
      >
        <TabsList className="sticky top-0 z-10 h-11 w-full min-w-0 shrink-0 gap-1 overflow-x-auto rounded-none border-slate-200/80 border-b bg-white px-2 shadow-none dark:border-zinc-800 dark:bg-zinc-900 [&>div]:h-full [&>div]:w-full [&>div]:min-w-0 [&>div]:items-center [&>div]:gap-1">
          {(
            [
              ["information", "informationTab"],
              ["orders", "ordersTab"],
              ["create", "createTab"],
            ] as const
          ).map(([value, label]) => (
            <TabsTrigger
              className="min-w-0 flex-1 truncate rounded-lg border-b-0 px-1.5 py-1.5 font-medium text-xs data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:shadow-none dark:data-[state=active]:bg-blue-950/60 dark:data-[state=active]:text-blue-300"
              key={value}
              value={value}
            >
              {t(`smartSales.${label}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {["information", "orders", "create"].map((value) => (
          <TabsContent
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3"
            key={value}
            value={value}
          >
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </TabsContent>
        ))}
      </Tabs>
    )
  }
  return (
    <InboxOrdersPanel
      contact={contactData}
      conversationId={activeConversationId}
      information={information}
      key={`${workspaceId}:${contactData.id}:${activeConversationId}`}
      onContactRefresh={() => {
        client.contactsAPIs
          .getContactAuthenticatedAPI({
            workspaceId,
            contactId: contactData.id,
          })
          .then((data) => {
            setContactData((previous) =>
              previous?.id === data.id ? data : previous,
            )
            updateContact(data.id, data)
          })
          .catch(() => {
            /* The saved order remains available if refreshing contact fails. */
          })
      }}
      workspaceId={workspaceId}
    />
  )
}
