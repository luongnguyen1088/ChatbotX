"use client"

import { Card, CardContent } from "@chatbotx.io/ui/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@chatbotx.io/ui/components/ui/chart"
import { useId } from "react"
import { AreaChart as AC, Area, CartesianGrid, XAxis, YAxis } from "recharts"
import ChartHeader from "./chart-header"

type AreaChartProps = {
  title: string
  valueLabel: string
  data: Array<{ label: string; value: number }>
  emptyText?: string
  helpText?: string
}

export default function AreaChart({
  title,
  valueLabel,
  data,
  emptyText = "\u2014",
  helpText,
}: AreaChartProps) {
  const gradientId = `area-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  return (
    <Card className="h-full min-w-0">
      <ChartHeader helpText={helpText} title={title} />

      <CardContent>
        {data.length === 0 ? (
          <div className="flex h-[260px] items-center justify-center text-muted-foreground text-sm">
            {emptyText}
          </div>
        ) : (
          <ChartContainer
            className="aspect-auto h-[260px] w-full"
            config={{
              value: { label: valueLabel },
            }}
          >
            <AC data={data}>
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-chart-1)"
                    stopOpacity={0.3}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-chart-1)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                className="stroke-border/60"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                axisLine={false}
                className="text-xs"
                dataKey="label"
                tickLine={false}
                tickMargin={8}
              />
              <YAxis
                axisLine={false}
                className="text-xs"
                tickLine={false}
                tickMargin={8}
                width="auto"
              />
              <Area
                dataKey="value"
                fill={`url(#${gradientId})`}
                stroke="var(--color-chart-1)"
                type="monotone"
              />
              <ChartTooltip content={<ChartTooltipContent />} />
            </AC>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
