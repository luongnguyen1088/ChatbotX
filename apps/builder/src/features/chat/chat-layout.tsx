"use client"

import type { ConversationAttributes } from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@chatbotx.io/ui/components/ui/resizable"
import {
  BotIcon,
  Loader2Icon,
  MessagesSquareIcon,
  UserRoundIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ContactInboxPanel } from "../contacts/contact-inbox-panel"
import { disableBotAction } from "../conversations/actions/disable-bot.action"
import ConversationList from "../conversations/conversation-list"
import type { ConversationResource } from "../conversations/schema/resource"
import {
  BOT_DISABLE_DURATION_MS,
  isConversationActive,
} from "../conversations/utils/bot-state"
import { MessageInput } from "../messages/components/message-input"
import MessageHead from "../messages/message-head"
import { MessageList } from "../messages/message-list"
import { QuickTagBar } from "../tags/components/quick-tag-bar"
import { TagStoreProvider } from "../tags/provider/tag-store-context"
import { ChatRealtime } from "./chat-realtime"
import { useInboxShortcuts } from "./hooks/use-inbox-shortcuts"
import { useChatStore } from "./store/chat-store-provider"

type ChatLayoutProps = {
  workspaceId: string
  layout?: [number, number, number]
}

export const ChatLayout = (props: ChatLayoutProps) => (
  <TagStoreProvider workspaceId={props.workspaceId}>
    <ChatLayoutContent {...props} />
  </TagStoreProvider>
)

const ChatLayoutContent = (props: ChatLayoutProps) => {
  const t = useTranslations()
  const { workspaceId, layout = [27, 47, 26] } = props
  useInboxShortcuts(workspaceId)
  const isRightPanelOpen = useChatStore((state) => state.isRightPanelOpen)

  const {
    conversations,
    isFirstLoadConversation,
    isLoadingConversation,
    activeConversationId,
    updateConversation,
  } = useChatStore((state) => state)

  const [activeConversation, setActiveConversation] =
    useState<ConversationResource | null>(null)

  const { execute: disableBot, isExecuting: isDisablingBot } = useAction(
    disableBotAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        if (activeConversation) {
          updateConversation(activeConversation.id, {
            botEnabled: false,
            botResumeAt: new Date(Date.now() + BOT_DISABLE_DURATION_MS),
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

  useEffect(() => {
    const selectedConversation = conversations.find(
      (c) => c.id === activeConversationId,
    )
    if (selectedConversation) {
      setActiveConversation({
        ...selectedConversation,
        additionalAttributes:
          selectedConversation.additionalAttributes as ConversationAttributes,
      })
    } else {
      setActiveConversation(null)
    }
  }, [activeConversationId, conversations])

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden bg-[#F4F7FB] dark:bg-zinc-950">
      <ResizablePanelGroup className="h-full w-full min-w-0 flex-1 items-stretch overflow-hidden">
        {/* CONVERSATION LIST */}
        <ResizablePanel
          className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-white dark:bg-zinc-900"
          defaultSize={`${layout[0] ?? 27}%`}
          maxSize="38%"
          minSize="22%"
        >
          <ConversationList workspaceId={workspaceId} />
        </ResizablePanel>

        <ResizableHandle className="w-px bg-slate-200/90 transition-colors hover:bg-blue-500/70 data-[resize-handle-active]:bg-blue-600 dark:bg-zinc-800" />

        {/* MESSAGE LIST */}
        <ResizablePanel
          className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#F4F7FB] dark:bg-zinc-950"
          defaultSize={`${layout[1] ?? 43}%`}
        >
          {isFirstLoadConversation && isLoadingConversation && (
            <Loader2Icon className="mx-auto my-4 animate-spin" />
          )}
          {activeConversation && (
            <div className="flex h-full min-h-0 w-full flex-col">
              <MessageHead />
              {isConversationActive(activeConversation) && (
                <Button
                  className="h-8 rounded-none border-blue-100 border-b bg-blue-50/90 font-medium text-blue-700 text-xs hover:bg-blue-100/80 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200"
                  disabled={isDisablingBot}
                  onClick={() => {
                    disableBot({ ids: [activeConversation.id] })
                  }}
                  variant="secondary"
                >
                  <BotIcon />
                  {t("messages.botIsActive")}
                </Button>
              )}
              <MessageList />
              <QuickTagBar workspaceId={workspaceId} />
              <MessageInput />
            </div>
          )}
          {!(activeConversation || isFirstLoadConversation) && (
            <div
              aria-live="polite"
              className="flex h-full w-full flex-col items-center justify-center px-6 text-center"
            >
              <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:ring-blue-900/60">
                <MessagesSquareIcon aria-hidden="true" className="size-7" />
              </div>
              <h3 className="font-semibold text-base">
                {t("messages.selectConversationTitle")}
              </h3>
              <p className="mt-1 max-w-sm text-muted-foreground text-sm">
                {t("messages.selectConversationDescription")}
              </p>
            </div>
          )}
          <ChatRealtime />
        </ResizablePanel>

        {isRightPanelOpen && (
          <ResizableHandle className="w-px bg-slate-200/90 transition-colors hover:bg-blue-500/70 data-[resize-handle-active]:bg-blue-600 dark:bg-zinc-800" />
        )}

        {/* CONTACT DETAIL */}

        <ResizablePanel
          className={
            isRightPanelOpen
              ? "flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-slate-50/60 dark:bg-zinc-900/60"
              : "hidden!"
          }
          defaultSize={`${layout[2] ?? 26}%`}
          maxSize="42%"
          minSize="22%"
        >
          {isFirstLoadConversation && isLoadingConversation && (
            <Loader2Icon className="mx-auto my-4 animate-spin" />
          )}
          {activeConversation && (
            <ContactInboxPanel
              activeConversationId={activeConversation.id}
              workspaceId={workspaceId}
            />
          )}
          {!(activeConversation || isFirstLoadConversation) && (
            <div
              aria-live="polite"
              className="flex h-full w-full flex-col items-center justify-center px-6 text-center"
            >
              <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:ring-blue-900/60">
                <UserRoundIcon aria-hidden="true" className="size-7" />
              </div>
              <h3 className="font-semibold text-base">
                {t("messages.selectConversationContactTitle")}
              </h3>
              <p className="mt-1 max-w-sm text-muted-foreground text-sm">
                {t("messages.selectConversationContactDescription")}
              </p>
            </div>
          )}
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}
