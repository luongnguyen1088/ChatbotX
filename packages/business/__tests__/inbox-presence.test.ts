import { beforeEach, expect, test, vi } from "vitest"
import {
  getOnlineInboxAgentIds,
  getWorkspaceInboxSettings,
  markAgentInboxOnline,
  pickNextRoundRobinAgent,
  updateWorkspaceInboxSettings,
} from "../src/inbox-settings/service"

const mocks = vi.hoisted(() => {
  const multi = { zadd: vi.fn(), expire: vi.fn(), exec: vi.fn() }
  multi.zadd.mockReturnValue(multi)
  multi.expire.mockReturnValue(multi)
  const update = { set: vi.fn(), where: vi.fn(), returning: vi.fn() }
  update.set.mockReturnValue(update)
  update.where.mockReturnValue(update)
  return {
    multi,
    update,
    zrem: vi.fn(),
    zrange: vi.fn(),
    incr: vi.fn(),
    connection: vi.fn(),
    members: vi.fn(),
    workspace: vi.fn(),
  }
})
vi.mock("@chatbotx.io/redis", () => ({
  cacheConnections: { useExisting: mocks.connection },
}))
vi.mock("@chatbotx.io/database/client", () => ({
  db: {
    query: {
      workspaceModel: { findFirst: mocks.workspace },
      workspaceMemberModel: { findMany: mocks.members },
    },
    update: () => mocks.update,
  },
  eq: (column: unknown, value: unknown) => ({ column, value }),
}))
vi.mock("@chatbotx.io/database/schema", () => ({
  workspaceModel: { id: "workspaceId" },
}))

beforeEach(() => {
  mocks.connection.mockResolvedValue({
    multi: () => mocks.multi,
    zremrangebyscore: mocks.zrem,
    zrangebyscore: mocks.zrange,
    incr: mocks.incr,
  })
  mocks.multi.exec.mockResolvedValue([
    [null, 1],
    [null, 1],
  ])
  mocks.members.mockResolvedValue([{ userId: "1" }])
  mocks.update.returning.mockResolvedValue([{ id: "10" }])
})

test("heartbeat writes a timestamp and five-minute expiry atomically", async () => {
  vi.spyOn(Date, "now").mockReturnValue(100_000)
  await markAgentInboxOnline("10", "1")
  expect(mocks.multi.zadd).toHaveBeenCalledWith("inbox:online:10", 100_000, "1")
  expect(mocks.multi.expire).toHaveBeenCalledWith("inbox:online:10", 300)
  expect(mocks.multi.exec).toHaveBeenCalledOnce()
})
test("heartbeat reports Redis transaction failures", async () => {
  mocks.multi.exec.mockResolvedValue([[new Error("down"), null]])
  await expect(markAgentInboxOnline("10", "1")).rejects.toThrow(
    "Unable to update",
  )
})
test("online lookup prunes stale users and returns only the active score window", async () => {
  vi.spyOn(Date, "now").mockReturnValue(100_000)
  mocks.zrange.mockResolvedValue(["1", "2"])
  expect(await getOnlineInboxAgentIds("10")).toEqual(["1", "2"])
  expect(mocks.zrem).toHaveBeenCalledWith("inbox:online:10", "-inf", "(10000")
  expect(mocks.zrange).toHaveBeenCalledWith("inbox:online:10", 10_000, "+inf")
})
test("round robin uses an atomic Redis increment and wraps in configured order", async () => {
  let cursor = 0
  mocks.incr.mockImplementation(() => Promise.resolve(++cursor))
  expect(
    await Promise.all(
      Array.from({ length: 5 }, () =>
        pickNextRoundRobinAgent("10", ["3", "1"]),
      ),
    ),
  ).toEqual(["3", "1", "3", "1", "3"])
  expect(mocks.incr).toHaveBeenCalledWith("inbox:rr:10")
})
test("empty eligible list does not access Redis", async () => {
  expect(await pickNextRoundRobinAgent("10", [])).toBeNull()
  expect(mocks.connection).not.toHaveBeenCalled()
})
test("settings reads are scoped and missing rows resolve to safe defaults", async () => {
  mocks.workspace.mockResolvedValue(undefined)
  expect((await getWorkspaceInboxSettings("10")).autoAssign.enabled).toBe(false)
  expect(mocks.workspace).toHaveBeenCalledWith({
    where: { id: "10" },
    columns: { inboxSettings: true },
  })
})
test("cross-workspace agent IDs fail before any settings update", async () => {
  await expect(
    updateWorkspaceInboxSettings("10", {
      autoAssign: {
        enabled: true,
        mode: "round_robin",
        onlyOnline: false,
        keepPreviousAssignee: true,
        agentUserIds: ["2"],
      },
    }),
  ).rejects.toThrow("Agent must belong to workspace")
  expect(mocks.members).toHaveBeenCalledWith({
    where: { workspaceId: "10" },
    columns: { userId: true },
  })
  expect(mocks.update.set).not.toHaveBeenCalled()
})
test("settings update deduplicates authorized agents and scopes the write", async () => {
  const settings = await updateWorkspaceInboxSettings("10", {
    autoAssign: {
      enabled: true,
      mode: "round_robin",
      onlyOnline: false,
      keepPreviousAssignee: true,
      agentUserIds: ["1", "1"],
    },
  })
  expect(settings.autoAssign.agentUserIds).toEqual(["1"])
  expect(mocks.update.where).toHaveBeenCalledWith({
    column: "workspaceId",
    value: "10",
  })
})
