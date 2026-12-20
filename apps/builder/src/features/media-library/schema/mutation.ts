import { z } from "zod"
export const createMediaAssetRequest = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100).default("general"),
  url: z.string().min(1).max(4096),
  mimeType: z.string().startsWith("image/"),
  size: z
    .number()
    .int()
    .min(0)
    .max(5 * 1024 * 1024),
})
