"use client"

import { Card, CardContent } from "@chatbotx.io/ui/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartTooltip,
  ChartTooltipContent,
} from "@chatbotx.io/ui/components/ui/chart"
import { Bar, BarChart as BC, CartesianGrid, XAxis, YAxis } from "recharts"
import ChartHeader from "./chart-header"
import { COLORS } from "./constants"

type BarValue = {
  label: string
  value: number
}

type DataItem = {
  name: string
  value: BarValue[]
}

type BarChartProps = {
  title: string
  data: DataItem[]
  emptyText?: string
  helpText?: string
}

export default function BarChart({
  title,
  data,
  helpText,
  emptyText = "\u2014",
}: BarChartProps) {
  const barLabels = Array.from(
    new Set(data.flatMap((item) => item.value.map((v) => v.label))),
  )
  const chartData = data.map((item) => {
    const obj: Record<string, number | string> = { name: item.name }
    for (const v of item.value) {
      obj[v.label] = v.value
    }
    return obj
  })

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
            config={Object.fromEntries(barLabels.map((l) => [l, { label: l }]))}
          >
            <BC data={chartData}>
              <CartesianGrid
                className="stroke-border/60"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                axisLine={false}
                className="text-xs"
                dataKey="name"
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
              {barLabels.map((label, index) => (
                <Bar
                  dataKey={label}
                  fill={COLORS[index % COLORS.length]}
                  key={label}
                />
              ))}
              <ChartTooltip content={<ChartTooltipContent />} />
              {data[0]?.value.length > 1 && <ChartLegend />}
            </BC>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
