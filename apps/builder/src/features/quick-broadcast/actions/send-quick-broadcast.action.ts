"use server"
import { createQuickBroadcast } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { ScheduleJobData, scheduleQueue } from "@chatbotx.io/worker-config"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"
import { quickBroadcastSchema } from "../schema"
export const sendQuickBroadcastAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(quickBroadcastSchema)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { scope, user } = await getCurrentMemberInboxScope(workspaceId)
    const broadcast = await createQuickBroadcast({
      ...parsedInput,
      workspaceId,
      createdByUserId: user.id,
      allowedInboxIds: scope.allowedInboxIds,
    })
    if (!broadcast) {
      throw new Error("Campaign could not be created")
    }
    await scheduleQueue.add(
      ScheduleJobData.processQuickBroadcast,
      {
        type: ScheduleJobData.processQuickBroadcast,
        data: { quickBroadcastId: broadcast.id },
      },
      { jobId: `quick-broadcast-${broadcast.id}-init` },
    )
    return broadcast
  })
