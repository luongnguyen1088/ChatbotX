"use client"

import { interpolateSavedReply } from "@chatbotx.io/business/inbox-helpers"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { SendIcon } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { useInboxOptionsByChannel } from "@/features/inboxes/provider/inbox-hook"
import { authClient } from "@/lib/auth/auth-client"
import { useSavedReplyStore } from "./provider/saved-reply-store-context"
import type { SavedReplyResource } from "./schema/resource"

type SavedReplySlashPopoverProps = {
  openRequest?: number
  inputValue: string
  onSelect: (
    text: string,
    attachments?: SavedReplyResource["attachments"],
  ) => void
  onQuickSend?: (
    text: string,
    attachments: SavedReplyResource["attachments"],
  ) => void
  children: ReactNode
}

export const QuickRepliesPopover = ({
  openRequest = 0,
  inputValue,
  onSelect,
  onQuickSend,
  children,
}: SavedReplySlashPopoverProps) => {
  const t = useTranslations()
  const session = authClient.useSession()
  const inboxes = useInboxOptionsByChannel()
  const conversation = useChatStore((s) =>
    s.conversations.find((c) => c.id === s.activeConversationId),
  )
  const [manualOpen, setManualOpen] = useState(false)
  const [category, setCategory] = useState<string | null>(null)
  const preview = useCallback(
    (reply: SavedReplyResource) =>
      interpolateSavedReply(reply.text, {
        customerName: conversation?.contact?.fullName,
        customerPhone: conversation?.contact?.phoneNumber,
        agentName: session.data?.user.name,
        pageName: inboxes.find(
          (inbox) => inbox.value === conversation?.contactInboxes[0]?.inboxId,
        )?.label,
      }),
    [conversation, session.data?.user.name, inboxes],
  )
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const {
    savedReplies,
    isLoading: isLoadingSavedReplies,
    getAllSavedReplies,
  } = useSavedReplyStore((state) => state)

  const normalizedContent = (inputValue ?? "").trimStart()
  const slash = normalizedContent.startsWith("/")
  const shouldShow = slash || manualOpen
  const keyword = slash ? normalizedContent.slice(1).trim().toLowerCase() : ""

  const filteredSavedReplies = useMemo(() => {
    if (!keyword) {
      return savedReplies.filter(
        (reply) => !category || reply.category === category,
      )
    }

    return savedReplies.filter((reply) => {
      const shortcut = reply.shortcut.toLowerCase()
      const text = reply.text.toLowerCase()
      return (
        (!category || reply.category === category) &&
        (shortcut.includes(keyword) || text.includes(keyword))
      )
    })
  }, [keyword, savedReplies, category])

  useEffect(() => {
    if (openRequest) {
      setManualOpen(true)
      setOpen(true)
      getAllSavedReplies()
    }
  }, [openRequest, getAllSavedReplies])

  useEffect(() => {
    if (!shouldShow) {
      setOpen(false)
      setManualOpen(false)
      setActiveIndex(0)
      return
    }

    setOpen(true)
    getAllSavedReplies()
  }, [shouldShow, getAllSavedReplies])

  useEffect(() => {
    if (filteredSavedReplies.length === 0) {
      setActiveIndex(0)
      return
    }

    if (activeIndex >= filteredSavedReplies.length) {
      setActiveIndex(0)
    }
  }, [activeIndex, filteredSavedReplies.length])

  useEffect(() => {
    if (!(open && shouldShow) || filteredSavedReplies.length === 0) {
      return
    }

    const activeOption = optionRefs.current.at(activeIndex)
    activeOption?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    })
  }, [activeIndex, filteredSavedReplies.length, open, shouldShow])

  const onKeyDownCapture = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!(open && shouldShow)) {
        return
      }

      if (event.nativeEvent.isComposing || event.key === "Process") {
        return
      }

      if (filteredSavedReplies.length > 0) {
        if (event.key === "ArrowDown") {
          event.preventDefault()
          event.stopPropagation()
          setActiveIndex((prev) => (prev + 1) % filteredSavedReplies.length)
          return
        }

        if (event.key === "ArrowUp") {
          event.preventDefault()
          event.stopPropagation()
          setActiveIndex(
            (prev) =>
              (prev - 1 + filteredSavedReplies.length) %
              filteredSavedReplies.length,
          )
          return
        }

        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault()
          event.stopPropagation()
          onSelect(
            preview(filteredSavedReplies[activeIndex]),
            filteredSavedReplies[activeIndex].attachments,
          )
          setOpen(false)
          setManualOpen(false)
          setActiveIndex(0)
          return
        }
      }

      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        setManualOpen(false)
      }
    },
    [activeIndex, filteredSavedReplies, onSelect, open, shouldShow, preview],
  )

  return (
    <div onKeyDownCapture={onKeyDownCapture}>
      <Popover
        onOpenChange={(value) => {
          setOpen(value)
          if (!value) {
            setManualOpen(false)
          }
        }}
        open={open && shouldShow}
      >
        <PopoverTrigger asChild>{children}</PopoverTrigger>
        <PopoverContent
          align="start"
          className="max-h-80 w-[min(25rem,calc(100vw-2rem))] overflow-y-auto p-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
          }}
          side="top"
        >
          <div className="flex flex-wrap gap-1 p-2">
            {[
              ...new Set(
                savedReplies.flatMap((reply) =>
                  reply.category ? [reply.category] : [],
                ),
              ),
            ].map((name) => (
              <Button
                aria-pressed={category === name}
                key={name}
                onClick={() => setCategory(category === name ? null : name)}
                size="sm"
                type="button"
                variant={category === name ? "secondary" : "outline"}
              >
                {name}
              </Button>
            ))}
          </div>
          {isLoadingSavedReplies ? (
            <div className="px-2 py-3 text-muted-foreground text-sm">
              {t("messages.loadingData")}
            </div>
          ) : null}

          {!isLoadingSavedReplies && filteredSavedReplies.length === 0 ? (
            <div className="px-2 py-3 text-muted-foreground text-sm">
              {t("messages.noDataAvailable")}
            </div>
          ) : null}

          {isLoadingSavedReplies
            ? null
            : filteredSavedReplies.map((reply, index) => (
                <div
                  className="flex min-w-0 items-center border-b"
                  key={reply.id}
                >
                  <Button
                    className={`flex h-auto min-w-0 flex-1 flex-col items-start justify-between gap-3 rounded-none border-b px-4 py-3 text-left hover:bg-accent ${
                      index === activeIndex ? "bg-accent" : "hover:bg-accent"
                    }`}
                    key={reply.id}
                    onClick={() => {
                      onSelect(preview(reply), reply.attachments)
                      setOpen(false)
                      setManualOpen(false)
                      setActiveIndex(0)
                    }}
                    ref={(element) => {
                      optionRefs.current[index] = element
                    }}
                    type="button"
                    variant="ghost"
                  >
                    <p className="truncate font-semibold text-sm">
                      {reply.shortcut}
                    </p>
                    <p className="wrap-break-word line-clamp-2 whitespace-normal text-muted-foreground text-xs">
                      {preview(reply)}
                    </p>
                    <span className="flex gap-1">
                      {reply.attachments?.map((attachment) => (
                        <Image
                          alt={attachment.name ?? t("inboxPass2.images")}
                          className="size-7 rounded object-cover"
                          height={28}
                          key={attachment.url}
                          src={attachment.url}
                          unoptimized
                          width={28}
                        />
                      ))}
                    </span>
                  </Button>
                  {onQuickSend && (
                    <Button
                      aria-label={t("inboxPass2.sendNow")}
                      onClick={() => {
                        onQuickSend(preview(reply), reply.attachments)
                        setOpen(false)
                        setManualOpen(false)
                      }}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <SendIcon className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
        </PopoverContent>
      </Popover>
    </div>
  )
}
