"use client"

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@chatbotx.io/ui/components/ui/tabs"
import { useTranslations } from "next-intl"
import { AdminsAnalysis } from "./charts/admins-analysis"
import { AllContactsByChannelChart } from "./charts/all-contacts-by-channel-chart"
import { ArchivedConversationChart } from "./charts/archived-conversation-chart"
import { AssignedConversationsByAdminChart } from "./charts/assigned-conversations-by-admin-chart"
import { AssignedConversationsChart } from "./charts/assigned-conversations-chart"
import { BlockedContactsChart } from "./charts/blocked-contacts-chart"
import { BotMessagesByResultChart } from "./charts/bot-messages-by-result-chart"
import { ContactCountsChart } from "./charts/contact-counts-chart"
import { ContactsByChannelChart } from "./charts/contacts-by-channel-chart"
import { ContactsByCountryChart } from "./charts/contacts-by-country-chart"
import { ContactsBySourceChart } from "./charts/contacts-by-source-chart"
import { ConversationsMovedChart } from "./charts/conversations-moved-chart"
import { FollowUpConversations } from "./charts/follow-up-conversations"
import { MessagesBySenderChart } from "./charts/messages-by-sender-chart"
import { MessagesSentByAdminsChart } from "./charts/messages-sent-by-admins-chart"
import { NewContactCountsChart } from "./charts/new-contact-counts-chart"
import { UniqueConversationsByAdminChart } from "./charts/unique-conversations-by-admin-chart"

export function DashboardTabs() {
  const t = useTranslations("analytics.tabs")
  return (
    <Tabs className="min-w-0" defaultValue="overview">
      <div className="max-w-full overflow-x-auto">
        <TabsList className="w-fit px-3 [&>div]:gap-4">
          <TabsTrigger className="py-3" value="overview">
            {t("overview")}
          </TabsTrigger>
          <TabsTrigger className="py-3" value="contacts">
            {t("contacts")}
          </TabsTrigger>
          <TabsTrigger className="py-3" value="conversations">
            {t("conversations")}
          </TabsTrigger>
          <TabsTrigger className="py-3" value="team">
            {t("team")}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="overview">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ContactCountsChart />
          <NewContactCountsChart />
          <BotMessagesByResultChart />
          <MessagesBySenderChart />
          <AllContactsByChannelChart />
          <ContactsBySourceChart />
        </div>
      </TabsContent>
      <TabsContent value="contacts">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ContactCountsChart />
          <NewContactCountsChart />
          <AllContactsByChannelChart />
          <ContactsByChannelChart />
          <ContactsBySourceChart />
          <ContactsByCountryChart />
          <BlockedContactsChart />
        </div>
      </TabsContent>
      <TabsContent value="conversations">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <BotMessagesByResultChart />
          <MessagesBySenderChart />
          <ConversationsMovedChart />
          <AssignedConversationsChart />
          <FollowUpConversations />
          <ArchivedConversationChart />
        </div>
      </TabsContent>
      <TabsContent value="team">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AdminsAnalysis />
          <UniqueConversationsByAdminChart />
          <MessagesSentByAdminsChart />
          <AssignedConversationsByAdminChart />
        </div>
      </TabsContent>
    </Tabs>
  )
}
