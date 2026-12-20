import {
  channelTypes,
  conversationBotCategories,
  conversationStatuses,
} from "@chatbotx.io/database/partials"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { contactFilterRequest } from "@/features/contacts/schemas/contact-filter"
import { cursorPaginationRequest } from "@/lib/pagination"

export const listConversationsRequest = z.object({
  workspaceId: zodBigintAsString(),
  botCategory: conversationBotCategories.optional(),
  assignedId: z.string().nullable().optional(),
  channel: z.union([channelTypes]).optional(),
  inboxId: zodBigintAsString().optional(),
  status: z.array(conversationStatuses).optional(),
  keyword: z.string().optional(),
  searchScope: z.enum(["all", "contact", "message"]).default("all").optional(),
  tagMatchMode: z.enum(["any", "all"]).default("any").optional(),
  excludeContactTagIds: z.array(zodBigintAsString()).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  contactTagIds: z.array(zodBigintAsString()).optional(),
  kind: z.enum(["all", "message", "comment"]).optional(),
  hasPhone: z.enum(["all", "with_phone", "without_phone"]).optional(),
  botEnabled: z.boolean().nullish(),
  tags: z
    .array(
      z.enum([
        "noAdminReply",
        "unread",
        "followUp",
        "archived",
        "blocked",
        "reminderDue",
        "pinned",
      ]),
    )
    .optional(),
  contactFilter: contactFilterRequest.shape.contactFilter.optional(),
  ...cursorPaginationRequest.shape,
})
export type ListConversationsRequest = z.infer<typeof listConversationsRequest>

export type PostDetails = {
  text?: string
  picture?: string
  from?: { id: string; name: string }
  createdAt: string
  link?: string
}

export const getConversationCountsRequest = z.object({
  workspaceId: zodBigintAsString(),
})
