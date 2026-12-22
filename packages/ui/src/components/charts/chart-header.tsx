"use client"

import { CardHeader, CardTitle } from "@chatbotx.io/ui/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@chatbotx.io/ui/components/ui/tooltip"
import { InfoIcon } from "lucide-react"

type ChartHeaderProps = {
  title: string
  helpText?: string
}

export default function ChartHeader({ title, helpText }: ChartHeaderProps) {
  return (
    <CardHeader>
      <div className="flex items-center gap-2">
        <CardTitle className="font-semibold text-sm">{title}</CardTitle>
        {helpText && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                aria-label={helpText}
                className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                type="button"
              >
                <InfoIcon className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs leading-relaxed">
              <p>{helpText}</p>
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </CardHeader>
  )
}
