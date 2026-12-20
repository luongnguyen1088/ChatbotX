"use client"
import type { getWorkspaceChannelSetupSummary } from "@chatbotx.io/business"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { useTranslations } from "next-intl"
import { useTenantSettings } from "@/features/tenant"
import { useClipboard } from "@/hooks/use-clipboard"
export type ChannelSetupSummary = Awaited<
  ReturnType<typeof getWorkspaceChannelSetupSummary>
>
export type SetupChannel = "webchat" | "zalo" | "instagram" | "tiktok"
export function ChannelSetupCenter({
  summary,
  onSelectChannel,
}: {
  summary: ChannelSetupSummary
  onSelectChannel: (channel: SetupChannel) => void
}) {
  const t = useTranslations("channelSetupCenter")
  const { appUrl } = useTenantSettings()
  const { handleCopy } = useClipboard()
  const baseUrl =
    appUrl || (typeof window === "undefined" ? "" : window.location.origin)
  const webchat = summary.webchats[0]
  const copy = () => {
    if (!webchat) {
      return
    }
    const embedCode = `<!-- ChatbotX Widget -->
<script src="${baseUrl}/chat-widget/plugin.js" crossorigin="anonymous" async
  type="module" onload="window.csmChatWidget?.init({
    webchatId: '${webchat.id}',
    workspaceId: '${webchat.workspaceId}',
    brandColor: '${webchat.brandColor}',
    hideHeader: ${webchat.hideHeader},
    showLogo: ${webchat.showLogo},
    hideMessageInput: true
  });"></script>`
    handleCopy(embedCode)
  }
  return (
    <section className="space-y-4 bg-slate-50 p-4">
      <h1 className="font-semibold text-xl">{t("title")}</h1>
      <p className="rounded border bg-white p-3">
        {t("overview", {
          total: summary.totalConnected,
          messenger: summary.counts.messenger ?? 0,
        })}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {(["webchat", "zalo", "instagram", "tiktok"] as const).map(
          (channel) => {
            const count =
              channel === "webchat"
                ? summary.webchats.length
                : (summary.counts[channel] ?? 0)
            const ready =
              channel === "webchat" || summary.readiness[`${channel}Ready`]
            let status = "setupNeeded"
            let badgeClass = "bg-amber-50 text-amber-800"
            if (count > 0) {
              status = "connected"
              badgeClass = "bg-emerald-50 text-emerald-800"
            } else if (ready) {
              status = "ready"
              badgeClass = "bg-blue-50 text-blue-800"
            }
            return (
              <article
                className="space-y-3 rounded border bg-white p-4"
                key={channel}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">{t(`${channel}.title`)}</h2>
                  <Badge className={badgeClass} variant="outline">
                    {t(status)}
                  </Badge>
                </div>
                <ol className="list-inside list-decimal space-y-2 text-sm">
                  {[1, 2, 3].map((step) => (
                    <li key={step}>{t(`${channel}.step${step}`)}</li>
                  ))}
                </ol>
                {channel === "zalo" && (
                  <p className="text-muted-foreground text-sm">
                    {t("zalo.note")}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {channel === "webchat" && webchat && (
                    <Button onClick={copy} variant="outline">
                      {t("copyEmbed")}
                    </Button>
                  )}
                  <Button onClick={() => onSelectChannel(channel)}>
                    {t(
                      channel === "webchat" ? "openWebchat" : "openConnection",
                    )}
                  </Button>
                </div>
              </article>
            )
          },
        )}
      </div>
    </section>
  )
}
