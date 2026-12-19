import { and, db, eq } from "@chatbotx.io/database/client"
import {
  type SavedReplyAttachment,
  savedReplyModel,
} from "@chatbotx.io/database/schema"

type SavedReplyInput = {
  shortcut: string
  text: string
  category?: string | null
  attachments?: SavedReplyAttachment[]
}
export const savedReplyService = {
  list(workspaceId: string) {
    return db.query.savedReplyModel.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
    })
  },
  async create(workspaceId: string, input: SavedReplyInput) {
    const [reply] = await db
      .insert(savedReplyModel)
      .values({
        shortcut: input.shortcut,
        text: input.text,
        category: input.category,
        attachments: input.attachments,
        workspaceId,
      })
      .returning()
    return reply
  },
  async update(workspaceId: string, id: string, input: SavedReplyInput) {
    const [reply] = await db
      .update(savedReplyModel)
      .set({
        shortcut: input.shortcut,
        text: input.text,
        category: input.category,
        attachments: input.attachments,
      })
      .where(
        and(
          eq(savedReplyModel.id, id),
          eq(savedReplyModel.workspaceId, workspaceId),
        ),
      )
      .returning()
    if (!reply) {
      throw new Error("Saved reply not found")
    }
    return reply
  },
}
