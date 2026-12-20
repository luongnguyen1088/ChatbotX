import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
export const followupRuleSchema = z.object({
  name: z.string().trim().min(1).max(120),
  tagId: zodBigintAsString(),
  inboxIds: z.array(zodBigintAsString()).optional(),
  delayMinutes: z.number().int().min(30).max(1380),
  messageText: z.string().trim().min(1).max(2000),
  imageUrl: z.string().max(2048).nullable().optional(),
  stopOnOrder: z.boolean(),
  enabled: z.boolean(),
})
export type FollowupRuleInput = z.infer<typeof followupRuleSchema>
