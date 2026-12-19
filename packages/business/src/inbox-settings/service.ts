import { db, eq } from "@chatbotx.io/database/client"
import {
  type WorkspaceInboxSettings,
  workspaceModel,
} from "@chatbotx.io/database/schema"
import { cacheConnections } from "@chatbotx.io/redis"
import {
  resolveWorkspaceInboxSettings,
  workspaceInboxSettingsSchema,
} from "./helpers"

export async function getWorkspaceInboxSettings(workspaceId: string) {
  const workspace = await db.query.workspaceModel.findFirst({
    where: { id: workspaceId },
    columns: { inboxSettings: true },
  })
  return resolveWorkspaceInboxSettings(workspace?.inboxSettings)
}

export async function updateWorkspaceInboxSettings(
  workspaceId: string,
  input: WorkspaceInboxSettings,
) {
  const settings = workspaceInboxSettingsSchema.parse(input)
  const members = await db.query.workspaceMemberModel.findMany({
    where: { workspaceId },
    columns: { userId: true },
  })
  const validIds = new Set(members.map((member) => member.userId))
  if (settings.autoAssign.agentUserIds.some((id) => !validIds.has(id))) {
    throw new Error("Agent must belong to workspace")
  }
  settings.autoAssign.agentUserIds = [
    ...new Set(settings.autoAssign.agentUserIds),
  ]
  const [workspace] = await db
    .update(workspaceModel)
    .set({ inboxSettings: settings })
    .where(eq(workspaceModel.id, workspaceId))
    .returning({ id: workspaceModel.id })
  if (!workspace) {
    throw new Error("Workspace not found")
  }
  return settings
}

export async function markAgentInboxOnline(
  workspaceId: string,
  userId: string,
): Promise<void> {
  const redis = await cacheConnections.useExisting()
  const result = await redis
    .multi()
    .zadd(`inbox:online:${workspaceId}`, Date.now(), userId)
    .expire(`inbox:online:${workspaceId}`, 300)
    .exec()
  if (!result || result.some(([err]) => err)) {
    throw new Error("Unable to update inbox presence")
  }
}

export async function getOnlineInboxAgentIds(
  workspaceId: string,
  windowMs = 90_000,
): Promise<string[]> {
  const redis = await cacheConnections.useExisting()
  const cutoff = Date.now() - Math.max(0, windowMs)
  await redis.zremrangebyscore(
    `inbox:online:${workspaceId}`,
    "-inf",
    `(${cutoff}`,
  )
  return redis.zrangebyscore(`inbox:online:${workspaceId}`, cutoff, "+inf")
}

export async function pickNextRoundRobinAgent(
  workspaceId: string,
  eligibleAgentIds: string[],
): Promise<string | null> {
  if (eligibleAgentIds.length === 0) {
    return null
  }
  const redis = await cacheConnections.useExisting()
  const cursor = await redis.incr(`inbox:rr:${workspaceId}`)
  return eligibleAgentIds[(cursor - 1) % eligibleAgentIds.length] ?? null
}
