"use client"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@chatbotx.io/ui/components/ui/accordion"
import { useSearchParams } from "next/navigation"
import { type ReactNode, useState } from "react"
import { InboxIcon } from "@/features/inboxes/components/inbox-icon"
import {
  ChannelSetupCenter,
  type ChannelSetupSummary,
  type SetupChannel,
} from "./channel-setup-center"
export type ChannelSlots = {
  whatsapp: ReactNode
  messenger: ReactNode
  instagram: ReactNode
  zalo: ReactNode
  telegram: ReactNode
  tiktok: ReactNode
  webchat: ReactNode
  smtp: ReactNode
}
export function ChannelsSettingsShell({
  summary,
  ...slots
}: ChannelSlots & { summary: ChannelSetupSummary }) {
  const searchParams = useSearchParams()
  const [openChannel, setOpenChannel] = useState(
    searchParams.get("channel") ?? "",
  )
  const select = (channel: SetupChannel) => {
    setOpenChannel(channel)
    requestAnimationFrame(() =>
      document
        .getElementById(`channel-section-${channel}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    )
  }
  return (
    <>
      <ChannelSetupCenter onSelectChannel={select} summary={summary} />
      <Accordion
        className="w-full"
        collapsible
        onValueChange={setOpenChannel}
        type="single"
        value={openChannel}
      >
        {(
          [
            "whatsapp",
            "messenger",
            "instagram",
            "zalo",
            "telegram",
            "tiktok",
            "webchat",
            "smtp",
          ] as const
        ).map((channel) => (
          <AccordionItem
            className="scroll-mt-4"
            id={`channel-section-${channel}`}
            key={channel}
            value={channel}
          >
            <AccordionTrigger className="rounded-none px-4 hover:bg-muted">
              <InboxIcon channel={channel} />
            </AccordionTrigger>
            <AccordionContent className="p-4">
              {slots[channel]}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </>
  )
}
