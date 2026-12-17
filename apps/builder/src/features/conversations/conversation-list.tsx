"use client"

import {
  assignerFilterTypes,
  channelTypes,
  conversationBotCategories,
} from "@chatbotx.io/database/partials"
import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import { SelectField } from "@chatbotx.io/ui/components/form/select-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import { SearchIcon, UserPlusIcon } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useCallback, useEffect, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { type GridComponents, type ListRange, Virtuoso } from "react-virtuoso"
import { isDeepEqual } from "remeda"
import { useDebouncedCallback } from "use-debounce"
import { TagStoreProvider } from "@/features/tags/provider/tag-store-context"
import type { ConversationFilters } from "../chat/store/chat-store"
import { useChatStore } from "../chat/store/chat-store-provider"
import { CreateContactDialog } from "../contacts/create-contact-dialog"
import { useInboxOptionsByChannel } from "../inboxes/provider/inbox-hook"
import { ConversationFilter } from "./conversation-filter"
import { ConversationInboxFilter } from "./conversation-inbox-filter"
import ConversationItem from "./conversation-item"
import { ConversationQuickRail } from "./conversation-quick-rail"
import type { ListConversationItemResource } from "./schema/resource"

export default function ConversationList({
  workspaceId,
}: {
  workspaceId: string
}) {
  const t = useTranslations()
  const router = useRouter()
  const searchParams = useSearchParams()
  const conversations = useChatStore((state) => state.conversations)
  const loadMoreConversations = useChatStore(
    (state) => state.loadMoreConversations,
  )
  const filters = useChatStore((state) => state.filters)
  const setFilters = useChatStore((state) => state.setFilters)
  const resetState = useChatStore((state) => state.resetState)
  const nextCursorConversation = useChatStore(
    (state) => state.nextCursorConversation,
  )
  const isLoadingConversation = useChatStore(
    (state) => state.isLoadingConversation,
  )
  const setActiveConversationId = useChatStore(
    (state) => state.setActiveConversationId,
  )

  const [showSearchInput, setShowSearchInput] = useState(false)

  // Check if there are more pages to load
  const hasNextPage =
    conversations.length === 0 || nextCursorConversation !== null

  const [page, setPage] = useState(1)
  // biome-ignore lint/correctness/useExhaustiveDependencies: wip
  useEffect(() => {
    loadMoreConversations(workspaceId)
  }, [page])

  // Load more items when reaching the end of the list
  const loadMoreItems = useCallback(() => {
    if (!isLoadingConversation && hasNextPage) {
      setPage((prev) => prev + 1)
    }
  }, [isLoadingConversation, hasNextPage])

  const handleChange = useDebouncedCallback(() => {
    resetState()
    loadMoreConversations(workspaceId)
  }, 300)

  const form = useForm<ConversationFilters>({
    defaultValues: {
      kind: "all",
      hasPhone: "all",
      keyword: "",
      inboxId: "all",
      botCategory: conversationBotCategories.enum.all,
      channel: channelTypes.enum.omnichannel,
      assignedId: assignerFilterTypes.enum.all,
      tags: [],
      contactFilter: {
        operator: "and",
        conditions: [],
      },
    },
  })

  const syncingFromStoreRef = useRef(false)
  const inboxOptions = useInboxOptionsByChannel()
  useEffect(() => {
    if (
      Object.keys(filters).length &&
      !isDeepEqual(form.getValues(), filters)
    ) {
      syncingFromStoreRef.current = true
      try {
        form.reset(filters)
      } finally {
        syncingFromStoreRef.current = false
      }
    }
  }, [filters, form])

  useEffect(() => {
    const subscription = form.watch((values) => {
      if (syncingFromStoreRef.current || isDeepEqual(values, filters)) {
        return
      }
      setFilters(values as ConversationFilters)
      handleChange()
    })
    return () => subscription.unsubscribe()
  }, [filters, form, handleChange, setFilters])

  const itemContent = useCallback(
    (_: number, item: ListConversationItemResource) => (
      <ConversationItem
        conversation={item}
        onSelect={() => {
          const params = new URLSearchParams(searchParams.toString())
          params.set("conversationId", item.id.toString())
          router.replace(`?${params.toString()}`)
          setActiveConversationId(item.id)
        }}
      />
    ),
    [router, searchParams, setActiveConversationId],
  )
  const rangeChanged = useCallback(
    ({ endIndex }: ListRange) => {
      if (endIndex >= conversations.length - 5) {
        loadMoreItems()
      }
    },
    [conversations.length, loadMoreItems],
  )

  return (
    <Form {...form}>
      <form className="flex h-full min-w-0 flex-col">
        <ConversationQuickRail compact />
        <div className="mb-2 flex min-w-0 flex-wrap items-center gap-1">
          <div className="min-w-0 flex-1 basis-20">
            <SelectField
              name="botCategory"
              options={[
                {
                  label: t("conversationFilters.all"),
                  value: conversationBotCategories.enum.all,
                },
                {
                  label: t("conversationFilters.human"),
                  value: conversationBotCategories.enum.human,
                },
                {
                  label: t("conversationFilters.bot"),
                  value: conversationBotCategories.enum.bot,
                },
              ]}
            />
          </div>

          <Button
            className="px-2"
            onClick={() => {
              setShowSearchInput(!showSearchInput)
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <SearchIcon className={filters.keyword ? "text-primary" : ""} />
          </Button>

          <CreateContactDialog
            trigger={
              <Button className="px-2" size="sm" variant="outline">
                <UserPlusIcon />
              </Button>
            }
            workspaceId={workspaceId}
          />

          <TagStoreProvider workspaceId={workspaceId}>
            <ConversationFilter />
          </TagStoreProvider>
        </div>

        {inboxOptions.length > 0 && (
          <div className="mb-2 min-w-0">
            <ConversationInboxFilter />
          </div>
        )}

        <div className="min-w-0 flex-1">
          {showSearchInput && (
            <InputField
              className="mb-2"
              name="keyword"
              placeholder={t("actions.search")}
              {...{
                onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                  }
                },
              }}
            />
          )}
          <Virtuoso
            components={CONVERSATION_VIRTUOSO_COMPONENTS}
            data={conversations}
            itemContent={itemContent}
            rangeChanged={rangeChanged}
          />
        </div>
      </form>
    </Form>
  )
}

const ConversationListFooter: GridComponents["Footer"] = () => {
  const isLoadingConversation = useChatStore(
    (state) => state.isLoadingConversation,
  )

  return isLoadingConversation ? (
    <div className="flex items-center space-x-2 px-3 py-2">
      <Skeleton className="h-12 w-12 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-full" />
      </div>
    </div>
  ) : null
}

const ConversationListList: GridComponents["List"] = ({
  children,
  ...props
}) => (
  <div {...props} className="virtuoso-item-list flex flex-col gap-1">
    {children}
  </div>
)

const CONVERSATION_VIRTUOSO_COMPONENTS = {
  List: ConversationListList,
  Footer: ConversationListFooter,
}
