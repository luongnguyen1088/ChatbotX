"use server"

import {
  conversationService,
  ensureInboxTag,
  findInboxTagByName,
  tagService,
  workspaceMemberService,
} from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { bulkUpdateConversationsSchema } from "../schema/bulk-update"

export const bulkUpdateConversationsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(bulkUpdateConversationsSchema)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput, ctx }) => {
    const conversations = await conversationService.findManyByIds({
      workspaceId,
      ids: [...new Set(parsedInput.conversationIds)],
    })
    if (!conversations.length) {
      return { updatedCount: 0 }
    }
    const triggerContext = {
      triggerSource: "inbox",
      triggerHandler: "bulkUpdate",
      triggerType: parsedInput.action,
    }
    switch (parsedInput.action) {
      case "assign": {
        if (parsedInput.assignedUserId) {
          const members = await workspaceMemberService.listByWorkspaceId({
            workspaceId,
          })
          if (
            !members.some(
              (member) => member.userId === parsedInput.assignedUserId,
            )
          ) {
            throw new ChatbotXException("Assignee must belong to workspace")
          }
        }
        await conversationService.updateAssignment({
          workspaceId,
          conversations,
          assignedUserId: parsedInput.assignedUserId ?? null,
          assignedInboxTeamId: null,
          assignedBy: ctx.user.id,
          triggerContext,
        })
        break
      }
      case "archive":
        await conversationService.updateArchived({
          workspaceId,
          conversations,
          archivedAt: new Date(),
          userId: ctx.user.id,
          triggerContext,
        })
        break
      case "mark_read":
      case "mark_unread":
        for (const conversation of conversations) {
          await conversationService.updateReadStatus({
            workspaceId,
            id: conversation.id,
            agentLastReadAt:
              parsedInput.action === "mark_read" ? new Date() : null,
          })
        }
        break
      case "add_tag":
      case "remove_tag": {
        const tag =
          parsedInput.action === "add_tag"
            ? await ensureInboxTag(workspaceId, parsedInput.tagName ?? "")
            : await findInboxTagByName(workspaceId, parsedInput.tagName ?? "")
        if (tag) {
          for (const contactId of new Set(
            conversations.map((conversation) => conversation.contactId),
          )) {
            const input = { workspaceId, contactId, tagIds: [tag.id] }
            if (parsedInput.action === "add_tag") {
              await tagService.attachToContact(input)
            } else {
              await tagService.detachFromContact(input)
            }
          }
        }
        break
      }
      default:
        break
    }
    return { updatedCount: conversations.length }
  })
