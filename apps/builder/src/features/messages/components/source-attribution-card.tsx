"use client"
import { useTranslations } from "next-intl"
import type { ConversationResource } from "../../conversations/schema/resource"
export function safeAttributionUrl(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return
  }
  try {
    const url = new URL(value)
    if (
      ["http:", "https:"].includes(url.protocol) &&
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
function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined
}
function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}
export function SourceAttributionCard({
  conversation,
}: {
  conversation?: Pick<ConversationResource, "additionalAttributes"> | null
}) {
  const t = useTranslations("inboxWave2")
  const attrs = record(conversation?.additionalAttributes)
  const source = [
    attrs?.sourceAttribution,
    attrs?.latestAttribution,
    attrs?.firstAttribution,
  ]
    .map(record)
    .find(
      (s) =>
        s &&
        [
          "adTitle",
          "adId",
          "ref",
          "postId",
          "postUrl",
          "sourceId",
          "productId",
          "ctwaClid",
        ].some((k) => text(s[k])),
    )
  if (!source) {
    return null
  }
  const link = safeAttributionUrl(source.postUrl)
  const photo = safeAttributionUrl(source.photoUrl)
  let badge = "source"
  if (source.postId) {
    badge = "facebookPost"
  }
  if (source.adId || source.adTitle) {
    badge = "facebookAd"
  }
  return (
    <aside className="my-2 flex shrink-0 items-center gap-2 rounded-lg border border-slate-200/80 bg-white p-2 text-xs dark:border-zinc-800 dark:bg-zinc-900">
      {photo && (
        // biome-ignore lint/performance/noImgElement: Attribution thumbnails require a direct URL and no-referrer policy.
        // biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError hides a broken image; it is not an interactive handler.
        <img
          alt={t("sourcePhoto")}
          className="size-10 rounded object-cover"
          height={40}
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
          referrerPolicy="no-referrer"
          src={photo}
          width={40}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-blue-700 dark:text-blue-300">
          {t(badge)}
        </p>
        <p className="truncate">
          {text(source.adTitle) || text(source.ref) || text(source.postId)}
        </p>
        {link && (
          <a
            className="text-blue-600 underline dark:text-blue-300"
            href={link}
            rel="noopener noreferrer"
            target="_blank"
          >
            {t("viewSource")}
          </a>
        )}
      </div>
    </aside>
  )
}
