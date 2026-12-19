import {
  type RealtimeEventPresenceUpdated,
  RealtimeEventType,
} from "@chatbotx.io/partysocket-config"
import type * as Party from "partykit/server"
import { env } from "../env"
import { getAuthSession } from "../lib/auth"
import { verifyBroadcastRequest } from "../lib/realtime-auth"

const HTTP_IMAGE_PATTERN = /^https?:\/\//i

export default class WorkspaceParty implements Party.Server {
  // biome-ignore lint/style/noParameterProperties: wip
  constructor(readonly room: Party.Room) {}

  private readonly presence = new Map<
    string,
    {
      userId: string
      name: string
      image?: string | null
      activeConversationId: string | null
    }
  >()

  private snapshot(): RealtimeEventPresenceUpdated {
    const viewers = new Map<
      string,
      Map<string, { userId: string; name: string; image?: string | null }>
    >()
    for (const state of this.presence.values()) {
      if (!state.activeConversationId) {
        continue
      }
      const group = viewers.get(state.activeConversationId) ?? new Map()
      group.set(state.userId, {
        userId: state.userId,
        name: state.name,
        image: state.image,
      })
      viewers.set(state.activeConversationId, group)
    }
    return {
      eventType: RealtimeEventType.presenceUpdated,
      data: {
        onlineUserIds: [
          ...new Set([...this.presence.values()].map((state) => state.userId)),
        ],
        viewersByConversation: Object.fromEntries(
          [...viewers].map(([id, group]) => [id, [...group.values()]]),
        ),
      },
    }
  }

  onMessage(message: string | ArrayBuffer, sender: Party.Connection) {
    if (typeof message !== "string" || message.length > 4096) {
      return
    }
    const state = this.presence.get(sender.id)
    if (!state) {
      return
    }
    try {
      const data = JSON.parse(message)
      if (
        data?.type !== "presence:view" ||
        !(
          data.conversationId === null ||
          (typeof data.conversationId === "string" &&
            data.conversationId.length <= 100)
        )
      ) {
        return
      }
      state.activeConversationId = data.conversationId
      if (typeof data.name === "string") {
        state.name = data.name.slice(0, 200)
      }
      if (
        data.image === null ||
        (typeof data.image === "string" &&
          data.image.length <= 2048 &&
          HTTP_IMAGE_PATTERN.test(data.image))
      ) {
        state.image = data.image
      }
      this.room.broadcast(JSON.stringify(this.snapshot()))
    } catch {
      return
    }
  }

  onClose(connection: Party.Connection) {
    this.presence.delete(connection.id)
    this.room.broadcast(JSON.stringify(this.snapshot()))
  }

  onConnect(
    connection: Party.Connection,
    { request }: Party.ConnectionContext,
  ) {
    const userId = request.headers.get("X-User-ID")
    if (!userId) {
      return connection.close(1008, "Unauthorized")
    }
    this.presence.set(connection.id, {
      userId,
      name: (request.headers.get("X-User-Name") ?? "").slice(0, 200),
      image: request.headers.get("X-User-Image"),
      activeConversationId: null,
    })
    connection.send(JSON.stringify(this.snapshot()))
    this.room.broadcast(JSON.stringify(this.snapshot()), [connection.id])
  }

  async onRequest(req: Party.Request) {
    const payload = await req.json()
    this.room.broadcast(JSON.stringify(payload))

    return new Response("ok", { status: 200 })
  }

  static async onBeforeRequest(
    req: Party.Request,
    // lobby: Party.Lobby,
    // ctx: Party.ExecutionContext
  ) {
    const error = await verifyBroadcastRequest(
      req,
      "workspace",
      env.REALTIME_BROADCAST_SECRET,
    )
    return error ?? req
  }

  static async onBeforeConnect(
    req: Party.Request,
    // lobby: Party.Lobby,
    // ctx: Party.ExecutionContext
  ) {
    const session = await getAuthSession(req)
    req.headers.set("X-User-ID", session.user.id)
    req.headers.set("X-User-Name", session.user.name ?? "")
    req.headers.delete("X-User-Image")
    if (
      session.user.image &&
      session.user.image.length <= 2048 &&
      HTTP_IMAGE_PATTERN.test(session.user.image)
    ) {
      req.headers.set("X-User-Image", session.user.image)
    }

    return req
  }
}
