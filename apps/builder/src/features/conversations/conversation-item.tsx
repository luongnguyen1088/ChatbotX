"use client"

import type { ChannelType } from "@chatbotx.io/database/partials"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { format, isToday } from "date-fns"
import {
  CornerUpLeftIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  PhoneIcon,
  PinIcon,
  StarIcon,
  UsersRoundIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useEffect, useMemo } from "react"
import { toast } from "sonner"
import { PresenceViewers } from "../chat/presence-viewers"
import { useChatStore } from "../chat/store/chat-store-provider"
import {
  getContactAvatarColor,
  getContactInitials,
  useAvatarUrl,
} from "../contacts/utils"
import { InboxIcon } from "../inboxes/components/inbox-icon"
import { getTagColor } from "../tags/utils/tag-colors"
import { readConversationAction } from "./actions/read-conversation.action"
import { InboxNameBadge } from "./inbox-name-badge"
import { messagePreview } from "./message-preview"
import { ReminderPill } from "./reminder-pill"
import type { ListConversationItemResource } from "./schema/resource"

type ConversationItemProps = {
  conversation: ListConversationItemResource
  selectionMode?: boolean
  selected?: boolean
  onSelect: () => void
}

const assignedIcon = (conversation: ListConversationItemResource) => {
  if (conversation.assignedUserId) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Avatar className="size-4 shrink-0">
            <AvatarImage src={conversation.assignedUser?.image ?? ""} />

            <AvatarFallback className="text-[0.5rem]">
              {conversation.assignedUser?.name?.slice(0, 2) ?? " "}
            </AvatarFallback>
          </Avatar>
        </TooltipTrigger>
        <TooltipContent align="center" side="bottom">
          {conversation.assignedUser?.name ||
            conversation.assignedUser?.email ||
            conversation.assignedUserId}
        </TooltipContent>
      </Tooltip>
    )
  }
  if (conversation.assignedInboxTeamId) {
    return (
      <div className="overflow-hidden rounded-full border border-zinc-600 bg-secondary">
        <UsersRoundIcon size={16} strokeWidth={1} />
      </div>
    )
  }
  return
}

export default function ConversationItem({
  conversation,
  onSelect,
  selectionMode = false,
  selected = false,
}: ConversationItemProps) {
  const { activeConversationId, readConversation, loadInboxCounts } =
    useChatStore((state) => state)
  const wave3a = useTranslations("inboxWave3a")
  const wave2 = useTranslations("inboxWave2")
  const last = conversation.messages?.[0]
  const preview = messagePreview(last, wave2)
  const pass2 = useTranslations("inboxPass2")
  const t = useTranslations("inboxUpgrade")
  const unreadCount =
    conversation.unreadCount ??
    (conversation.contactRepliedAt &&
    (!conversation.agentLastReadAt ||
      new Date(conversation.contactRepliedAt) >
        new Date(conversation.agentLastReadAt))
      ? 1
      : 0)
  const awaitingReply =
    conversation.contactRepliedAt &&
    (!conversation.adminRepliedAt ||
      new Date(conversation.contactRepliedAt) >
        new Date(conversation.adminRepliedAt))
  const KindIcon = conversation.sourceId ? MessageCircleIcon : MessageSquareIcon
  const tags = conversation.contact?.tags ?? []
  const isActive = conversation.id === activeConversationId
  const avatarUrl = useAvatarUrl(conversation.contact)

  const contactAvatar = useMemo(
    () => (
      <Avatar className="h-10 w-10">
        <AvatarImage
          alt={conversation.contact?.fullName ?? ""}
          className="object-cover"
          src={avatarUrl}
        />
        <AvatarFallback
          className={`font-medium ${getContactAvatarColor(conversation.contact?.id)}`}
        >
          {getContactInitials(conversation.contact)}
        </AvatarFallback>
      </Avatar>
    ),
    [conversation.contact, avatarUrl],
  )

  const { execute } = useAction(
    readConversationAction.bind(
      null,
      conversation.workspaceId,
      conversation.id,
    ),
    {
      onSuccess: () => {
        readConversation(conversation.id)
        loadInboxCounts(conversation.workspaceId)
      },
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
        }
      },
    },
  )

  // biome-ignore lint/correctness/useExhaustiveDependencies: execute is not a dependency
  useEffect(() => {
    if (isActive && !selectionMode) {
      execute()
    }
  }, [isActive, selectionMode])

  return (
    <div className="relative w-full">
      {selectionMode && (
        <input
          aria-label={pass2("selectConversation", {
            name: conversation.contact?.fullName ?? "",
          })}
          checked={selected}
          className="absolute top-5 left-2 z-10 size-4 accent-blue-600"
          onChange={onSelect}
          type="checkbox"
        />
      )}
      <button
        aria-pressed={selectionMode ? selected : undefined}
        className={cn(
          "flex w-full cursor-pointer items-start gap-2.5 border-slate-100 border-b border-l-[3px] border-l-transparent px-3 py-2.5 text-left transition-colors hover:bg-slate-50/90 dark:border-zinc-800/70 dark:hover:bg-zinc-800/50",
          selectionMode && "pl-8",
          isActive ? "border-l-blue-600 bg-blue-50/75 dark:bg-blue-950/35" : "",
        )}
        onClick={() => onSelect()}
        type="button"
      >
        <div className="relative">
          {contactAvatar}
          <PresenceViewers conversationId={conversation.id} />
          {unreadCount > 0 && (
            <span
              aria-label={t("unreadCount", { count: unreadCount })}
              className="absolute -top-1 -right-1 z-10 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] text-white"
              role="status"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
          <div className="absolute bottom-0 left-0 transform">
            {assignedIcon(conversation)}
          </div>
          <div className="absolute right-0 bottom-0 transform">
            {conversation.contactInboxes?.map((contactInbox) => (
              <InboxIcon
                channel={contactInbox.channel as ChannelType}
                key={contactInbox.id}
                showLabel={false}
                size="small"
              />
            ))}
          </div>
          {conversation.followed && (
            <div className="absolute -top-1 -left-1 z-10 transform">
              <StarIcon className="size-4 fill-yellow-400 text-zinc-500" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 overflow-hidden text-left">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "truncate text-[13px]",
                unreadCount > 0 ? "font-bold" : "font-medium",
              )}
            >
              {conversation.contact?.fullName}
              {conversation.pinnedAt && (
                <PinIcon
                  aria-label={wave3a("pinned")}
                  className="ml-1 inline size-3 shrink-0 text-amber-600"
                />
              )}
            </span>
            <time className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
              {conversation.lastActivityAt
                ? format(
                    new Date(conversation.lastActivityAt),
                    isToday(new Date(conversation.lastActivityAt))
                      ? "HH:mm"
                      : "dd/MM",
                  )
                : ""}
            </time>
          </div>
          <div className="flex items-center gap-1 py-0.5">
            <InboxNameBadge
              channel={conversation.contactInboxes?.[0]?.channel}
              inboxId={conversation.contactInboxes?.[0]?.inboxId}
            />
            <ReminderPill
              at={conversation.reminderAt}
              note={conversation.reminderNote}
            />
          </div>
          <div
            className={cn(
              "flex items-center gap-1 text-xs",
              unreadCount > 0 ? "font-semibold" : "text-muted-foreground",
            )}
          >
            {conversation.messages?.[0]?.messageType === "outgoing" && (
              <CornerUpLeftIcon
                aria-label={t("outgoing")}
                className="size-3 shrink-0 opacity-60"
              />
            )}
            <span className="truncate">{preview}</span>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-1">
            <div className="flex min-w-0 flex-1 gap-1 overflow-hidden">
              {tags.slice(0, 3).map((tag) => (
                <span
                  className="max-w-20 truncate rounded-full px-1.5 text-[10px] leading-4"
                  key={tag.id}
                  style={getTagColor(tag.name, tag.color)}
                >
                  {tag.name}
                </span>
              ))}
              {tags.length > 3 && (
                <span className="text-[10px] text-muted-foreground">
                  +{tags.length - 3}
                </span>
              )}
            </div>
            {(conversation.assignedUserId ||
              conversation.assignedInboxTeamId) && (
              <div
                className="max-w-20 truncate rounded bg-muted px-1 text-[10px]"
                title={
                  conversation.assignedUser?.name ||
                  conversation.assignedUser?.email ||
                  conversation.assignedInboxTeam?.name ||
                  ""
                }
              >
                {conversation.assignedUser?.name ||
                  conversation.assignedUser?.email ||
                  conversation.assignedInboxTeam?.name ||
                  conversation.assignedUserId ||
                  conversation.assignedInboxTeamId}
              </div>
            )}
            {conversation.contact?.phoneNumber && (
              <PhoneIcon
                aria-label={t("with_phone")}
                className="size-3 shrink-0 text-muted-foreground"
              />
            )}
            <KindIcon
              aria-label={t(conversation.sourceId ? "comment" : "message")}
              className={cn(
                "size-3.5 shrink-0",
                unreadCount > 0 || awaitingReply
                  ? "text-amber-500"
                  : "text-slate-400",
              )}
            />
          </div>
        </div>
      </button>
    </div>
  )
}
