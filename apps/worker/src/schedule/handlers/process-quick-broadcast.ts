import {
  claimQuickBroadcastBatch,
  finalizeQuickBroadcastIfDone,
  markQuickBroadcastRecipientResult,
  renderVietnameseTemplate,
} from "@chatbotx.io/business"
import {
  ChatJobAction,
  chatQueue,
  ScheduleJobData,
  scheduleQueue,
} from "@chatbotx.io/worker-config"
import { logger } from "../../lib/logger"

export async function processQuickBroadcast(quickBroadcastId: string) {
  const { broadcast, items } = await claimQuickBroadcastBatch(
    quickBroadcastId,
    50,
  )
  for (const [idx, item] of items.entries()) {
    const { recipient, conversation, contactInbox, contact } = item
    const metadata = {
      type: "updateStatus" as const,
      quickBroadcastId,
      quickBroadcastRecipientId: recipient.id,
    }
    try {
      const images = broadcast.imageUrls
      await chatQueue.add(
        ChatJobAction.sendChatMessage,
        {
          type: ChatJobAction.sendChatMessage,
          data: {
            conversation,
            contactInbox,
            text: renderVietnameseTemplate(broadcast.messageText, contact),
            url: images[0],
            metadata,
          },
        },
        {
          delay: idx * 300,
          jobId: `quick-broadcast-${recipient.id}-0`,
          removeOnComplete: { age: 86_400, count: 10_000 },
        },
      )
      for (const [imageIndex, url] of images.slice(1).entries()) {
        await chatQueue.add(
          ChatJobAction.sendChatMessage,
          {
            type: ChatJobAction.sendChatMessage,
            data: { conversation, contactInbox, url, metadata },
          },
          {
            delay: idx * 300 + (imageIndex + 1) * 300,
            jobId: `quick-broadcast-${recipient.id}-${imageIndex + 1}`,
            removeOnComplete: { age: 86_400, count: 10_000 },
          },
        )
      }
    } catch (err) {
      logger.error(
        { err, quickBroadcastId, recipientId: recipient.id },
        "Failed to enqueue quick broadcast recipient",
      )
      await markQuickBroadcastRecipientResult({
        recipientId: recipient.id,
        quickBroadcastId,
        status: "failed",
        errorMessage: err instanceof Error ? err.message : String(err),
      })
      continue
    }
    await markQuickBroadcastRecipientResult({
      recipientId: recipient.id,
      quickBroadcastId,
      status: "sent",
    })
  }
  const { hasMorePending } =
    await finalizeQuickBroadcastIfDone(quickBroadcastId)
  if (hasMorePending) {
    await scheduleQueue.add(
      ScheduleJobData.processQuickBroadcast,
      {
        type: ScheduleJobData.processQuickBroadcast,
        data: { quickBroadcastId },
      },
      {
        delay: 2000,
        jobId: `quick-broadcast-${quickBroadcastId}-${Date.now()}`,
      },
    )
  }
}
