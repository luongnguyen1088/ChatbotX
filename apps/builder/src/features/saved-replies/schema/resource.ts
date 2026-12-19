import {
  createSelectSchema,
  savedReplyModel,
} from "@chatbotx.io/database/schema"
import { z } from "zod"

export const savedReplyAttachmentSchema = z.object({
  path: z.string().max(2048).optional(),
  url: z
    .url()
    .refine(
      (value) => ["https:", "http:"].includes(new URL(value).protocol),
      "Only HTTP URLs are supported",
    ),
  mimeType: z.string().max(100).optional(),
  name: z.string().max(255).optional(),
})

export const savedReplyResource = createSelectSchema(savedReplyModel, {
  id: z.string(),
  workspaceId: z.string(),
  attachments: z.array(savedReplyAttachmentSchema),
})
export type SavedReplyResource = z.infer<typeof savedReplyResource>
