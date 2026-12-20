import { and, db, eq, sql } from "@chatbotx.io/database/client"
import { workspaceMediaAssetModel } from "@chatbotx.io/database/schema"
import { ChatbotXException, notFoundException } from "../errors"

function hasInvalidUrlChar(url: string): boolean {
  for (let i = 0; i < url.length; i += 1) {
    const code = url.charCodeAt(i)
    if (code <= 0x20 || code === 0x7f || code === 0x5c) {
      return true
    }
  }
  return false
}

export function validateMediaAsset(input: {
  url: string
  mimeType: string
  size: number
}) {
  if (
    !(input.mimeType.startsWith("image/") && Number.isInteger(input.size)) ||
    input.size < 0 ||
    input.size > 5 * 1024 * 1024
  ) {
    throw new ChatbotXException("Image must be at most 5MB")
  }
  const url = input.url
  if (hasInvalidUrlChar(url)) {
    throw new ChatbotXException("Invalid media URL")
  }
  if (url.startsWith("/") && !url.startsWith("//")) {
    return
  }
  try {
    const parsed = new URL(url)
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error("Invalid protocol")
    }
  } catch {
    throw new ChatbotXException("Invalid media URL")
  }
}
export function listMediaAssets({
  workspaceId,
  category,
  search,
}: {
  workspaceId: string
  category?: string
  search?: string
}) {
  return db.query.workspaceMediaAssetModel.findMany({
    where: {
      workspaceId,
      ...(category ? { category } : {}),
      ...(search?.trim()
        ? { name: { ilike: `%${search.trim().replace(/[\\%_]/g, "\\$&")}%` } }
        : {}),
    },
    orderBy: { createdAt: "desc", id: "desc" },
  })
}
export async function createMediaAsset(input: {
  workspaceId: string
  name: string
  category?: string
  url: string
  mimeType: string
  size: number
  createdByUserId: string
}) {
  validateMediaAsset(input)
  if (!input.name.trim()) {
    throw new ChatbotXException("Image name is required")
  }
  const [created] = await db
    .insert(workspaceMediaAssetModel)
    .values({
      ...input,
      name: input.name.trim(),
      category: input.category?.trim() || "general",
    })
    .returning()
  return created
}
export async function deleteMediaAsset({
  workspaceId,
  assetId,
  requesterUserId,
  isFullAccess,
}: {
  workspaceId: string
  assetId: string
  requesterUserId: string
  isFullAccess: boolean
}) {
  const [deleted] = await db
    .delete(workspaceMediaAssetModel)
    .where(
      and(
        eq(workspaceMediaAssetModel.id, assetId),
        eq(workspaceMediaAssetModel.workspaceId, workspaceId),
        isFullAccess
          ? sql`true`
          : eq(workspaceMediaAssetModel.createdByUserId, requesterUserId),
      ),
    )
    .returning({ id: workspaceMediaAssetModel.id })
  if (!deleted) {
    throw notFoundException("Media asset not found or deletion denied")
  }
  return deleted
}
