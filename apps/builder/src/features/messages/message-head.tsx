"use client"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import {
  BotIcon,
  MailIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PhoneIcon,
  PinIcon,
  StarIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { toast } from "sonner"
import { useWorkspaceId } from "@/hooks/routing"
import { PresenceViewers } from "../chat/presence-viewers"
import { useChatStore } from "../chat/store/chat-store-provider"
import { getContactInitials, useAvatarUrl } from "../contacts/utils"
import { disableBotAction } from "../conversations/actions/disable-bot.action"
import { enableBotAction } from "../conversations/actions/enable-bot.action"
import { followConversationAction } from "../conversations/actions/follow-conversation.action"
import { pinConversationAction } from "../conversations/actions/pin-conversation.action"
import { unfollowConversationAction } from "../conversations/actions/unfollow-conversation.action"
import { unreadConversationAction } from "../conversations/actions/unread-conversation.action"
import { UpdateConversationAssignee } from "../conversations/components/update-conversation-assignee"
import { ConversationAction } from "../conversations/conversation-action"
import { InboxNameBadge } from "../conversations/inbox-name-badge"
import {
  BOT_DISABLE_DURATION_MS,
  isConversationActive,
} from "../conversations/utils/bot-state"
import { ConversationReminder } from "./components/conversation-reminder"

export default function MessageHead() {
  const t = useTranslations()
  const workspaceId = useWorkspaceId()

  const {
    isRightPanelOpen,
    toggleRightPanel,
    loadInboxCounts,
    conversations,
    activeConversationId,
    setAssignee,
    updateConversation,
  } = useChatStore((state) => state)

  const activeConversation = conversations.find(
    (c) => c.id === activeConversationId,
  )

  const avatarUrl = useAvatarUrl(activeConversation?.contact)

  const { execute: enableBot, isExecuting: isEnablingBot } = useAction(
    enableBotAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        if (activeConversation) {
          updateConversation(activeConversation.id, {
            botEnabled: true,
            botResumeAt: null,
          })
        }
      },
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
        }
      },
    },
  )

  const actionError = ({ error }: { error: { serverError?: string } }) => {
    if (error.serverError) {
      toast.error(error.serverError)
    }
  }
  const { execute: togglePin, isExecuting: isPinning } = useAction(
    pinConversationAction.bind(null, workspaceId),
    {
      onSuccess: ({ data, input }) => {
        if (activeConversationId) {
          updateConversation(input.conversationId, {
            pinnedAt: data?.pinnedAt ?? (input.pinned ? new Date() : null),
          })
        }
        loadInboxCounts(workspaceId)
      },
      onError: actionError,
    },
  )
  const { execute: markUnread, isExecuting: isMarkingUnread } = useAction(
    unreadConversationAction.bind(
      null,
      workspaceId,
      activeConversationId ?? "",
    ),
    {
      onSuccess: ({ data }) => {
        updateConversation(activeConversationId ?? "", {
          agentLastReadAt: data?.agentLastReadAt ?? null,
          unreadCount: 1,
        })
        loadInboxCounts(workspaceId)
      },
      onError: actionError,
    },
  )
  const { execute: follow, isExecuting: isFollowing } = useAction(
    followConversationAction.bind(
      null,
      workspaceId,
      activeConversationId ?? "",
    ),
    {
      onSuccess: () => {
        if (activeConversationId) {
          updateConversation(activeConversationId, { followed: true })
        }
        loadInboxCounts(workspaceId)
      },
      onError: actionError,
    },
  )
  const { execute: unfollow, isExecuting: isUnfollowing } = useAction(
    unfollowConversationAction.bind(
      null,
      workspaceId,
      activeConversationId ?? "",
    ),
    {
      onSuccess: () => {
        if (activeConversationId) {
          updateConversation(activeConversationId, { followed: false })
        }
        loadInboxCounts(workspaceId)
      },
      onError: actionError,
    },
  )
  const { execute: disableBot, isExecuting: isDisablingBot } = useAction(
    disableBotAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        if (activeConversationId) {
          updateConversation(activeConversationId, {
            botEnabled: false,
            botResumeAt: new Date(Date.now() + BOT_DISABLE_DURATION_MS),
          })
        }
      },
      onError: actionError,
    },
  )

  return (
    activeConversation && (
      <div className="flex min-h-[56px] shrink-0 items-center gap-2 border-slate-200/80 border-b bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900">
        <Avatar className="size-9">
          <AvatarImage src={avatarUrl} />
          <AvatarFallback>
            {getContactInitials(activeConversation.contact)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <div className="truncate font-semibold text-[13px]">
              {activeConversation?.contact?.fullName}
            </div>
            {activeConversation.contact?.phoneNumber && (
              <button
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-1 text-blue-800 text-xs dark:bg-blue-950 dark:text-blue-100"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      activeConversation.contact?.phoneNumber ?? "",
                    )
                    toast.success(t("inboxUpgrade.phoneCopied"))
                  } catch {
                    toast.error(t("inboxUpgrade.copyError"))
                  }
                }}
                type="button"
              >
                <PhoneIcon className="size-3" />
                {activeConversation.contact.phoneNumber}
              </button>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-2 overflow-hidden">
            <span className="text-muted-foreground text-xs">
              {t(
                activeConversation.sourceId
                  ? "inboxUpgrade.comment"
                  : "inboxUpgrade.message",
              )}{" "}
            </span>
            <InboxNameBadge
              channel={activeConversation.contactInboxes?.[0]?.channel}
              inboxId={activeConversation.contactInboxes?.[0]?.inboxId}
            />
            <PresenceViewers conversationId={activeConversationId ?? ""} />
            <UpdateConversationAssignee
              conversation={activeConversation}
              onChange={setAssignee}
            />
          </div>
        </div>
        <Button
          aria-label={t(
            activeConversation?.pinnedAt
              ? "inboxWave3a.unpin"
              : "inboxWave3a.pin",
          )}
          disabled={isPinning || !activeConversationId}
          onClick={() =>
            togglePin({
              conversationId: activeConversationId ?? "",
              pinned: !activeConversation?.pinnedAt,
            })
          }
          size="icon"
          title={t(
            activeConversation?.pinnedAt
              ? "inboxWave3a.unpin"
              : "inboxWave3a.pin",
          )}
          type="button"
          variant="ghost"
        >
          <PinIcon
            className={
              activeConversation?.pinnedAt ? "size-4 text-amber-600" : "size-4"
            }
          />
        </Button>
        <ConversationReminder
          conversation={activeConversation}
          key={activeConversation.id}
          workspaceId={workspaceId}
        />
        {[
          {
            label: t("inboxUpgrade.unread"),
            icon: MailIcon,
            disabled: isMarkingUnread,
            click: () => markUnread(),
          },
          {
            label: t(
              activeConversation.followed
                ? "inboxUpgrade.unfollow"
                : "inboxUpgrade.followUp",
            ),
            icon: StarIcon,
            disabled: isFollowing || isUnfollowing,
            click: () => (activeConversation.followed ? unfollow() : follow()),
            active: activeConversation.followed,
          },
          {
            label: t(
              isConversationActive(activeConversation)
                ? "inboxUpgrade.disableBot"
                : "actions.transferConversationToBot",
            ),
            icon: BotIcon,
            disabled: isEnablingBot || isDisablingBot,
            click: () =>
              isConversationActive(activeConversation)
                ? disableBot({ ids: [activeConversation.id] })
                : enableBot({ ids: [activeConversation.id] }),
          },
          {
            label: t("inboxUpgrade.togglePanel"),
            icon: isRightPanelOpen ? PanelRightCloseIcon : PanelRightOpenIcon,
            click: toggleRightPanel,
          },
        ].map(({ label, icon: Icon, disabled, click, active }) => (
          <Tooltip key={label}>
            <TooltipTrigger asChild>
              <Button
                aria-label={label}
                aria-pressed={active}
                className={
                  active
                    ? "size-8 rounded-lg text-amber-600"
                    : "size-8 rounded-lg"
                }
                disabled={disabled}
                onClick={click}
                size="icon"
                type="button"
                variant="ghost"
              >
                <Icon className={active ? "size-4 fill-current" : "size-4"} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        ))}
        <ConversationAction conversation={activeConversation} />
      </div>
    )
  )
}
