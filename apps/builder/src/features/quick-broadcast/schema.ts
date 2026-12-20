import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
export const quickAudienceSchema = z.object({
  inboxIds: z.array(zodBigintAsString()),
  includeTagIds: z.array(zodBigintAsString()),
  excludeTagIds: z.array(zodBigintAsString()),
})
export const quickBroadcastSchema = quickAudienceSchema.extend({
  name: z.string().trim().min(1).max(120),
  messageText: z.string().trim().min(1).max(2000),
  imageUrls: z.array(z.string().max(2048)).max(4),
})
