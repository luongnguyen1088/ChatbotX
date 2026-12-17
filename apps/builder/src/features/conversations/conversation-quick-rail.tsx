"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  CornerUpLeftIcon,
  InboxIcon,
  MailIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  PhoneIcon,
  PhoneOffIcon,
  StarIcon,
  UserCheckIcon,
  UserXIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import type { ConversationFilters } from "../chat/store/chat-store"
import { useChatStore } from "../chat/store/chat-store-provider"

const quickFilters = [
  { key: "all", icon: InboxIcon },
  { key: "mine", icon: UserCheckIcon },
  { key: "unassigned", icon: UserXIcon },
  { key: "unread", icon: MailIcon },
  { key: "message", icon: MessageSquareIcon },
  { key: "comment", icon: MessageCircleIcon },
  { key: "noAdminReply", icon: CornerUpLeftIcon },
  { key: "with_phone", icon: PhoneIcon },
  { key: "without_phone", icon: PhoneOffIcon },
  { key: "followUp", icon: StarIcon },
] as const
export function ConversationQuickRail({
  compact = false,
}: {
  compact?: boolean
}) {
  const t = useTranslations("inboxUpgrade")
  const { filters, setFilters } = useChatStore((state) => state)
  const active = (key: string) =>
    key === "all"
      ? (!filters.assignedId || filters.assignedId === "all") &&
        !filters.tags?.length &&
        (!filters.kind || filters.kind === "all") &&
        (!filters.hasPhone || filters.hasPhone === "all")
      : filters.assignedId === key ||
        filters.kind === key ||
        filters.hasPhone === key ||
        !!filters.tags?.includes(
          key as NonNullable<ConversationFilters["tags"]>[number],
        )
  function toggle(key: (typeof quickFilters)[number]["key"]) {
    const next = { ...filters }
    if (key === "all") {
      next.assignedId = "all"
      next.kind = "all"
      next.hasPhone = "all"
      next.tags = []
    } else if (key === "mine" || key === "unassigned") {
      next.assignedId = filters.assignedId === key ? "all" : key
    } else if (key === "message" || key === "comment") {
      next.kind = filters.kind === key ? "all" : key
    } else if (key === "with_phone" || key === "without_phone") {
      next.hasPhone = filters.hasPhone === key ? "all" : key
    } else {
      next.tags = filters.tags?.includes(key)
        ? filters.tags.filter((tag) => tag !== key)
        : [...(filters.tags ?? []), key]
    }
    setFilters(next)
  }
  return (
    <nav
      aria-label={t("quickFilters")}
      className={cn(
        compact
          ? "mb-2 flex gap-1 overflow-x-auto md:hidden"
          : "hidden w-11 shrink-0 flex-col items-center gap-2 border-r py-3 md:flex",
      )}
    >
      {quickFilters.map(({ key, icon: Icon }) => (
        <Tooltip key={key}>
          <TooltipTrigger asChild>
            <Button
              aria-label={t(key)}
              aria-pressed={active(key)}
              className={cn(
                "shrink-0",
                active(key) && "bg-primary/15 text-primary",
              )}
              onClick={() => toggle(key)}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Icon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side={compact ? "bottom" : "right"}>
            {t(key)}
          </TooltipContent>
        </Tooltip>
      ))}
    </nav>
  )
}
