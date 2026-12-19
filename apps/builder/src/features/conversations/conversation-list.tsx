"use client"

import {
  assignerFilterTypes,
  channelTypes,
  conversationBotCategories,
} from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import {
  CheckSquareIcon,
  InboxIcon,
  SearchIcon,
  UserPlusIcon,
  XIcon,
} from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useCallback, useEffect, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { type GridComponents, type ListRange, Virtuoso } from "react-virtuoso"
import { isDeepEqual } from "remeda"
import { useDebouncedCallback } from "use-debounce"
import { useTagStore } from "@/features/tags/provider/tag-store-context"
import { getTagColor } from "@/features/tags/utils/tag-colors"
import type { ConversationFilters } from "../chat/store/chat-store"
import { useChatStore } from "../chat/store/chat-store-provider"
import { CreateContactDialog } from "../contacts/create-contact-dialog"
import { useInboxOptionsByChannel } from "../inboxes/provider/inbox-hook"
import { BulkConversationBar } from "./bulk-conversation-bar"
import { ConversationFilter } from "./conversation-filter"
import { ConversationInboxFilter } from "./conversation-inbox-filter"
import ConversationItem from "./conversation-item"
import {
  ConversationQuickRail,
  InboxUtilityActions,
} from "./conversation-quick-rail"
import { MarkAllReadMenu } from "./mark-all-read-menu"
import type { ListConversationItemResource } from "./schema/resource"
import { SearchScope } from "./search-scope"
import { StarterPresetsBanner } from "./starter-presets"

export default function ConversationList({
  workspaceId,
}: {
  workspaceId: string
}) {
  const t = useTranslations()
  const [searchFocused, setSearchFocused] = useState(false)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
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

  const tags = useTagStore((state) => state.tags)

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
      searchScope: "all",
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
    if (!isDeepEqual(form.getValues(), filters)) {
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
    })
    return () => subscription.unsubscribe()
  }, [filters, form, setFilters])

  const previousFilters = useRef(filters)
  useEffect(() => {
    if (!isDeepEqual(previousFilters.current, filters)) {
      previousFilters.current = filters
      handleChange()
    }
  }, [filters, handleChange])

  const hasFilters = Object.entries(filters).some(([key, value]) => {
    if (key === "contactFilter") {
      return !!filters.contactFilter?.conditions.length
    }
    if (Array.isArray(value)) {
      return value.length > 0
    }
    return !!value && value !== "all" && value !== "omnichannel"
  })

  const itemContent = useCallback(
    (_: number, item: ListConversationItemResource) => (
      <ConversationItem
        conversation={item}
        onSelect={() => {
          if (selectionMode) {
            setSelected((ids) => {
              if (ids.includes(item.id)) {
                return ids.filter((id) => id !== item.id)
              }
              return ids.length < 100 ? [...ids, item.id] : ids
            })
            return
          }
          const params = new URLSearchParams(searchParams.toString())
          params.set("conversationId", item.id.toString())
          router.replace(`?${params.toString()}`)
          setActiveConversationId(item.id)
        }}
        selected={selected.includes(item.id)}
        selectionMode={selectionMode}
      />
    ),
    [router, searchParams, setActiveConversationId, selectionMode, selected],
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
      <form
        className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="min-w-0 shrink-0 space-y-2 overflow-hidden border-slate-200/80 border-b bg-white px-3 pt-2.5 pb-2 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {inboxOptions.length > 0 ? (
                <ConversationInboxFilter compact />
              ) : (
                <h2 className="font-semibold text-slate-900 text-sm dark:text-zinc-100">
                  {t("inboxUpgrade.inboxTitle")}
                </h2>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                aria-label={t("inboxPass2.bulkSelect")}
                aria-pressed={selectionMode}
                onClick={() => {
                  setSelectionMode(!selectionMode)
                  setSelected([])
                }}
                size="icon"
                type="button"
                variant="ghost"
              >
                <CheckSquareIcon className="size-4" />
              </Button>
              <MarkAllReadMenu
                inboxName={
                  inboxOptions.find(
                    (option) => option.value === filters.inboxId,
                  )?.label
                }
                workspaceId={workspaceId}
              />
              <InboxUtilityActions workspaceId={workspaceId} />
              <CreateContactDialog
                trigger={
                  <Button
                    aria-label={t("actions.createFeature", {
                      feature: t("fields.contact.label"),
                    })}
                    className="size-7 rounded-lg"
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <UserPlusIcon className="size-4" />
                  </Button>
                }
                workspaceId={workspaceId}
              />
              <ConversationFilter />
            </div>
          </div>
          <div className="relative shrink-0">
            <SearchIcon className="absolute top-2 left-2 size-4 text-muted-foreground" />
            <Input
              aria-label={t("inboxUpgrade.searchPlaceholder")}
              className="h-8 rounded-lg border border-transparent bg-slate-100/90 pr-7 pl-8 text-xs focus-visible:border-blue-500/80 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-blue-500/15 dark:bg-zinc-800/80"
              data-inbox-search="true"
              placeholder={t("inboxUpgrade.searchPlaceholder")}
              {...form.register("keyword")}
              onBlur={(event) => {
                form.register("keyword").onBlur(event)
                setSearchFocused(false)
              }}
              onFocus={() => setSearchFocused(true)}
            />
            {filters.keyword && (
              <Button
                aria-label={t("inboxUpgrade.clearSearch")}
                className="absolute top-0 right-0 size-8"
                onClick={() => form.setValue("keyword", "")}
                size="icon"
                type="button"
                variant="ghost"
              >
                <XIcon className="size-4" />
              </Button>
            )}
          </div>
          <SearchScope visible={searchFocused || !!filters.keyword} />
          <StarterPresetsBanner workspaceId={workspaceId} />
          <ConversationQuickRail workspaceId={workspaceId} />
          {tags.length > 0 && (
            <fieldset
              aria-label={t("inboxUpgrade.tagFilters")}
              className="flex shrink-0 gap-1 overflow-x-auto"
            >
              {[...tags]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((tag) => (
                  <button
                    aria-pressed={!!filters.contactTagIds?.includes(tag.id)}
                    className="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] aria-pressed:ring-2 aria-pressed:ring-blue-600"
                    key={tag.id}
                    onClick={() =>
                      setFilters({
                        ...filters,
                        contactTagIds: filters.contactTagIds?.includes(tag.id)
                          ? filters.contactTagIds.filter((id) => id !== tag.id)
                          : [...(filters.contactTagIds ?? []), tag.id],
                      })
                    }
                    style={getTagColor(tag.name, tag.color)}
                    type="button"
                  >
                    {tag.name}
                  </button>
                ))}
            </fieldset>
          )}
          {hasFilters && (
            <div className="flex shrink-0 items-center justify-between rounded-md bg-blue-50/80 px-2.5 py-1 text-[11px] text-blue-700 dark:bg-blue-950/50 dark:text-blue-200">
              <span>{t("inboxUpgrade.filtersActive")}</span>
              <Button
                className="h-5 px-1 text-[11px]"
                onClick={() => setFilters({})}
                type="button"
                variant="ghost"
              >
                {t("inboxUpgrade.resetFilters")}
              </Button>
            </div>
          )}
        </div>
        {selectionMode && (
          <BulkConversationBar
            onExit={() => {
              setSelectionMode(false)
              setSelected([])
            }}
            onSelectAll={() =>
              setSelected(conversations.slice(0, 100).map((item) => item.id))
            }
            selected={selected}
            workspaceId={workspaceId}
          />
        )}
        <div className="min-h-0 min-w-0 flex-1">
          {!isLoadingConversation && conversations.length === 0 ? (
            <div
              aria-live="polite"
              className="flex h-full flex-col items-center justify-center px-6 text-center"
            >
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <InboxIcon className="size-6" />
              </div>
              <h3 className="font-semibold text-sm">
                {t("inboxUpgrade.emptyTitle")}
              </h3>
              <p className="mt-1 max-w-64 text-muted-foreground text-xs">
                {t("inboxUpgrade.emptyDescription")}
              </p>
              {hasFilters && (
                <Button
                  className="mt-3 h-7 text-xs"
                  onClick={() => setFilters({})}
                  type="button"
                  variant="outline"
                >
                  {t("inboxUpgrade.resetFilters")}
                </Button>
              )}
            </div>
          ) : (
            <Virtuoso
              components={CONVERSATION_VIRTUOSO_COMPONENTS}
              data={conversations}
              itemContent={itemContent}
              rangeChanged={rangeChanged}
            />
          )}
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
  <div {...props} className="virtuoso-item-list flex flex-col">
    {children}
  </div>
)

const CONVERSATION_VIRTUOSO_COMPONENTS = {
  List: ConversationListList,
  Footer: ConversationListFooter,
}
