import {
  and,
  type DatabaseClient,
  db,
  eq,
  inArray,
  isNull,
  sql,
} from "@chatbotx.io/database/client"
import {
  contactInboxModel,
  contactModel,
  conversationModel,
  inboxModel,
} from "@chatbotx.io/database/schema"
import type {
  AttachmentModel,
  ContactCustomFieldModel,
  ContactInboxModel,
  ContactModel,
  ContactNoteModel,
  ContactsOnSequenceModel,
  ConversationModel,
  InboxTeamModel,
  MessageModel,
  SequenceModel,
  TagModel,
  UserModel,
} from "@chatbotx.io/database/types"
import { emit } from "@chatbotx.io/event-bus"
import {
  emitConversationArchived,
  emitConversationAssigned,
  emitConversationFollowUp,
  emitConversationTransferredToBot,
  emitConversationTransferredToHuman,
  emitConversationUnassigned,
} from "@chatbotx.io/events"
import { RealtimeEventType } from "@chatbotx.io/partysocket-config"
import { withCache } from "@chatbotx.io/redis"
import { createId } from "@chatbotx.io/utils"
import { BaseService } from "../base.service"
import { notFoundException } from "../errors"
import { broadcastToWorkspaceParty } from "../platform/realtime-broadcast"
import type { MemberInboxScope } from "../workspace/permissions"

import { memberInboxScopeSql } from "../workspace/permissions"
import { mergeConversationAttribution } from "./attribution"

const BOT_DISABLE_DURATION_MS = 24 * 60 * 60 * 1000

export type InboxCounts = {
  pinned: number
  all: number
  unread: number
  noAdminReply: number
  mine: number
  unassigned: number
  reminderDue: number
  followUp: number
  withPhone: number
  message: number
  comment: number
}

export type TriggerContext = {
  triggerSource: string
  triggerHandler: string
  triggerType: string
}

// ─── Relation type system ──────────────────────────────────────────────────────

type ContactWithFullRelations = ContactModel & {
  contactsOnSequences: (ContactsOnSequenceModel & { sequence: SequenceModel })[]
  contactNotes: ContactNoteModel[]
  contactCustomFields: ContactCustomFieldModel[]
  tags: TagModel[]
}

type ConversationRelationMap = {
  contact: ContactModel | null
  contactInboxes: ContactInboxModel[]
  assignedUser: UserModel | null
  assignedInboxTeam: InboxTeamModel | null
  messages: MessageModel[]
  attachments: AttachmentModel[]
}

type ConversationWithConfig = Partial<
  Record<keyof ConversationRelationMap, true | object>
>

type ConversationWithRelations<W extends ConversationWithConfig> =
  ConversationModel & {
    [K in Extract<keyof W, keyof ConversationRelationMap>]: K extends "contact"
      ? W[K] extends { with: { tags: unknown } }
        ? (ContactModel & { tags: TagModel[] }) | null
        : ConversationRelationMap[K]
      : ConversationRelationMap[K]
  }

export type ConversationWithFullRelations = ConversationModel & {
  contact: ContactWithFullRelations | null
  contactInboxes: ContactInboxModel[]
  assignedUser: UserModel | null
  assignedInboxTeam: InboxTeamModel | null
}

// ─── Service ───────────────────────────────────────────────────────────────────

type FindByProps = {
  id: string
  contactId: string
  workspaceId: string
}

export type ConversationWithContactInboxes = ConversationModel & {
  contactInboxes: ContactInboxModel[]
}

class ConversationService extends BaseService {
  protected readonly cachePrefix: string = "conversations"

  // ─── Reads (cached) ──────────────────────────────────────────────────────

  async getInboxCounts({
    workspaceId,
    userId,
    scope,
  }: {
    workspaceId: string
    userId: string
    scope?: Partial<MemberInboxScope>
  }): Promise<InboxCounts> {
    const [counts] = await db
      .select({
        pinned:
          sql<number>`count(*) filter (where ${conversationModel.pinnedAt} is not null)`.mapWith(
            Number,
          ),
        all: sql<number>`count(*)`.mapWith(Number),
        unread:
          sql<number>`count(*) filter (where ${conversationModel.contactRepliedAt} is not null and (${conversationModel.agentLastReadAt} is null or ${conversationModel.contactRepliedAt} > ${conversationModel.agentLastReadAt}))`.mapWith(
            Number,
          ),
        noAdminReply:
          sql<number>`count(*) filter (where ${conversationModel.contactRepliedAt} is not null and (${conversationModel.adminRepliedAt} is null or ${conversationModel.contactRepliedAt} > ${conversationModel.adminRepliedAt}))`.mapWith(
            Number,
          ),
        mine: sql<number>`count(*) filter (where ${conversationModel.assignedUserId} = ${userId})`.mapWith(
          Number,
        ),
        unassigned:
          sql<number>`count(*) filter (where ${conversationModel.assignedUserId} is null and ${conversationModel.assignedInboxTeamId} is null)`.mapWith(
            Number,
          ),
        reminderDue:
          sql<number>`count(*) filter (where ${conversationModel.reminderAt} is not null and ${conversationModel.reminderAt} <= now())`.mapWith(
            Number,
          ),
        followUp:
          sql<number>`count(*) filter (where ${conversationModel.followed} = true)`.mapWith(
            Number,
          ),
        withPhone:
          sql<number>`count(*) filter (where ${contactModel.phoneNumber} is not null and ${contactModel.phoneNumber} <> '')`.mapWith(
            Number,
          ),
        message:
          sql<number>`count(*) filter (where ${conversationModel.sourceId} is null)`.mapWith(
            Number,
          ),
        comment:
          sql<number>`count(*) filter (where ${conversationModel.sourceId} is not null)`.mapWith(
            Number,
          ),
      })
      .from(conversationModel)
      .innerJoin(contactModel, eq(conversationModel.contactId, contactModel.id))
      .where(
        and(
          eq(conversationModel.workspaceId, workspaceId),
          isNull(conversationModel.archivedAt),
          isNull(contactModel.blockedAt),
          memberInboxScopeSql(scope),
        ),
      )
    return counts
  }

  findMessageConversation(workspaceId: string, conversationId: string) {
    return db.query.conversationModel.findFirst({
      where: { id: conversationId, workspaceId },
      with: { contactInboxes: true },
    })
  }

  findGuestContactInbox(sourceId: string) {
    return db.query.contactInboxModel.findFirst({
      where: { channel: "webchat", sourceId },
      with: { conversation: true },
    })
  }

  async toggleConversationPin(props: {
    workspaceId: string
    conversationId: string
    pinned: boolean
  }) {
    const [updated] = await db
      .update(conversationModel)
      .set({ pinnedAt: props.pinned ? new Date() : null })
      .where(
        and(
          eq(conversationModel.id, props.conversationId),
          eq(conversationModel.workspaceId, props.workspaceId),
        ),
      )
      .returning()
    if (!updated) {
      throw notFoundException("Conversation not found in workspace")
    }
    await this.invalidate({
      workspaceId: props.workspaceId,
      ids: [props.conversationId],
    })
    return updated
  }

  async persistOutgoingMessageActivity(props: {
    workspaceId: string
    conversationId: string
    contactInboxId: string
    at: Date
    messageCreatedAt: Date
  }) {
    await db.transaction(async (tx) => {
      await tx
        .update(conversationModel)
        .set({
          agentLastReadAt: props.at,
          lastActivityAt: props.at,
          adminRepliedAt: props.at,
        })
        .where(
          and(
            eq(conversationModel.id, props.conversationId),
            eq(conversationModel.workspaceId, props.workspaceId),
          ),
        )
      await tx
        .update(contactInboxModel)
        .set({ lastMessageAt: props.messageCreatedAt })
        .where(
          and(
            eq(contactInboxModel.id, props.contactInboxId),
            eq(
              contactInboxModel.contactId,
              sql`(SELECT "contactId" FROM "Conversation" WHERE id = ${props.conversationId} AND "workspaceId" = ${props.workspaceId})`,
            ),
          ),
        )
    })
    await this.invalidate({
      workspaceId: props.workspaceId,
      ids: [props.conversationId],
    })
  }

  async setConversationReminder(props: {
    workspaceId: string
    conversationId: string
    reminderAt: Date | string | null
    reminderNote?: string | null
    reminderUserId?: string | null
    tx?: DatabaseClient
  }) {
    const { workspaceId, conversationId, tx = db } = props
    const conversation = await tx.query.conversationModel.findFirst({
      where: { id: conversationId, workspaceId },
      columns: { id: true },
    })
    if (!conversation) {
      throw notFoundException("Conversation not found in workspace")
    }
    const reminderAt =
      props.reminderAt === null ? null : new Date(props.reminderAt)
    if (reminderAt && Number.isNaN(reminderAt.getTime())) {
      throw new Error("Invalid reminder date")
    }
    const reminderUserId = reminderAt ? (props.reminderUserId ?? null) : null
    if (reminderUserId) {
      const member = await tx.query.workspaceMemberModel.findFirst({
        where: { workspaceId, userId: reminderUserId },
        columns: { id: true },
      })
      if (!member) {
        throw new Error("Reminder user must belong to workspace")
      }
    }
    const [updated] = await tx
      .update(conversationModel)
      .set({
        reminderAt,
        reminderNote: reminderAt
          ? props.reminderNote?.trim().slice(0, 500) || null
          : null,
        reminderUserId,
      })
      .where(
        and(
          eq(conversationModel.id, conversationId),
          eq(conversationModel.workspaceId, workspaceId),
        ),
      )
      .returning({
        id: conversationModel.id,
        reminderAt: conversationModel.reminderAt,
        reminderNote: conversationModel.reminderNote,
        reminderUserId: conversationModel.reminderUserId,
      })
    if (!updated) {
      throw notFoundException("Conversation not found in workspace")
    }
    await this.invalidate({ workspaceId, ids: [conversationId] })
    return updated
  }

  async markAllConversationsRead(props: {
    workspaceId: string
    scope: "all" | "older_than_7d"
    memberScope?: MemberInboxScope
    inboxId?: string
    tx?: DatabaseClient
  }) {
    const { workspaceId, scope, inboxId, tx = db } = props
    if (scope !== "all" && scope !== "older_than_7d") {
      throw new Error("Invalid read scope")
    }
    const updated = await tx
      .update(conversationModel)
      .set({ agentLastReadAt: sql`now()` })
      .where(
        and(
          eq(conversationModel.workspaceId, workspaceId),
          isNull(conversationModel.archivedAt),
          sql`${conversationModel.contactRepliedAt} IS NOT NULL`,
          sql`(${conversationModel.agentLastReadAt} IS NULL OR ${conversationModel.contactRepliedAt} > ${conversationModel.agentLastReadAt})`,
          memberInboxScopeSql(props.memberScope),
          scope === "older_than_7d"
            ? sql`${conversationModel.contactRepliedAt} < NOW() - INTERVAL '7 days'`
            : undefined,
          inboxId && inboxId !== "all"
            ? sql`EXISTS (SELECT 1 FROM ${contactInboxModel} ci INNER JOIN ${inboxModel} i ON i.id = ci."inboxId" WHERE ci."contactId" = ${conversationModel.contactId} AND ci."inboxId" = ${inboxId} AND i."workspaceId" = ${workspaceId})`
            : undefined,
        ),
      )
      .returning({ id: conversationModel.id })
    await this.invalidate({ workspaceId, ids: updated.map((row) => row.id) })
    return { updatedCount: updated.length }
  }

  async clearIncomingReminder(props: {
    workspaceId: string
    conversationId: string
  }) {
    await db
      .update(conversationModel)
      .set({ reminderAt: null, reminderNote: null, reminderUserId: null })
      .where(
        and(
          eq(conversationModel.id, props.conversationId),
          eq(conversationModel.workspaceId, props.workspaceId),
        ),
      )
    await this.invalidate({
      workspaceId: props.workspaceId,
      ids: [props.conversationId],
    })
  }

  async persistSourceAttribution(props: {
    workspaceId: string
    conversationId: string
    sourceAttribution: unknown
  }) {
    if (!mergeConversationAttribution(null, props.sourceAttribution)) {
      return
    }
    await db.transaction(async (tx) => {
      const [conversation] = await tx
        .select({
          additionalAttributes: conversationModel.additionalAttributes,
        })
        .from(conversationModel)
        .where(
          and(
            eq(conversationModel.id, props.conversationId),
            eq(conversationModel.workspaceId, props.workspaceId),
          ),
        )
        .for("update")
      if (!conversation) {
        return
      }
      const additionalAttributes = mergeConversationAttribution(
        conversation.additionalAttributes,
        props.sourceAttribution,
      )
      if (additionalAttributes) {
        await tx
          .update(conversationModel)
          .set({ additionalAttributes })
          .where(
            and(
              eq(conversationModel.id, props.conversationId),
              eq(conversationModel.workspaceId, props.workspaceId),
            ),
          )
      }
    })
    await this.invalidate({
      workspaceId: props.workspaceId,
      ids: [props.conversationId],
    })
  }

  async findByUncached(props: {
    tx?: DatabaseClient
    where: Partial<FindByProps>
  }): Promise<ConversationModel | undefined> {
    const { tx = db, where } = props
    return await tx.query.conversationModel.findFirst({
      where,
    })
  }

  async findDMByContact(props: {
    workspaceId: string
    contactId: string
    tx?: DatabaseClient
  }): Promise<ConversationModel | undefined> {
    const { tx = db, workspaceId, contactId } = props
    // Read receipts always target the DM conversation (sourceId IS NULL). Only
    // TikTok and Facebook comment conversations have a non-null sourceId.
    return await tx.query.conversationModel.findFirst({
      where: {
        workspaceId,
        contactId,
        sourceId: { isNull: true },
      },
    })
  }

  async findByContactWithInboxes(props: {
    contactId: string
    workspaceId: string
    tx?: DatabaseClient
  }): Promise<ConversationWithContactInboxes | undefined> {
    const { tx = db, contactId, workspaceId } = props
    return (await tx.query.conversationModel.findFirst({
      where: { contactId, workspaceId },
      with: { contactInboxes: true },
    })) as ConversationWithContactInboxes | undefined
  }

  async findBy(props: {
    tx?: DatabaseClient
    where: Partial<FindByProps>
  }): Promise<ConversationModel | undefined> {
    const cacheKey = `${this.cachePrefix}:${JSON.stringify(props.where)}`

    return await withCache(
      cacheKey,
      async () => await this.findByUncached(props),
      {
        dynamicTags: (result) => {
          if (result) {
            return [`${this.cachePrefix}:${result.id}`]
          }
        },
      },
    )
  }

  async findByOrFail(props: {
    tx?: DatabaseClient
    where: Partial<FindByProps>
  }): Promise<ConversationModel> {
    const conversation = await this.findBy(props)
    if (!conversation) {
      throw notFoundException("Conversation not found")
    }
    return conversation
  }

  // ─── Reads with dynamic relations ────────────────────────────────────────

  async findManyQuery<W extends ConversationWithConfig>(props: {
    where: Record<string, unknown>
    orderBy?: NonNullable<
      Parameters<typeof db.query.conversationModel.findMany>[0]
    >["orderBy"]
    limit?: number
    with?: W
    tx?: DatabaseClient
  }): Promise<ConversationWithRelations<W>[]> {
    const { where, orderBy, limit, tx = db } = props
    const result = await tx.query.conversationModel.findMany({
      where,
      ...(orderBy ? { orderBy } : {}),
      ...(limit === undefined ? {} : { limit }),
      ...(props.with ? { with: props.with } : {}),
    })
    return result as unknown as ConversationWithRelations<W>[]
  }

  async findFirstQuery<W extends ConversationWithConfig>(props: {
    where: Record<string, unknown>
    with?: W
    tx?: DatabaseClient
  }): Promise<ConversationWithRelations<W> | undefined> {
    const { where, tx = db } = props
    const result = await tx.query.conversationModel.findFirst({
      where,
      ...(props.with ? { with: props.with } : {}),
    })
    return result as unknown as ConversationWithRelations<W> | undefined
  }

  async findManyByIds<W extends ConversationWithConfig>(props: {
    workspaceId: string
    ids: string[]
    with?: W
    tx?: DatabaseClient
  }): Promise<ConversationWithRelations<W>[]> {
    const { workspaceId, ids, tx = db } = props
    if (ids.length === 0) {
      return []
    }
    const result = await tx.query.conversationModel.findMany({
      where: { workspaceId, id: { in: ids } },
      ...(props.with ? { with: props.with } : {}),
    })
    return result as unknown as ConversationWithRelations<W>[]
  }

  async findManyByContactIds<W extends ConversationWithConfig>(props: {
    workspaceId: string
    contactIds: string[]
    with?: W
    tx?: DatabaseClient
  }): Promise<ConversationWithRelations<W>[]> {
    const { workspaceId, contactIds, tx = db } = props
    if (contactIds.length === 0) {
      return []
    }
    const result = await tx.query.conversationModel.findMany({
      where: { workspaceId, contactId: { in: contactIds } },
      ...(props.with ? { with: props.with } : {}),
    })
    return result as unknown as ConversationWithRelations<W>[]
  }

  async findWithFullRelations(props: {
    where: Record<string, unknown>
    tx?: DatabaseClient
  }): Promise<ConversationWithFullRelations | undefined> {
    const { where, tx = db } = props
    const result = await tx.query.conversationModel.findFirst({
      where,
      with: {
        contact: {
          with: {
            contactsOnSequences: {
              with: {
                sequence: true,
              },
            },
            contactNotes: true,
            contactCustomFields: true,
            tags: { where: { deletedAt: { isNull: true } } },
          },
        },
        contactInboxes: true,
        assignedUser: true,
        assignedInboxTeam: true,
      },
    })
    return result as ConversationWithFullRelations | undefined
  }

  // ─── Writes ──────────────────────────────────────────────────────────────

  async findOrCreate(props: {
    workspaceId: string
    contactId: string
    sourceId: string | null
    tx?: DatabaseClient
  }): Promise<ConversationModel> {
    const { workspaceId, contactId, sourceId, tx = db } = props

    const existing = await tx.query.conversationModel.findFirst({
      where: {
        workspaceId,
        contactId,
        sourceId: sourceId === null ? { isNull: true } : sourceId,
      },
    })
    if (existing) {
      return existing
    }

    const created = await tx
      .insert(conversationModel)
      .values({ id: createId(), workspaceId, contactId, sourceId })
      .returning()
      .then((result) => result[0])
    if (!created) {
      throw new Error("Conversation not found")
    }
    return created
  }

  async updateArchived(props: {
    workspaceId: string
    conversations: { id: string; contactId: string }[]
    archivedAt: Date | null
    userId?: string
    triggerContext: TriggerContext
    tx?: DatabaseClient
  }): Promise<void> {
    const {
      workspaceId,
      conversations,
      archivedAt,
      triggerContext,
      tx = db,
    } = props
    const ids = conversations.map((c) => c.id)
    await tx
      .update(conversationModel)
      .set({ archivedAt })
      .where(
        and(
          eq(conversationModel.workspaceId, workspaceId),
          inArray(conversationModel.id, ids),
        ),
      )
    await this.invalidate({ workspaceId, ids })

    const eventType = archivedAt
      ? "conversation:archived"
      : "conversation:unarchived"

    if (archivedAt) {
      for (const conv of conversations) {
        await emitConversationArchived(
          workspaceId,
          conv.contactId,
          conv.id,
          props.userId,
        )
      }
    }

    for (const conv of conversations) {
      emit("analytics:dashboard", {
        eventType,
        workspaceId,
        conversationId: conv.id,
        occurredAt: new Date(),
        metadata: { triggerContext },
      })
    }
  }

  async claimIfUnassigned(props: {
    workspaceId: string
    conversationId: string
    userId: string
    tx?: DatabaseClient
  }): Promise<ConversationModel | undefined> {
    const { workspaceId, conversationId, userId, tx = db } = props
    const [claimed] = await tx
      .update(conversationModel)
      .set({ assignedUserId: userId })
      .where(
        and(
          eq(conversationModel.id, conversationId),
          eq(conversationModel.workspaceId, workspaceId),
          isNull(conversationModel.assignedUserId),
          isNull(conversationModel.assignedInboxTeamId),
        ),
      )
      .returning()
    if (claimed) {
      await this.invalidate({ workspaceId, ids: [conversationId] })
      await broadcastToWorkspaceParty(workspaceId, {
        eventType: RealtimeEventType.conversationAssigned,
        data: {
          conversationIds: [conversationId],
          assignedUserId: userId,
          assignedInboxTeamId: null,
        },
      }).catch(() => {
        /* Assignment persists even if realtime is unavailable. */
      })
      await emitConversationAssigned(
        workspaceId,
        claimed.contactId,
        conversationId,
        userId,
        userId,
      )
      emit("analytics:dashboard", {
        eventType: "conversation:assigned",
        workspaceId,
        conversationId,
        toAssignee: userId,
        occurredAt: new Date(),
        metadata: {
          triggerContext: {
            triggerSource: "inbox",
            triggerHandler: "claimIfUnassigned",
            triggerType: "human_auto_claim",
          },
        },
      })
    }
    return claimed
  }

  async updateAssignment(props: {
    workspaceId: string
    conversations: { id: string; contactId: string }[]
    assignedUserId: string | null
    assignedInboxTeamId: string | null
    onlyIfUnassigned?: boolean
    assignedBy?: string
    triggerContext: TriggerContext
    tx?: DatabaseClient
  }): Promise<ConversationModel[]> {
    const {
      workspaceId,
      conversations,
      assignedUserId,
      assignedInboxTeamId,
      triggerContext,
      tx = db,
    } = props
    const ids = conversations.map((c) => c.id)
    const updated = await tx
      .update(conversationModel)
      .set({ assignedUserId, assignedInboxTeamId })
      .where(
        and(
          eq(conversationModel.workspaceId, workspaceId),
          inArray(conversationModel.id, ids),
          props.onlyIfUnassigned
            ? isNull(conversationModel.assignedUserId)
            : undefined,
        ),
      )
      .returning()
    if (updated.length === 0) {
      return []
    }
    const updatedIds = updated.map((conversation) => conversation.id)
    await this.invalidate({ workspaceId, ids: updatedIds })
    await broadcastToWorkspaceParty(workspaceId, {
      eventType: RealtimeEventType.conversationAssigned,
      data: {
        conversationIds: updatedIds,
        assignedUserId,
        assignedInboxTeamId,
      },
    }).catch(() => {
      /* Assignment persists even if realtime is unavailable. */
    })

    const assignedTo = assignedUserId || assignedInboxTeamId
    for (const conv of updated) {
      if (assignedTo) {
        await emitConversationAssigned(
          workspaceId,
          conv.contactId,
          conv.id,
          assignedTo,
          props.assignedBy,
        )
        emit("analytics:dashboard", {
          eventType: "conversation:assigned",
          workspaceId,
          conversationId: conv.id,
          toAssignee: assignedTo,
          occurredAt: new Date(),
          metadata: { triggerContext },
        })
      } else {
        await emitConversationUnassigned(
          workspaceId,
          conv.contactId,
          conv.id,
          props.assignedBy,
        )
        emit("analytics:dashboard", {
          eventType: "conversation:unassigned",
          workspaceId,
          conversationId: conv.id,
          occurredAt: new Date(),
          metadata: { triggerContext },
        })
      }
    }

    return updated
  }

  async updateBotEnabled(props: {
    workspaceId: string
    ids: string[]
    botEnabled: boolean
    botResumeAt?: Date | null
    tx?: DatabaseClient
  }): Promise<void> {
    const { workspaceId, ids, botEnabled, tx = db } = props
    let botResumeAt: Date | null
    if (props.botResumeAt !== undefined) {
      botResumeAt = props.botResumeAt
    } else if (botEnabled) {
      botResumeAt = null
    } else {
      botResumeAt = new Date(Date.now() + BOT_DISABLE_DURATION_MS)
    }
    await tx
      .update(conversationModel)
      .set({ botEnabled, botResumeAt })
      .where(
        and(
          eq(conversationModel.workspaceId, workspaceId),
          inArray(conversationModel.id, ids),
        ),
      )
    await this.invalidate({ workspaceId, ids })
  }

  async updateFollowed(props: {
    workspaceId: string
    id: string
    contactId: string
    followed: boolean
    userId?: string
    triggerContext: TriggerContext
    tx?: DatabaseClient
  }): Promise<void> {
    const {
      workspaceId,
      id,
      contactId,
      followed,
      triggerContext,
      tx = db,
    } = props
    await tx
      .update(conversationModel)
      .set({ followed })
      .where(
        and(
          eq(conversationModel.id, id),
          eq(conversationModel.workspaceId, workspaceId),
        ),
      )
    await this.invalidate({ workspaceId, ids: [id] })

    if (followed) {
      await emitConversationFollowUp(workspaceId, contactId, id, props.userId)
    }

    emit("analytics:dashboard", {
      eventType: followed ? "conversation:followed" : "conversation:unfollowed",
      workspaceId,
      conversationId: id,
      occurredAt: new Date(),
      metadata: { triggerContext },
    })
  }

  async updateReadStatus(props: {
    workspaceId: string
    id: string
    agentLastReadAt: Date | null
    tx?: DatabaseClient
  }): Promise<void> {
    const { workspaceId, id, agentLastReadAt, tx = db } = props
    await tx
      .update(conversationModel)
      .set({ agentLastReadAt })
      .where(
        and(
          eq(conversationModel.id, id),
          eq(conversationModel.workspaceId, workspaceId),
        ),
      )
    await this.invalidate({ workspaceId, ids: [id] })
  }

  async updateAIContextLastMessageId(props: {
    workspaceId: string
    conversationId: string
    messageId: string | null
    tx?: DatabaseClient
  }): Promise<void> {
    const { workspaceId, conversationId, messageId, tx = db } = props
    await tx
      .update(conversationModel)
      .set({ aiContextLastMessageId: messageId })
      .where(
        and(
          eq(conversationModel.id, conversationId),
          eq(conversationModel.workspaceId, workspaceId),
        ),
      )
    await this.invalidate({ workspaceId, ids: [conversationId] })
  }

  // ─── Bot state helpers ───────────────────────────────────────────────────

  async disableBotState(props: {
    workspaceId: string
    conversations: { id: string; contactId: string }[]
    userId?: string
    triggerContext: TriggerContext
    tx?: DatabaseClient
  }): Promise<void> {
    await this.updateBotEnabled({
      workspaceId: props.workspaceId,
      ids: props.conversations.map((c) => c.id),
      botEnabled: false,
      tx: props.tx,
    })

    for (const conv of props.conversations) {
      await emitConversationTransferredToHuman(
        props.workspaceId,
        conv.contactId,
        conv.id,
        props.userId,
      )

      emit("analytics:dashboard", {
        eventType: "conversation:transferred_to_human",
        workspaceId: props.workspaceId,
        conversationId: conv.id,
        occurredAt: new Date(),
        metadata: { triggerContext: props.triggerContext },
      })
    }
  }

  async enableBotState(props: {
    workspaceId: string
    conversations: { id: string; contactId: string }[]
    userId?: string
    triggerContext: TriggerContext
    tx?: DatabaseClient
  }): Promise<void> {
    await this.updateBotEnabled({
      workspaceId: props.workspaceId,
      ids: props.conversations.map((c) => c.id),
      botEnabled: true,
      botResumeAt: null,
      tx: props.tx,
    })

    for (const conv of props.conversations) {
      await emitConversationTransferredToBot(
        props.workspaceId,
        conv.contactId,
        conv.id,
        props.userId,
      )

      emit("analytics:dashboard", {
        eventType: "conversation:transferred_to_bot",
        workspaceId: props.workspaceId,
        conversationId: conv.id,
        occurredAt: new Date(),
        metadata: { triggerContext: props.triggerContext },
      })
    }
  }

  async ensureActive(
    conversation: Pick<
      ConversationModel,
      "id" | "workspaceId" | "contactId" | "botEnabled" | "botResumeAt"
    >,
    tx?: DatabaseClient,
  ): Promise<boolean> {
    if (conversation.botEnabled) {
      return true
    }

    if (!conversation.botResumeAt || conversation.botResumeAt > new Date()) {
      return false
    }

    await this.enableBotState({
      workspaceId: conversation.workspaceId,
      conversations: [
        { id: conversation.id, contactId: conversation.contactId },
      ],
      triggerContext: {
        triggerSource: "system",
        triggerHandler: "ensureActive",
        triggerType: "bot_auto_resume",
      },
      tx,
    })

    return true
  }

  // ─── Cache ───────────────────────────────────────────────────────────────

  async invalidate(props: {
    workspaceId: string
    ids?: string[]
  }): Promise<void> {
    const tags = [
      this.cachePrefix,
      `${this.cachePrefix}:${props.workspaceId}`,
      ...(props.ids?.map((id) => `${this.cachePrefix}:${id}`) ?? []),
    ]
    await this.invalidateCacheTags(tags)
  }
}

export const conversationService = new ConversationService()
