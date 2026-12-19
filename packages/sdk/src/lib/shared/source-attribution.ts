import { z } from "zod"

export const incomingSourceAttributionSchema = z.object({
  channel: z.string().optional(),
  source: z.string().optional(),
  type: z.string().optional(),
  ref: z.string().optional(),
  adId: z.string().optional(),
  adTitle: z.string().optional(),
  postId: z.string().optional(),
  postUrl: z.string().optional(),
  photoUrl: z.string().optional(),
  videoUrl: z.string().optional(),
  sourceId: z.string().optional(),
  productId: z.string().optional(),
  ctwaClid: z.string().optional(),
  capturedAt: z.string().optional(),
})
export type IncomingSourceAttribution = z.infer<
  typeof incomingSourceAttributionSchema
>

export function safeAttributionUrl(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return
  }
  try {
    const url = new URL(value)
    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    ) {
      return url.href
    }
  } catch {
    return
  }
  return
}
