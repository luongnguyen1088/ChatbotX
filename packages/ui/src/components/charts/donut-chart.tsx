"use client"

import { Card, CardContent } from "@chatbotx.io/ui/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartTooltip,
  ChartTooltipContent,
} from "@chatbotx.io/ui/components/ui/chart"
import { Cell, PieChart as PC, Pie } from "recharts"
import ChartHeader from "./chart-header"
import { COLORS } from "./constants"

export interface DonutChartProps {
  data: Array<{ name: string; value: number; color?: string }>
  emptyText?: string
  helpText?: string
  title: string
  valueLabel: string
}

export function DonutChart({
  title,
  valueLabel,
  data,
  emptyText = "\u2014",
  helpText,
}: DonutChartProps) {
  const chartData = data

  return (
    <Card className="h-full min-w-0 flex-1">
      <ChartHeader helpText={helpText} title={title} />
      <CardContent>
        <ChartContainer
          className="aspect-auto h-[260px] w-full"
          config={{ value: { label: valueLabel } }}
        >
          <PC>
            {data.length === 0 && (
              <text
                className="fill-muted-foreground text-sm"
                dominantBaseline="middle"
                textAnchor="middle"
                x="50%"
                y="50%"
              >
                {emptyText}
              </text>
            )}
            <Pie
              cx="50%"
              cy="50%"
              data={chartData}
              dataKey="value"
              innerRadius={60}
              nameKey="name"
              outerRadius={100}
            >
              {chartData.map((entry, index) => (
                <Cell
                  fill={entry.color || COLORS[index % COLORS.length]}
                  key={`cell-${
                    // biome-ignore lint/suspicious/noArrayIndexKey: wip
                    index
                  }`}
                />
              ))}
            </Pie>
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend />
          </PC>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
