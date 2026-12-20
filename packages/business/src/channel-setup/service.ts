import { db, eq, sql } from "@chatbotx.io/database/client"
import { inboxModel } from "@chatbotx.io/database/schema"
import { platformCredentialService } from "../platform-credential/service"

export async function getWorkspaceChannelSetupSummary(workspaceId: string) {
  const workspace = await db.query.workspaceModel.findFirst({
    where: { id: workspaceId },
    columns: { ownerId: true },
  })
  if (!workspace) {
    throw new Error("Workspace not found")
  }
  const [groups, webchats, zalo, instagram, tiktok] = await Promise.all([
    db
      .select({
        channel: inboxModel.channel,
        count: sql<number>`count(*)::integer`,
      })
      .from(inboxModel)
      .where(eq(inboxModel.workspaceId, workspaceId))
      .groupBy(inboxModel.channel),
    db.query.integrationWebchatModel.findMany({
      where: { workspaceId },
      columns: {
        id: true,
        workspaceId: true,
        name: true,
        brandColor: true,
        hideHeader: true,
        showLogo: true,
        authorizedDomains: true,
      },
    }),
    platformCredentialService.resolveForOwner({
      ownerId: workspace.ownerId,
      type: "zalo",
    }),
    platformCredentialService.resolveForOwner({
      ownerId: workspace.ownerId,
      type: "instagram",
    }),
    platformCredentialService.resolveForOwner({
      ownerId: workspace.ownerId,
      type: "tiktok",
    }),
  ])
  return {
    counts: Object.fromEntries(
      groups.map((group) => [group.channel, group.count]),
    ),
    webchats,
    readiness: {
      zaloReady: Boolean(zalo?.publicConfig.clientId),
      instagramReady: Boolean(instagram?.publicConfig.clientId),
      tiktokReady: Boolean(tiktok?.publicConfig.clientId),
    },
    totalConnected: groups.reduce((sum, group) => sum + group.count, 0),
  }
}
