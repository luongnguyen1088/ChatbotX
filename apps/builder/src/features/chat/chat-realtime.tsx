"use client"

import {
  type RealtimeEventData,
  RealtimeEventType,
} from "@chatbotx.io/partysocket-config"
import usePartySocket from "partysocket/react"
import { useEffect, useRef } from "react"
import { useWorkspaceId } from "@/hooks/routing"
import { authClient } from "@/lib/auth/auth-client"
import { client } from "@/lib/orpc/orpc"
import type { MessageResourceWithRelations } from "../messages/schema/resource"
import { useTenantSettings } from "../tenant"
import { heartbeatInboxPresenceAction } from "./actions/presence-heartbeat.action"
import { useChatStore } from "./store/chat-store-provider"
import { playIncomingMessageSound } from "./utils/notification-sound"

export function ChatRealtime() {
  const workspaceId = useWorkspaceId()
  const session = authClient.useSession()
  const { wsUrl } = useTenantSettings()
  const assignmentVersions = useRef(new Map<string, number>())

  const {
    activeConversationId,
    setPresence,
    loadInboxCounts,
    soundEnabled,
    handleNewMessage,
    markMessagesDeleted,
    assignMessageCommentId,
    updateMessageText,
    updateContact,
    updateConversations,
    updateConversation,
  } = useChatStore((state) => state)

  const countsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const soundRef = useRef(soundEnabled)
  soundRef.current = soundEnabled
  useEffect(
    () => () => {
      if (countsTimer.current) {
        clearTimeout(countsTimer.current)
      }
    },
    [],
  )
  function refreshCounts() {
    if (countsTimer.current) {
      clearTimeout(countsTimer.current)
    }
    countsTimer.current = setTimeout(() => {
      loadInboxCounts(workspaceId)
    }, 400)
  }

  const view = useRef({
    conversationId: activeConversationId,
    name: session.data?.user.name ?? "",
    image: session.data?.user.image,
  })
  view.current = {
    conversationId: activeConversationId,
    name: session.data?.user.name ?? "",
    image: session.data?.user.image,
  }
  const socketRef = useRef<ReturnType<typeof usePartySocket> | null>(null)
  const socket = usePartySocket({
    host: wsUrl,
    room: workspaceId,
    party: "workspaces",
    // protocol: "ws",

    query: async () => {
      const oneTimeToken = await authClient.oneTimeToken.generate()

      return {
        token: oneTimeToken.data?.token,
      }
    },

    onOpen(event) {
      const target = socketRef.current ?? (event.target as WebSocket)
      target.send(JSON.stringify({ type: "presence:view", ...view.current }))
    },
    onMessage(e) {
      try {
        const { eventType, data } = JSON.parse(e.data) as RealtimeEventData
        switch (eventType) {
          case RealtimeEventType.presenceUpdated:
            setPresence(data)
            break
          case RealtimeEventType.messageCreated:
            if (
              (data as MessageResourceWithRelations).messageType ===
                "incoming" &&
              soundRef.current
            ) {
              playIncomingMessageSound()
            }
            refreshCounts()
            handleNewMessage(data as MessageResourceWithRelations)
            break
          case RealtimeEventType.messageDeleted:
            markMessagesDeleted(data.messageIds)
            break
          case RealtimeEventType.messageIdAssigned:
            assignMessageCommentId(data.messageId, data.commentId)
            break
          case RealtimeEventType.messageUpdated:
            updateMessageText(data.messageId, data.newText, {
              newAttachmentPath: data.newAttachmentPath ?? null,
              newAttachmentPublicUrl: data.newAttachmentPublicUrl ?? null,
              newAttachmentMimeType: data.newAttachmentMimeType ?? null,
              newAttachmentWidth: data.newAttachmentWidth,
              newAttachmentHeight: data.newAttachmentHeight,
              removedAttachment: data.removedAttachment ?? false,
            })
            break
          case RealtimeEventType.contactBlocked:
            updateContact(data.contactId, {
              blockedAt: new Date(),
            })
            break
          case RealtimeEventType.contactUnblocked:
            updateContact(data.contactId, {
              blockedAt: null,
            })
            break
          case RealtimeEventType.conversationAssigned:
            refreshCounts()
            updateConversations(data.conversationIds, {
              assignedUserId: data.assignedUserId,
              assignedInboxTeamId: data.assignedInboxTeamId,
              assignedUser: null,
              assignedInboxTeam: null,
            })
            for (const id of data.conversationIds) {
              const key = `${workspaceId}:${id}`
              const version = (assignmentVersions.current.get(key) ?? 0) + 1
              assignmentVersions.current.set(key, version)
              client.conversationsAPI
                .findConversationAuthenticatedAPI({ id, workspaceId })
                .then(({ data: conversation }) => {
                  if (assignmentVersions.current.get(key) !== version) {
                    return
                  }
                  updateConversation(id, {
                    assignedUserId: conversation.assignedUserId,
                    assignedInboxTeamId: conversation.assignedInboxTeamId,
                    assignedUser: conversation.assignedUser,
                    assignedInboxTeam: conversation.assignedInboxTeam,
                  })
                })
                .catch(() => {
                  /* IDs already reflect the realtime assignment. */
                })
            }
            break
          default:
            break
        }
      } catch (error) {
        console.error("Unable to parse realtime message", error)
      }
    },
    // onClose() {},
    // onError() {},
  })

  socketRef.current = socket
  useEffect(() => {
    if (socket.readyState === 1) {
      socket.send(
        JSON.stringify({
          type: "presence:view",
          conversationId: activeConversationId,
          name: session.data?.user.name ?? "",
          image: session.data?.user.image,
        }),
      )
    }
  }, [
    socket,
    activeConversationId,
    session.data?.user.name,
    session.data?.user.image,
  ])
  useEffect(() => {
    const heartbeat = () => {
      if (document.visibilityState === "visible") {
        heartbeatInboxPresenceAction
          .bind(null, workspaceId)()
          .catch(() => {
            /* Presence is best effort. */
          })
      }
    }
    heartbeat()
    const timer = setInterval(heartbeat, 30_000)
    document.addEventListener("visibilitychange", heartbeat)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", heartbeat)
    }
  }, [workspaceId])

  return <div />
}
