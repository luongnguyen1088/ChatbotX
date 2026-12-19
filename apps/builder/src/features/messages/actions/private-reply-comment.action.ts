"use server"

import {
  broadcastToWorkspaceParty,
  contactInboxService,
  conversationService,
  findMessengerIntegrationByInboxId,
} from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { createMessageRepository } from "@chatbotx.io/database/repositories"
import {
  type MessengerAuthValue,
  sendPrivateReply,
} from "@chatbotx.io/integration-messenger"
import { RealtimeEventType } from "@chatbotx.io/partysocket-config"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceActionClient } from "@/lib/safe-action"

export const privateReplyCommentAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .inputSchema(
    z.object({
      messageId: zodBigintAsString(),
      createdAt: z.coerce.date(),
      text: z.string().trim().min(1).max(2000),
    }),
  )
  .action(
    async ({
      bindArgsParsedInputs: [workspaceId, conversationId],
      parsedInput,
      ctx,
    }) => {
      const conversation = await conversationService.findByOrFail({
        where: { id: conversationId, workspaceId },
      })
      const repository = await createMessageRepository()
      const message = await repository.findById({
        id: parsedInput.messageId,
        createdAt: parsedInput.createdAt,
        workspaceId,
      })
      if (
        !message ||
        message.conversationId !== conversation.id ||
        message.type !== "comment" ||
        !message.sourceId
      ) {
        throw new ChatbotXException("Comment not found")
      }
      const contactInbox = await contactInboxService.findByUncached({
        where: {
          id: message.contactInboxId,
          contactId: conversation.contactId,
          channel: "messenger",
        },
      })
      if (!contactInbox) {
        throw new ChatbotXException("Messenger inbox not found")
      }
      const integration = await findMessengerIntegrationByInboxId(
        contactInbox.inboxId,
      )
      if (integration.workspaceId !== workspaceId) {
        throw new ChatbotXException("Messenger integration not found")
      }
      const result = await sendPrivateReply(
        integration.auth as MessengerAuthValue,
        message.sourceId,
        parsedInput.text,
      )
      const activity = await repository.create({
        workspaceId,
        conversationId,
        contactInboxId: contactInbox.id,
        messageType: "activity",
        senderType: "user",
        senderId: ctx.user.id,
        contentType: "text",
        text: parsedInput.text,
        contentAttributes: {
          privateReply: true,
          commentId: message.sourceId,
          sourceId: result.message_id,
          authorName: ctx.user.name,
        },
      })
      await broadcastToWorkspaceParty(workspaceId, {
        eventType: RealtimeEventType.messageCreated,
        data: activity,
      })
      return { success: true }
    },
  )
