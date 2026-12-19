import {
  type IncomingSourceAttribution,
  incomingSourceAttributionSchema,
  safeAttributionUrl,
} from "@chatbotx.io/sdk"

const MEANINGFUL_KEYS = [
  "adId",
  "adTitle",
  "postId",
  "postUrl",
  "ref",
  "source",
  "productId",
] as const

function normalize(value: unknown): IncomingSourceAttribution {
  const parsed = incomingSourceAttributionSchema.safeParse(value)
  if (!parsed.success) {
    return {}
  }
  const result: Record<string, string> = {}
  for (const [key, raw] of Object.entries(parsed.data)) {
    const text = raw?.trim()
    const clean = key.endsWith("Url") ? safeAttributionUrl(text) : text
    if (clean) {
      result[key] = clean
    }
  }
  return result
}

function richness(value: IncomingSourceAttribution) {
  return MEANINGFUL_KEYS.filter((key) => value[key]).length
}

export function mergeConversationAttribution(
  attributes: Record<string, unknown> | null,
  incoming: unknown,
): Record<string, unknown> | undefined {
  const next = normalize(incoming)
  if (!richness(next)) {
    return
  }
  const existing = attributes ?? {}
  const source = normalize(existing.sourceAttribution)
  const latestStored = normalize(existing.latestAttribution)
  const previous =
    richness(source) >= richness(latestStored) ? source : latestStored
  // A sparse referral can fill missing fields, but cannot erase a richer source.
  const latest =
    richness(next) < richness(previous)
      ? { ...next, ...previous }
      : { ...previous, ...next }
  return {
    ...existing,
    firstAttribution: existing.firstAttribution ?? next,
    latestAttribution: latest,
    sourceAttribution: latest,
  }
}
