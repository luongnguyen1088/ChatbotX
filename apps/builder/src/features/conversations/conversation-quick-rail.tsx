"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  CornerUpLeftIcon,
  InboxIcon,
  KeyboardIcon,
  MailIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  PhoneIcon,
  PhoneOffIcon,
  RotateCcwIcon,
  StarIcon,
  UserCheckIcon,
  UserXIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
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
  workspaceId,
}: {
  compact?: boolean
  workspaceId?: string
}) {
  const t = useTranslations("inboxUpgrade")
  const {
    filters,
    setFilters,
    inboxCounts,
    loadInboxCounts,
    soundEnabled,
    toggleSound,
  } = useChatStore((state) => state)
  useEffect(() => {
    if (workspaceId) {
      loadInboxCounts(workspaceId)
    }
  }, [workspaceId, loadInboxCounts])
  const hasFilters = Object.entries(filters).some(([key, value]) => {
    if (key === "contactFilter") {
      return !!filters.contactFilter?.conditions.length
    }
    if (Array.isArray(value)) {
      return value.length > 0
    }
    return !!value && value !== "all" && value !== "omnichannel"
  })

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
          ? "mb-2 flex shrink-0 gap-1 overflow-x-auto border-slate-800 border-b bg-slate-900 p-1 text-slate-300 md:hidden dark:bg-slate-950"
          : "hidden w-12 shrink-0 flex-col items-center gap-1 border-slate-800 border-r bg-slate-900 py-2 text-slate-300 md:flex dark:bg-slate-950",
      )}
    >
      {quickFilters.map(({ key, icon: Icon }) => (
        <Tooltip key={key}>
          <TooltipTrigger asChild>
            <Button
              aria-label={t(key)}
              aria-pressed={active(key)}
              className={cn(
                "relative size-9 shrink-0 hover:bg-slate-800 hover:text-white",
                active(key) && "bg-blue-600 text-white hover:bg-blue-700",
              )}
              onClick={() => toggle(key)}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Icon className="size-4" />
              {inboxCounts &&
                [
                  "unread",
                  "noAdminReply",
                  "mine",
                  "unassigned",
                  "followUp",
                ].includes(key) &&
                inboxCounts[key as keyof typeof inboxCounts] > 0 && (
                  <span className="absolute -top-0.5 -right-1 rounded-full bg-rose-500 px-1 font-semibold text-[10px] text-white">
                    {inboxCounts[key as keyof typeof inboxCounts] > 99
                      ? "99+"
                      : inboxCounts[key as keyof typeof inboxCounts]}
                  </span>
                )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side={compact ? "bottom" : "right"}>
            {t(key)}
          </TooltipContent>
        </Tooltip>
      ))}
      {hasFilters && (
        <Button
          aria-label={t("resetFilters")}
          className="size-9 shrink-0 hover:bg-slate-800 hover:text-white"
          onClick={() => setFilters({})}
          size="icon"
          type="button"
          variant="ghost"
        >
          <RotateCcwIcon className="size-4" />
        </Button>
      )}
      <div className={cn("flex gap-1", !compact && "mt-auto flex-col pt-2")}>
        <Button
          aria-label={t(soundEnabled ? "soundOn" : "soundOff")}
          aria-pressed={soundEnabled}
          className="size-9 hover:bg-slate-800 hover:text-white"
          onClick={toggleSound}
          size="icon"
          type="button"
          variant="ghost"
        >
          {soundEnabled ? (
            <Volume2Icon className="size-4" />
          ) : (
            <VolumeXIcon className="size-4" />
          )}
        </Button>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              aria-label={t("shortcuts")}
              className="size-9 hover:bg-slate-800 hover:text-white"
              size="icon"
              type="button"
              variant="ghost"
            >
              <KeyboardIcon className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80" side={compact ? "bottom" : "right"}>
            <p className="mb-2 font-semibold">{t("shortcuts")}</p>
            {(
              [
                ["Alt+↑ / Alt+↓", "navigateShortcut"],
                ["Alt+1…9", "tagShortcut"],
                ["Ctrl/⌘+K", "searchShortcut"],
                ["Alt+O", "orderShortcut"],
                ["Alt+]", "panelShortcut"],
                ["/", "savedReplyShortcut"],
              ] as const
            ).map(([keys, label]) => (
              <p className="flex justify-between gap-3 py-1 text-xs" key={keys}>
                <kbd>{keys}</kbd>
                <span>{t(label)}</span>
              </p>
            ))}
          </PopoverContent>
        </Popover>
      </div>
    </nav>
  )
}
