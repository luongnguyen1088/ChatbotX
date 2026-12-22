"use client"

import { Card, CardContent } from "@chatbotx.io/ui/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@chatbotx.io/ui/components/ui/chart"
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart as RC,
} from "recharts"
import ChartHeader from "./chart-header"
import { OPACITY } from "./constants"

type RadarData = {
  name: string
  value: number
  fullMark?: number
}

export interface CustomRadarChartProps {
  data: Array<{ name: string; value: number }>
  emptyText?: string
  helpText?: string
  title: string
  valueLabel: string
}

export function RadarChart({
  title,
  valueLabel,
  data,
  emptyText = "\u2014",
  helpText,
}: CustomRadarChartProps) {
  const maxValue = data.reduce(
    (max, item) => (item.value > max ? item.value : max),
    0,
  )
  const chartData: RadarData[] = data.map((item) => ({
    ...item,
    fullMark: maxValue,
  }))

  return (
    <Card className="h-full min-w-0 flex-1">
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
            <RC data={chartData}>
              <PolarGrid className="stroke-border/60" gridType="circle" />
              <PolarAngleAxis
                className="text-xs"
                dataKey="name"
                tickLine={false}
              />
              <PolarRadiusAxis
                angle={90}
                axisLine={false}
                className="text-xs"
                domain={[0, maxValue || 1]}
                tickLine={false}
              />
              <Radar
                dataKey="value"
                fill="var(--color-chart-1)"
                fillOpacity={OPACITY}
                stroke="var(--color-chart-1)"
              />
              <ChartTooltip content={<ChartTooltipContent />} />
            </RC>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
