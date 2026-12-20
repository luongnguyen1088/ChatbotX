"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  BellIcon,
  BellRingIcon,
  CornerUpLeftIcon,
  InboxIcon,
  KeyboardIcon,
  MailIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  PhoneIcon,
  PhoneOffIcon,
  PinIcon,
  SettingsIcon,
  StarIcon,
  UserCheckIcon,
  UserXIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import type { ConversationFilters } from "../chat/store/chat-store"
import { useChatStore } from "../chat/store/chat-store-provider"
import { desktopNotificationsEnabled } from "../chat/utils/desktop-notifications"

const quickFilters = [
  { key: "all", icon: InboxIcon },
  { key: "reminderDue", icon: BellRingIcon },
  { key: "pinned", icon: PinIcon },
  { key: "unread", icon: MailIcon },
  { key: "noAdminReply", icon: CornerUpLeftIcon },
  { key: "unassigned", icon: UserXIcon },
  { key: "mine", icon: UserCheckIcon },
  { key: "with_phone", icon: PhoneIcon },
  { key: "followUp", icon: StarIcon },
  { key: "message", icon: MessageSquareIcon },
  { key: "comment", icon: MessageCircleIcon },
  { key: "without_phone", icon: PhoneOffIcon },
] as const
export function ConversationQuickRail({
  compact: _compact = false,
  workspaceId,
}: {
  compact?: boolean
  workspaceId?: string
}) {
  const wave3a = useTranslations("inboxWave3a")
  const t = useTranslations("inboxUpgrade")
  const { filters, setFilters, inboxCounts, loadInboxCounts } = useChatStore(
    (state) => state,
  )
  useEffect(() => {
    if (workspaceId) {
      loadInboxCounts(workspaceId)
    }
  }, [workspaceId, loadInboxCounts])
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
      className="flex w-full min-w-0 shrink-0 items-center gap-1.5 overflow-x-auto pr-4 [mask-image:linear-gradient(to_right,black_90%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {quickFilters.map(({ key, icon: Icon }) => {
        const selected = active(key)
        const count =
          inboxCounts &&
          [
            "pinned",
            "reminderDue",
            "unread",
            "noAdminReply",
            "mine",
            "unassigned",
            "followUp",
          ].includes(key)
            ? inboxCounts[key as keyof typeof inboxCounts]
            : 0
        const countColor = selected
          ? "bg-white/20 text-white"
          : "bg-rose-500/15 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
        return (
          <Button
            aria-label={key === "pinned" ? wave3a("pinned") : t(key)}
            aria-pressed={selected}
            className={cn(
              "h-7 shrink-0 cursor-pointer gap-1.5 rounded-full px-2.5 font-medium text-[11px]",
              selected
                ? "bg-blue-600 text-white shadow-2xs hover:bg-blue-700 hover:text-white dark:hover:bg-blue-700"
                : "bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700",
            )}
            key={key}
            onClick={() => toggle(key)}
            type="button"
            variant="ghost"
          >
            <Icon className="size-3.5" />
            {key === "pinned"
              ? wave3a("pinned")
              : t(key === "all" ? "allShort" : key)}
            {!!count && count > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[10px] tabular-nums",
                  key === "reminderDue" ? "bg-red-500 text-white" : countColor,
                )}
              >
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Button>
        )
      })}
    </nav>
  )
}

export function InboxUtilityActions({
  workspaceId,
}: {
  workspaceId?: string
} = {}) {
  const wave2 = useTranslations("inboxWave2")
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    setDesktop(desktopNotificationsEnabled())
  }, [])
  async function toggleDesktop() {
    try {
      if (typeof Notification === "undefined") {
        toast.error(wave2("notificationsUnsupported"))
        return
      }
      if (!desktop && (await Notification.requestPermission()) !== "granted") {
        toast.error(wave2("notificationsDenied"))
        return
      }
      localStorage.setItem("chatbotx:desktop-notifications", String(!desktop))
      setDesktop(!desktop)
    } catch {
      toast.error(wave2("error"))
    }
  }
  const pass2 = useTranslations("inboxPass2")
  const t = useTranslations("inboxUpgrade")
  const { soundEnabled, toggleSound } = useChatStore((state) => state)
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {workspaceId && (
        <Button asChild className="size-7" size="icon" variant="ghost">
          <Link
            aria-label={wave2("inboxSettings")}
            href={`/space/${workspaceId}/settings/inbox-settings`}
            title={wave2("inboxSettings")}
          >
            <SettingsIcon className="size-4" />
          </Link>
        </Button>
      )}
      <Button
        aria-label={wave2("desktopNotifications")}
        aria-pressed={desktop}
        className="size-7"
        onClick={toggleDesktop}
        size="icon"
        title={wave2("desktopNotifications")}
        type="button"
        variant="ghost"
      >
        <BellIcon className={`size-4 ${desktop ? "text-blue-600" : ""}`} />
      </Button>
      <Button
        aria-label={t(soundEnabled ? "soundOn" : "soundOff")}
        aria-pressed={soundEnabled}
        className="size-7 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        onClick={toggleSound}
        size="icon"
        title={t(soundEnabled ? "soundOn" : "soundOff")}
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
            className="size-7 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            size="icon"
            title={t("shortcuts")}
            type="button"
            variant="ghost"
          >
            <KeyboardIcon className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80" side="bottom">
          {(
            [
              ["Alt+N", "noteShortcut"],
              ["Alt+R", "readShortcut"],
              ["Alt+S", "starShortcut"],
              ["Alt+E", "archiveShortcut"],
            ] as const
          ).map(([keys, label]) => (
            <p className="flex justify-between gap-3 py-1 text-xs" key={keys}>
              <kbd>{keys}</kbd>
              <span>{pass2(label)}</span>
            </p>
          ))}
          <p className="mb-2 font-semibold">{t("shortcuts")}</p>
          {(
            [
              ["Alt+\u2191 / Alt+\u2193", "navigateShortcut"],
              ["Alt+1\u20269", "tagShortcut"],
              ["Ctrl/\u2318+K", "searchShortcut"],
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
  )
}
