import type { ContextQueue, HandleRequestProps } from "@chatbotx.io/sdk"
import z from "zod"
import { MessengerWebhookException } from "../exception"
import { logger } from "../lib/logger"
import { hmacSha256Hex, timingSafeStringEqual } from "../lib/webhook"
import {
  incomingWebhookEventSchema,
  MESSENGER_MESSAGE_METADATA,
  type MessengerConfig,
  messengerFeedCommentValueSchema,
} from "../schema"
import { getCommentSourceAttribution } from "./comment"

const verifyWebhookSignature = async (
  payload: string,
  signature: string,
  clientSecret: string,
): Promise<boolean> => {
  try {
    const elements = signature.split("=")
    if (elements.length !== 2) {
      return false
    }

    const signatureHash = elements[1]
    const expectedHash = await hmacSha256Hex(clientSecret, payload)

    return timingSafeStringEqual(signatureHash, expectedHash)
  } catch {
    return false
  }
}

const handleWebhookEvent = async (
  req: Request,
  config: MessengerConfig,
  queue: ContextQueue,
): Promise<void> => {
  let stage = "signature"
  try {
    const body = await req.text()
    if (!body) {
      throw new MessengerWebhookException("Empty webhook payload")
    }

    const signature = req.headers.get("x-hub-signature-256") ?? ""
    if (!signature) {
      throw new MessengerWebhookException("Missing webhook signature")
    }

    const isValidSignature = await verifyWebhookSignature(
      body,
      signature,
      config.clientSecret,
    )

    if (!isValidSignature) {
      throw new MessengerWebhookException("Invalid webhook signature")
    }

    stage = "parse"
    const webhookData = incomingWebhookEventSchema.parse(JSON.parse(body))
    logger.info(
      {
        object: webhookData.object,
        entryCount: webhookData.entry.length,
        entries: webhookData.entry.map((e) => ({
          id: e.id,
          messagingCount: e.messaging?.length ?? 0,
          standbyCount: e.standby?.length ?? 0,
          changes: e.changes?.map((c) => c.field) ?? [],
        })),
      },
      "Received Messenger webhook",
    )
    stage = "enqueue"
    for (const entry of webhookData.entry) {
      const labelChange = entry.changes?.find(
        (c: { field: string }) => c.field === "inbox_labels",
      )
      if (labelChange) {
        await queue?.add("channelLabelChange", {
          type: "channelLabelChange",
          data: {
            integrationType: "messenger",
            integrationIdentifier: entry.id,
            payload:
              webhookData.entry.length === 1
                ? webhookData
                : { object: webhookData.object, entry: [entry] },
          },
        })
      }

      const feedChange = entry.changes?.find(
        (c: { field: string }) => c.field === "feed",
      )
      if (feedChange) {
        const parsed = messengerFeedCommentValueSchema.safeParse(
          feedChange.value,
        )
        if (parsed.success) {
          const value = parsed.data
          if (value.verb === "add" && value.from.id !== entry.id) {
            // New comment from an external user — route to inbox
            await queue?.add("incomingComment", {
              type: "incomingComment",
              data: {
                integrationType: "messenger",
                integrationIdentifier: entry.id,
                commentData: {
                  sourceAttribution: getCommentSourceAttribution({
                    postId: value.post_id,
                    permalinkUrl: value.permalink_url,
                    postUrl: value.post_url,
                  }),
                  commentId: value.comment_id,
                  postId: value.post_id,
                  parentId: value.parent_id,
                  fromId: value.from.id,
                  fromName: value.from.name,
                  message: value.message,
                  createdTime: value.created_time,
                },
              },
            })
          } else if (value.verb === "edited" && value.from.id !== entry.id) {
            // Commenter edited their comment — sync the new text to the DB
            await queue?.add("updateIncomingComment", {
              type: "updateIncomingComment",
              data: {
                integrationType: "messenger",
                integrationIdentifier: entry.id,
                commentId: value.comment_id,
                newText: value.message ?? "",
              },
            })
          } else if (value.verb === "remove") {
            // Commenter or page deleted the comment — soft-delete in the DB
            await queue?.add("deleteIncomingComment", {
              type: "deleteIncomingComment",
              data: {
                integrationType: "messenger",
                integrationIdentifier: entry.id,
                commentId: value.comment_id,
              },
            })
          }
        }
      }

      for (const event of [
        ...(entry.messaging ?? []),
        ...(entry.standby ?? []),
      ]) {
        if (!(event.sender?.id && event.recipient?.id)) {
          logger.debug(
            { entryId: entry.id },
            "Skipped Messenger event missing sender or recipient",
          )
          continue
        }
        const normalizedPayload =
          webhookData.entry.length === 1 &&
          (entry.messaging?.length ?? 0) === 1 &&
          !entry.standby?.length &&
          !entry.changes?.length
            ? webhookData
            : {
                object: webhookData.object,
                entry: [{ id: entry.id, time: entry.time, messaging: [event] }],
              }

        if (event.read) {
          await queue?.add("contactMarkAsRead", {
            type: "contactMarkAsRead",
            data: {
              integrationType: "messenger",
              integrationIdentifier: entry.id,
              sourceConversationId: event.sender.id,
              payload: normalizedPayload,
            },
          })
          continue
        }

        if (!(event.message || event.postback || event.referral)) {
          logger.debug(
            { entryId: entry.id },
            "Skipped non-message Messenger event",
          )
          continue
        }

        const integrationIdentifier = event.message?.is_echo
          ? event.sender.id
          : event.recipient.id

        if (event.postback) {
          await queue?.add("incomingMessage", {
            type: "incomingMessage",
            data: {
              integrationType: "messenger",
              integrationIdentifier,
              payload: normalizedPayload,
              ...(event.postback.payload
                ? { action: event.postback.payload }
                : {}),
            },
          })
          continue
        }

        if (
          event.message?.is_echo === true &&
          event.message.metadata === MESSENGER_MESSAGE_METADATA
        ) {
          continue
        }

        await queue?.add("incomingMessage", {
          type: "incomingMessage",
          data: {
            integrationType: "messenger",
            integrationIdentifier,
            payload: normalizedPayload,
          },
        })
      }
    }
  } catch (error) {
    // Raw errors (including Zod issues) can contain untrusted payload values.
    logger.warn(
      {
        stage,
        ...(error instanceof z.ZodError
          ? {
              issuePaths: error.issues.slice(0, 10).map((issue) => ({
                path: issue.path.join("."),
                code: issue.code,
              })),
            }
          : {}),
      },
      "Messenger webhook processing failed",
    )
    const errorMessage =
      error instanceof MessengerWebhookException
        ? error.message
        : `Webhook ${stage} failed`
    throw new MessengerWebhookException(
      `Failed to process webhook event: ${errorMessage}`,
    )
  }
}

const handleSubscriptionEvent = ({
  config,
  req,
}: HandleRequestProps<MessengerConfig>): string => {
  const validation = z.object({
    "hub.mode": z.literal("subscribe"),
    "hub.verify_token": z.literal(config.verifyToken),
    "hub.challenge": z.string().min(1),
  })

  const searchParams = new URL(req.url).searchParams
  const { data } = validation.safeParse(Object.fromEntries(searchParams))

  if (!data) {
    throw new MessengerWebhookException(
      "Invalid webhook verification parameters",
    )
  }

  return data["hub.challenge"]
}

export const webhookHandler = async ({
  config,
  req,
  queue,
}: HandleRequestProps<MessengerConfig>): Promise<string> => {
  try {
    if (req.method === "GET") {
      return handleSubscriptionEvent({ config, req })
    }

    if (req.method === "POST") {
      await handleWebhookEvent(req, config, queue as ContextQueue)

      return "ok"
    }

    throw new MessengerWebhookException(
      `Unsupported HTTP method: ${req.method}`,
    )
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown webhook error"

    throw new MessengerWebhookException(
      `Webhook processing failed: ${errorMessage}`,
    )
  }
}
