"use server"

import {
  broadcastToWorkspaceParty,
  conversationService,
  resolveTenantSettings,
  uploadExternalInboxImages,
} from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { getPublicFileUrl } from "@chatbotx.io/business/utils"
import { db, eq, findOrFail } from "@chatbotx.io/database/client"
import { createMessageRepository } from "@chatbotx.io/database/repositories"
import {
  contactInboxModel,
  conversationModel,
} from "@chatbotx.io/database/schema"
import type {
  ContactInboxModel,
  ConversationModel,
  UserModel,
} from "@chatbotx.io/database/types"
import { type UploadedFile, uploadMultipleFiles } from "@chatbotx.io/filesystem"
import { RealtimeEventType } from "@chatbotx.io/partysocket-config"
import { zodBigintAsString } from "@chatbotx.io/utils"
import {
  ChatJobAction,
  chatQueue,
  IntegrationJobAction,
  integrationQueue,
} from "@chatbotx.io/worker-config"
import { workspaceActionClient } from "@/lib/safe-action"
import {
  type CreateMessageRequest,
  createMessageRequest,
} from "../schema/mutation"

export const createMessageAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .inputSchema(createMessageRequest)
  .action(async (props) => {
    const {
      bindArgsParsedInputs: [workspaceId, conversationId],
      parsedInput,
      ctx,
    } = props

    const conversation = await findOrFail({
      table: conversationModel,
      where: {
        id: conversationId,
        workspaceId,
      },
      message: "Conversation not found",
    })

    const contactInbox = await db.query.contactInboxModel.findFirst({
      where: {
        contactId: conversation.contactId,
        inboxId: parsedInput.inboxId ? parsedInput.inboxId : undefined,
      },
      orderBy: {
        lastMessageAt: "desc",
      },
    })
    if (!contactInbox) {
      throw new ChatbotXException("Inbox not found")
    }

    return createMessage({
      conversation,
      contactInbox,
      parsedInput,
      user: ctx.user,
    })
  })

export const createMessage = async (props: {
  conversation: ConversationModel
  contactInbox: ContactInboxModel
  parsedInput: CreateMessageRequest
  user?: UserModel
}) => {
  const { conversation, parsedInput, user, contactInbox } = props

  if (parsedInput.isInternalNote) {
    if (!("text" in parsedInput && parsedInput.text?.trim())) {
      throw new ChatbotXException("Internal note requires text")
    }
    const repository = await createMessageRepository()
    const message = await repository.create({
      workspaceId: conversation.workspaceId,
      conversationId: conversation.id,
      contactInboxId: contactInbox.id,
      messageType: "activity",
      senderType: "user",
      senderId: user?.id ?? null,
      contentType: "text",
      text: parsedInput.text.trim(),
      contentAttributes: {
        internalNote: true,
        authorName: user?.name ?? user?.email ?? "Agent",
      },
    })
    await broadcastToWorkspaceParty(conversation.workspaceId, {
      eventType: RealtimeEventType.messageCreated,
      data: { ...message, clientId: parsedInput.clientId, attachments: [] },
    })
    return {
      ...message,
      attachments: [],
      claimedAssigneeUserId: null,
      assignment: undefined,
    }
  }

  if ("flowId" in parsedInput) {
    await integrationQueue.add(IntegrationJobAction.sendFlow, {
      type: IntegrationJobAction.sendFlow,
      data: {
        conversationId: conversation,
        contactInboxId: contactInbox,
        flowId: parsedInput.flowId,
        nodeId: parsedInput.nodeId,
        sendFrom: "inbox",
      },
    })
    return null
  }

  const { storageUrl } = await resolveTenantSettings({
    workspaceId: conversation.workspaceId,
  })

  let uploadedFiles: UploadedFile[] = []
  if ("files" in parsedInput && parsedInput.files.length > 0) {
    uploadedFiles = await uploadMultipleFiles(
      parsedInput.files,
      `public/space/${conversation.workspaceId}/conversations/${conversation.id}`,
    )
  }

  if (parsedInput.externalAttachments?.length) {
    const externalFiles = await uploadExternalInboxImages(
      parsedInput.externalAttachments,
      `public/space/${conversation.workspaceId}/conversations/${conversation.id}`,
    )
    uploadedFiles.push(...externalFiles)
  }

  const repository = await createMessageRepository()

  const parentId = parsedInput.replyToMessageId ?? null

  const now = new Date()
  const messageInput = {
    text: "text" in parsedInput ? parsedInput.text : null,
    messageType: "outgoing" as const,
    workspaceId: conversation.workspaceId,
    conversationId: conversation.id,
    senderType: user ? ("user" as const) : ("api" as const),
    senderId: user?.id ?? null,
    contactInboxId: contactInbox.id,
    contentType: "text" as const,
    createdAt: now,
    type: parsedInput.replyToMessageId
      ? ("comment" as const)
      : ("message" as const),
    parentId,
    contentAttributes: null,
  }

  const attachmentInputs = uploadedFiles.map((file) => ({
    workspaceId: conversation.workspaceId,
    conversationId: conversation.id,
    ...file,
  }))

  const message =
    attachmentInputs.length > 0
      ? await repository.createWithAttachments(messageInput, attachmentInputs)
      : await repository.create(messageInput)

  await db
    .update(conversationModel)
    .set({
      agentLastReadAt: now,
      lastActivityAt: now,
      adminRepliedAt: now,
    })
    .where(eq(conversationModel.id, conversation.id))

  await db
    .update(contactInboxModel)
    .set({ lastMessageAt: message.createdAt })
    .where(eq(contactInboxModel.id, contactInbox.id))

  const attachments =
    "attachments" in message && Array.isArray(message.attachments)
      ? message.attachments
      : []
  const messageWithAttachments = {
    ...message,
    attachments: attachments.map((attachment) => ({
      ...attachment,
      url: getPublicFileUrl(attachment.originPath, storageUrl),
    })),
  }

  const promises: Promise<unknown>[] = [
    chatQueue.add(ChatJobAction.broadcastEvent, {
      type: ChatJobAction.broadcastEvent,
      data: {
        workspaceId: messageWithAttachments.workspaceId,
        event: {
          eventType: RealtimeEventType.messageCreated,
          data: {
            ...messageWithAttachments,
            clientId: parsedInput.clientId,
          },
        },
      },
    }),
    chatQueue.add(ChatJobAction.sendChannelMessage, {
      type: ChatJobAction.sendChannelMessage,
      data: {
        conversation,
        contactInbox,
        message: {
          ...messageWithAttachments,
          clientId: parsedInput.clientId,
          parentCreatedAt: parsedInput.replyToMessageCreatedAt ?? null,
        },
        sendFrom: "inbox",
      },
    }),
  ]

  await Promise.allSettled(promises)

  const claimed = user
    ? await conversationService.claimIfUnassigned({
        workspaceId: conversation.workspaceId,
        conversationId: conversation.id,
        userId: user.id,
      })
    : undefined
  const assignment = user
    ? await conversationService.findWithFullRelations({
        where: { id: conversation.id, workspaceId: conversation.workspaceId },
      })
    : undefined
  return {
    ...messageWithAttachments,
    claimedAssigneeUserId: claimed?.assignedUserId ?? null,
    assignment: assignment
      ? {
          assignedUserId: assignment.assignedUserId,
          assignedInboxTeamId: assignment.assignedInboxTeamId,
          assignedUser: assignment.assignedUser,
          assignedInboxTeam: assignment.assignedInboxTeam,
        }
      : undefined,
  }
}
