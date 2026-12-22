"use client"

import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Calendar } from "@chatbotx.io/ui/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  endOfDay,
  endOfMonth,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns"
import { Calendar1Icon, CheckIcon, RotateCwIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { useAnalysisStore } from "../provider/analysis-store-context"
import {
  type AnalysisFilterSchema,
  analysisFilterSchema,
  type PresetOption,
} from "../schemas"

type DateRangeResult = {
  from: Date
  to: Date
}

export type AnalysisFilterFormProps = {
  showHeader?: boolean
  title?: string
  description?: string
  initialFrom?: number
  initialTo?: number
  defaultPreset?: PresetOption
  workspaceCreatedAt?: Date
  onChange?: (range: DateRangeResult) => void
  onSubmit?: (range: DateRangeResult) => void
}

function getTodayRange(): DateRangeResult {
  const today = new Date()

  return { from: startOfDay(today), to: endOfDay(today) }
}

function getYesterdayRange(): DateRangeResult {
  const today = new Date()
  const yesterday = subDays(today, 1)

  return { from: startOfDay(yesterday), to: endOfDay(yesterday) }
}

function getLast7DaysRange(): DateRangeResult {
  const today = new Date()
  const start = subDays(today, 6)

  return { from: startOfDay(start), to: endOfDay(today) }
}

function getLast30DaysRange(): DateRangeResult {
  const today = new Date()
  const start = subDays(today, 29)

  return { from: startOfDay(start), to: endOfDay(today) }
}

function getThisMonthRange(): DateRangeResult {
  const today = new Date()
  const start = startOfMonth(today)
  const end = endOfMonth(today)

  return { from: start, to: end }
}

function getLastMonthRange(): DateRangeResult {
  const today = new Date()
  const start = startOfMonth(subMonths(today, 1))
  const end = endOfMonth(start)

  return { from: start, to: end }
}

// 2020 aligns with the earliest TimescaleDB hypertable partition; data before
// this date is not expected to exist and a wider floor wastes partition scans.
const LIFETIME_FLOOR = new Date("2020-01-01T00:00:00.000Z")

function getLifeTimeRange(workspaceCreatedAt?: Date): DateRangeResult {
  const floor =
    workspaceCreatedAt && workspaceCreatedAt > LIFETIME_FLOOR
      ? workspaceCreatedAt
      : LIFETIME_FLOOR
  return { from: startOfDay(floor), to: endOfDay(new Date()) }
}

export default function AnalysisFilterForm({
  showHeader = false,
  title,
  description,
  initialFrom,
  initialTo,
  defaultPreset = "today",
  workspaceCreatedAt,
  onChange,
}: AnalysisFilterFormProps) {
  const t = useTranslations()
  const locale = useLocale()

  const {
    setRange: setAnalysisRange,
    loadAnalysisData,
    loading,
    from,
    to,
  } = useAnalysisStore((state) => state)

  const form = useForm<AnalysisFilterSchema>({
    resolver: zodResolver(analysisFilterSchema),
    defaultValues: {
      preset: defaultPreset,
      ...getLast7DaysRange(),
    },
  })

  const [preset, setPreset] = useState<PresetOption>(defaultPreset)
  const [dialogOpen, setDialogOpen] = useState<boolean>(false)
  const [customRange, setCustomRange] = useState<
    { from: Date | undefined; to?: Date } | undefined
  >(undefined)

  const initialRange: DateRangeResult | null = useMemo(() => {
    if (typeof initialFrom === "number" && typeof initialTo === "number") {
      return { from: new Date(initialFrom), to: new Date(initialTo) }
    }
    switch (defaultPreset) {
      case "today":
        return getTodayRange()
      case "yesterday":
        return getYesterdayRange()
      case "last7":
        return getLast7DaysRange()
      case "last30":
        return getLast30DaysRange()
      case "thisMonth":
        return getThisMonthRange()
      case "lastMonth":
        return getLastMonthRange()
      case "lifeTime":
        return getLifeTimeRange(workspaceCreatedAt)
      default:
        return null
    }
  }, [initialFrom, initialTo, defaultPreset, workspaceCreatedAt])

  const [range, setRange] = useState<DateRangeResult | null>(initialRange)

  const rangeText = useMemo(() => {
    if (!range) {
      return t("analytics.selectRange")
    }
    const fromDate = new Date(range.from)
    const toDate = new Date(range.to)
    const options: Intl.DateTimeFormatOptions = {
      month: "short",
      day: "numeric",
      year: "numeric",
    }
    if (fromDate.toDateString() === toDate.toDateString()) {
      return fromDate.toLocaleDateString(locale, options)
    }
    return `${fromDate.toLocaleDateString(
      locale,
      options,
    )} - ${toDate.toLocaleDateString(locale, options)}`
  }, [range, locale, t])

  const applyRange = (r: DateRangeResult) => {
    setRange(r)
    onChange?.(r)
    setAnalysisRange(r)
    form.setValue("from", r.from, { shouldDirty: true })
    form.setValue("to", r.to, { shouldDirty: true })
  }

  const handlePresetChange = (value: PresetOption) => {
    if (value === "custom") {
      setCustomRange(range ?? undefined)
      setDialogOpen(true)
      return
    }
    setPreset(value)
    if (value === "today") {
      applyRange(getTodayRange())
      return
    }
    if (value === "yesterday") {
      applyRange(getYesterdayRange())
      return
    }
    if (value === "last7") {
      applyRange(getLast7DaysRange())
      return
    }
    if (value === "last30") {
      applyRange(getLast30DaysRange())
    }
    if (value === "thisMonth") {
      applyRange(getThisMonthRange())
    }
    if (value === "lastMonth") {
      applyRange(getLastMonthRange())
    }
    if (value === "lifeTime") {
      applyRange(getLifeTimeRange(workspaceCreatedAt))
    }
  }

  const canApplyCustom = !!(customRange?.from && customRange?.to)

  const clearRange = () => {
    setCustomRange(undefined)
    // form.setValue("from", , { shouldDirty: true })
    // form.setValue("to", "", { shouldDirty: true })
  }

  return (
    <Form {...form}>
      <form
        className={
          showHeader
            ? "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            : "flex items-end justify-end gap-3"
        }
        onSubmit={(event) => event.preventDefault()}
      >
        {showHeader && (
          <div className="min-w-0 space-y-1">
            <h1 className="font-semibold text-xl tracking-tight">
              {title ?? t("fields.analytics.label")}
            </h1>
            <p className="text-muted-foreground text-sm">
              {description ?? t("analytics.dashboardDescription")}
            </p>
            <p className="text-muted-foreground text-xs tabular-nums">
              {from.toLocaleDateString(locale)} -{" "}
              {to.toLocaleDateString(locale)}
            </p>
          </div>
        )}
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                aria-label={t("analytics.refresh")}
                disabled={loading}
                onClick={() => loadAnalysisData()}
                size="icon"
                type="button"
                variant="outline"
              >
                <RotateCwIcon
                  className={loading ? "animate-spin" : undefined}
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("analytics.refresh")}</TooltipContent>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label={t("analytics.dateRange")}
                className="max-w-full [&>svg]:shrink-0"
                id="date-range-preset"
                type="button"
                variant="outline"
              >
                <Calendar1Icon />
                {preset === "today" && t("fields.today.label")}
                {preset === "yesterday" && t("fields.yesterday.label")}
                {preset === "last7" && t("fields.last7days.label")}
                {preset === "last30" && t("fields.last30days.label")}
                {preset === "thisMonth" && t("fields.thisMonth.label")}
                {preset === "lastMonth" && t("fields.lastMonth.label")}
                {preset === "lifeTime" && t("fields.lifeTime.label")}
                {preset === "custom" && (
                  <span className="truncate">{rangeText}</span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className={preset === "today" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("today")}
                >
                  <CheckIcon
                    className={
                      preset === "today" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.today.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "yesterday" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("yesterday")}
                >
                  <CheckIcon
                    className={
                      preset === "yesterday" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.yesterday.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "last7" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("last7")}
                >
                  <CheckIcon
                    className={
                      preset === "last7" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.last7days.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "last30" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("last30")}
                >
                  <CheckIcon
                    className={
                      preset === "last30" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.last30days.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "thisMonth" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("thisMonth")}
                >
                  <CheckIcon
                    className={
                      preset === "thisMonth" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.thisMonth.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "lastMonth" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("lastMonth")}
                >
                  <CheckIcon
                    className={
                      preset === "lastMonth" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.lastMonth.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "lifeTime" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("lifeTime")}
                >
                  <CheckIcon
                    className={
                      preset === "lifeTime" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.lifeTime.label")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={preset === "custom" ? "bg-accent" : undefined}
                  onClick={() => handlePresetChange("custom")}
                >
                  <CheckIcon
                    className={
                      preset === "custom" ? "size-4" : "invisible size-4"
                    }
                  />
                  {t("fields.customRange.label")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Hidden fields bound to form for consumers; numbers as requested */}
        <InputField formItemClassName="hidden" name="from" type="hidden" />
        <InputField formItemClassName="hidden" name="to" type="hidden" />

        {/* Custom range dialog */}
        <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("fields.customRange.label")}</DialogTitle>
            </DialogHeader>
            <div className="p-1">
              <Calendar
                className="w-full"
                disabled={{ after: new Date() }}
                mode="range"
                numberOfMonths={1}
                onSelect={setCustomRange}
                selected={customRange}
                showOutsideDays
              />
            </div>
            <DialogFooter>
              <Button onClick={clearRange} type="button" variant="ghost">
                {t("actions.clear")}
              </Button>
              <Button
                disabled={!canApplyCustom}
                onClick={() => {
                  const fromDate = customRange?.from
                  if (!fromDate) {
                    return
                  }
                  const toDate = customRange?.to
                  if (!toDate) {
                    return
                  }
                  const r: DateRangeResult = {
                    from: startOfDay(fromDate),
                    to: endOfDay(toDate),
                  }
                  setPreset("custom")
                  applyRange(r)
                  setDialogOpen(false)
                }}
                type="button"
              >
                {t("actions.continue")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </form>
    </Form>
  )
}
