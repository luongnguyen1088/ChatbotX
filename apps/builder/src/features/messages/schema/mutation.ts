import { channelTypes } from "@chatbotx.io/database/partials"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const PRIVATE_HOST_PATTERN =
  /^(?:localhost|127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[)/

export const externalInboxAttachmentSchema = z.object({
  url: z.url().refine((value) => {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.port &&
      !PRIVATE_HOST_PATTERN.test(host) &&
      host.includes(".")
    )
  }, "Expected a public HTTP image URL"),
  mimeType: z.string().max(100).optional(),
  name: z.string().max(255).optional(),
})

const MAX_FILE_SIZE = 5 * 1000 * 1000

export const createMessageRequest = z
  .union([
    z.object({
      text: z.string().trim().min(1).max(1000),
      files: z
        .array(
          z.instanceof(File).refine((file) => file.size <= MAX_FILE_SIZE, {
            message: "Max image size is 5MB.",
          }),
        )
        .min(1),
    }),
    z.object({
      text: z.string().trim().min(1).max(1000),
    }),
    z.object({
      files: z
        .array(
          z.instanceof(File).refine((file) => file.size <= MAX_FILE_SIZE, {
            message: "Max image size is 5MB.",
          }),
        )
        .min(1),
    }),
    z.object({
      externalAttachments: z.array(externalInboxAttachmentSchema).min(1).max(6),
      text: z.string().trim().max(1000).optional(),
    }),
    // z.object({
    //   fileUrl: z.url(),
    // }),
    z.object({
      flowId: zodBigintAsString(),
      nodeId: zodBigintAsString().optional(),
    }),
  ])
  .and(
    z.object({
      isInternalNote: z.boolean().optional(),
      externalAttachments: z
        .array(externalInboxAttachmentSchema)
        .max(6)
        .optional(),
      inboxId: zodBigintAsString().optional().meta({
        description:
          "ID of the channel to send the message on. null to send message on the last interacted channel (if any).",
      }),
      clientId: zodBigintAsString().optional(),
      replyToMessageId: z.string().optional(),
      replyToMessageCreatedAt: z.coerce.date().optional(),
    }),
  )
  .superRefine((input, ctx) => {
    if (
      input.isInternalNote &&
      (!("text" in input && input.text?.trim()) ||
        "flowId" in input ||
        "files" in input ||
        input.externalAttachments?.length)
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "Internal notes require text and cannot include flows or attachments",
        path: ["isInternalNote"],
      })
    }
  })
export type CreateMessageRequest = z.infer<typeof createMessageRequest>

export const createWebchatMessageRequest = z
  .union([
    z.object({
      text: z.string().trim().min(1).max(1000),
      postback: z.string().trim().optional(),
    }),
    z.object({
      flowId: zodBigintAsString(),
    }),
    z.object({
      initRef: z.string(),
    }),
    z.object({
      files: z
        .array(
          z.instanceof(File).refine((file) => file.size <= MAX_FILE_SIZE, {
            message: "Max image size is 5MB.",
          }),
        )
        .min(1),
    }),
  ])
  .and(
    z.object({
      clientId: z.string().optional(),
      workspaceId: zodBigintAsString(),
      webchatId: zodBigintAsString(),
      guestConversationId: zodBigintAsString(),
      ref: z.string().optional(),
    }),
  )
export type CreateWebchatMessageRequest = z.infer<
  typeof createWebchatMessageRequest
>

export const deleteMessageRequest = z.object({
  id: z.string().min(1),
  createdAt: z.coerce.date(),
})
export type DeleteMessageRequest = z.infer<typeof deleteMessageRequest>

export const editMessageRequest = z.object({
  messageId: zodBigintAsString(),
  createdAt: z.coerce.date(),
  newText: z.string().trim().min(1).max(2000),
  newAttachmentPath: z.string().optional(),
  newAttachmentPublicUrl: z.string().optional(),
  newAttachmentMimeType: z.string().optional(),
  newAttachmentName: z.string().optional(),
  newAttachmentSize: z.number().int().optional(),
  removeAttachment: z.boolean().optional(),
})
export type EditMessageRequest = z.infer<typeof editMessageRequest>

export const sendFileMessageRequest = z.object({
  contactId: zodBigintAsString(),
  channel: channelTypes,
  file: z.file().refine((file) => file.size <= MAX_FILE_SIZE, {
    message: "Max image size is 5MB.",
  }),
})

export const sendFlowMessageRequest = z.object({
  contactId: zodBigintAsString(),
  channel: channelTypes,
  flowId: zodBigintAsString(),
})

export const changeMessageAttributesRequest = z.object({
  messageId: zodBigintAsString(),
  createdAt: z.coerce.date(),
  liked: z.boolean().optional(),
  hidden: z.boolean().optional(),
})
export type ChangeMessageAttributesRequest = z.infer<
  typeof changeMessageAttributesRequest
>

export const developerAccessTokenCreateMessageRequest =
  createMessageRequest.and(
    z.object({
      channel: channelTypes,
    }),
  )
