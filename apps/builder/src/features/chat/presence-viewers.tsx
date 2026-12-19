"use client"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import { useTranslations } from "next-intl"
import { authClient } from "@/lib/auth/auth-client"
import { useChatStore } from "./store/chat-store-provider"

export function PresenceViewers({
  conversationId,
}: {
  conversationId: string
}) {
  const t = useTranslations("inboxPass2")
  const session = authClient.useSession()
  const viewers = useChatStore(
    (state) => state.viewersByConversation[conversationId],
  )
  const others = (viewers ?? []).filter(
    (viewer) => viewer.userId !== session.data?.user.id,
  )
  if (!others.length) {
    return null
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          aria-label={t("viewing", {
            names: others.map((v) => v.name).join(", "),
          })}
          className="inline-flex shrink-0 items-center -space-x-1"
          role="img"
        >
          <span className="mr-1 size-1.5 rounded-full bg-emerald-600" />
          {others.slice(0, 3).map((viewer) => (
            <Avatar
              className="size-5 border border-background"
              key={viewer.userId}
            >
              <AvatarImage alt={viewer.name} src={viewer.image ?? undefined} />
              <AvatarFallback className="text-[10px]">
                {viewer.name.slice(0, 1)}
              </AvatarFallback>
            </Avatar>
          ))}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {t("viewing", { names: others.map((v) => v.name).join(", ") })}
      </TooltipContent>
    </Tooltip>
  )
}
