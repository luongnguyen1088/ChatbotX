"use client"
import { format, isToday } from "date-fns"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
export function ReminderPill({
  at,
  note,
}: {
  at?: Date | string | null
  note?: string | null
}) {
  const t = useTranslations("inboxWave2")
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  if (!at) {
    return null
  }
  const date = new Date(at)
  if (!Number.isFinite(date.getTime())) {
    return null
  }
  const due = date.getTime() <= now
  return (
    <span
      aria-label={t(due ? "reminderDue" : "reminderUpcoming")}
      className={`inline-flex items-center gap-1 rounded-full border px-1.5 text-[10px] tabular-nums ${due ? "border-red-200 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" : "border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}
      role="status"
      title={note ?? undefined}
    >
      <span
        className={`size-1.5 rounded-full bg-current ${due ? "motion-safe:animate-pulse" : ""}`}
      />
      {format(date, isToday(date) ? "HH:mm" : "dd/MM HH:mm")}
    </span>
  )
}
