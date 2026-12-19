import { beforeEach, expect, test, vi } from "vitest"
import { seedInboxStarterPresets } from "../src/inbox-settings/presets"

const mocks = vi.hoisted(() => ({
  tags: [] as { name: string }[],
  replies: [] as { shortcut: string; text: string }[],
  lock: vi.fn(),
  member: vi.fn(),
  insert: vi.fn(),
  tagFind: vi.fn(),
  replyFind: vi.fn(),
  invalidate: vi.fn(),
}))
vi.mock("@chatbotx.io/database/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@chatbotx.io/database/client")>()
  return {
    ...actual,
    db: {
      transaction: (fn: (tx: unknown) => unknown) =>
        fn({
          select: () => ({
            from: () => ({ where: () => ({ for: mocks.lock }) }),
          }),
          query: {
            workspaceMemberModel: { findFirst: mocks.member },
            tagModel: { findMany: mocks.tagFind },
            savedReplyModel: { findMany: mocks.replyFind },
          },
          insert: mocks.insert,
        }),
    },
  }
})
vi.mock("@chatbotx.io/redis", () => ({
  invalidateCacheByTags: mocks.invalidate,
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.tags = []
  mocks.replies = []
  mocks.lock.mockResolvedValue([{ id: "1" }])
  mocks.member.mockResolvedValue({ id: "2" })
  mocks.tagFind.mockImplementation(() => mocks.tags)
  mocks.replyFind.mockImplementation(() => mocks.replies)
  mocks.insert.mockImplementation(() => ({
    values: (rows: Record<string, unknown>[]) => {
      for (const row of rows) {
        if ("name" in row) {
          mocks.tags.push(row as { name: string })
        } else {
          mocks.replies.push(row as { shortcut: string; text: string })
        }
      }
    },
  }))
})

test("seeds exact colors, supported variables, schema fields, and remains idempotent", async () => {
  expect(
    await seedInboxStarterPresets({ workspaceId: "1", userId: "2" }),
  ).toEqual({ tagsCreated: 7, savedRepliesCreated: 5 })
  expect(mocks.lock).toHaveBeenCalledWith("update")
  expect(mocks.tags[0]).toMatchObject({
    workspaceId: "1",
    name: "Chưa chốt",
    color: "#F59E0B",
  })
  expect(mocks.replies[0]).toMatchObject({
    workspaceId: "1",
    shortcut: "chao",
    category: "Tư vấn",
    attachments: [],
  })
  expect(mocks.replies[0]?.text).toContain("{{ten_khach}}")
  expect(mocks.replies[0]?.text).toContain("{{ten_nhan_vien}}")
  expect(
    await seedInboxStarterPresets({ workspaceId: "1", userId: "2" }),
  ).toEqual({ tagsCreated: 0, savedRepliesCreated: 0 })
  expect(mocks.insert).toHaveBeenCalledTimes(2)
  expect(mocks.tagFind).toHaveBeenCalledWith({
    where: { workspaceId: "1", deletedAt: { isNull: true } },
  })
})
test("skips case-insensitive tag names and duplicate reply shortcut or title", async () => {
  mocks.tags.push({ name: "CHƯA CHỐT" })
  mocks.replies.push(
    { shortcut: "CHAO", text: "Custom" },
    { shortcut: "custom", text: "Báo giá nhanh\nCustom" },
  )
  expect(
    await seedInboxStarterPresets({ workspaceId: "1", userId: "2" }),
  ).toEqual({ tagsCreated: 6, savedRepliesCreated: 3 })
})
test("rejects nonmembers before inserting", async () => {
  mocks.member.mockResolvedValue(undefined)
  await expect(
    seedInboxStarterPresets({ workspaceId: "1", userId: "3" }),
  ).rejects.toThrow("must belong")
  expect(mocks.insert).not.toHaveBeenCalled()
})

test("rejects a missing workspace before reading or writing presets", async () => {
  mocks.lock.mockResolvedValue([])
  await expect(
    seedInboxStarterPresets({ workspaceId: "1", userId: "2" }),
  ).rejects.toThrow("Workspace not found")
  expect(mocks.tagFind).not.toHaveBeenCalled()
  expect(mocks.insert).not.toHaveBeenCalled()
})
