import { db } from "@chatbotx.io/database/client"
import { tagModel } from "@chatbotx.io/database/schema"
import { invalidateCacheByTags } from "@chatbotx.io/redis"

export function findInboxTagByName(workspaceId: string, name: string) {
  return db.query.tagModel.findFirst({
    where: { workspaceId, name: name.trim(), deletedAt: { isNull: true } },
  })
}

export async function ensureInboxTag(workspaceId: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 100) {
    throw new Error("Invalid tag name")
  }
  const find = () => findInboxTagByName(workspaceId, trimmed)
  const existing = await find()
  if (existing) {
    return existing
  }
  const [created] = await db
    .insert(tagModel)
    .values({ workspaceId, name: trimmed, color: "#10b981" })
    .onConflictDoNothing()
    .returning()
  const tag = created ?? (await find())
  if (!tag) {
    throw new Error("Unable to create tag")
  }
  await invalidateCacheByTags(["tags", `tags:${workspaceId}`])
  return tag
}
