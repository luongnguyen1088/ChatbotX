import {
  claimDueTagFollowups,
  markTagFollowupDeliveryResult,
  renderVietnameseTemplate,
} from "@chatbotx.io/business"
import { ChatJobAction, chatQueue } from "@chatbotx.io/worker-config"
import { logger } from "../../lib/logger"

export async function scanTagFollowups() {
  // The service holds a transaction advisory lock while claiming; enqueue only after commit.
  const claimed = await claimDueTagFollowups()
  for (const [idx, item] of claimed.entries()) {
    const { delivery, rule, conversation, contactInbox, contact } = item
    const metadata = {
      type: "updateStatus" as const,
      tagFollowupRuleId: rule.id,
      tagFollowupDeliveryId: delivery.id,
    }
    try {
      await chatQueue.add(
        ChatJobAction.sendChatMessage,
        {
          type: ChatJobAction.sendChatMessage,
          data: {
            conversation,
            contactInbox,
            text: renderVietnameseTemplate(rule.messageText, contact),
            url: rule.imageUrl ?? undefined,
            metadata,
          },
        },
        {
          delay: idx * 300,
          jobId: `tag-followup-${delivery.id}`,
          removeOnComplete: { age: 86_400, count: 10_000 },
        },
      )
    } catch (err) {
      logger.error(
        { err, deliveryId: delivery.id },
        "Failed to enqueue tag follow-up",
      )
      await markTagFollowupDeliveryResult({
        deliveryId: delivery.id,
        ruleId: rule.id,
        workspaceId: rule.workspaceId,
        status: "failed",
        errorMessage: err instanceof Error ? err.message : String(err),
      })
      continue
    }
    await markTagFollowupDeliveryResult({
      deliveryId: delivery.id,
      ruleId: rule.id,
      workspaceId: rule.workspaceId,
      status: "sent",
    })
  }
}
