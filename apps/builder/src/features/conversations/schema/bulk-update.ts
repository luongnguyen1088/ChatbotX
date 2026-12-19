import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

export const bulkUpdateConversationsSchema = z
  .object({
    conversationIds: z.array(zodBigintAsString()).min(1).max(100),
    action: z.enum([
      "mark_read",
      "mark_unread",
      "archive",
      "assign",
      "add_tag",
      "remove_tag",
    ]),
    assignedUserId: zodBigintAsString().nullable().optional(),
    tagName: z.string().trim().min(1).max(100).optional(),
  })
  .superRefine((input, ctx) => {
    if (input.action === "assign" && input.assignedUserId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["assignedUserId"],
        message: "Assignee is required",
      })
    }
    if (
      (input.action === "add_tag" || input.action === "remove_tag") &&
      !input.tagName
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["tagName"],
        message: "Tag name is required",
      })
    }
  })
