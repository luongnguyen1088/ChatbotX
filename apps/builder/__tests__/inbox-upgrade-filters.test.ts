import { describe, expect, test, vi } from "vitest"
import { getUnreadCount } from "../src/features/conversations/queries/unread-count"
import {
  getTagColor,
  TAG_COLOR_PRESETS,
} from "../src/features/tags/utils/tag-colors"

vi.mock("@chatbotx.io/database/client", () => ({
  sql: (parts: TemplateStringsArray) => parts.join(""),
}))
vi.mock("@chatbotx.io/database/queries", () => ({
  applyContactFilter: () => ({ OR: [{ email: "test@example.com" }] }),
}))
const { buildConversationWhere } = await import(
  "../src/features/conversations/queries/build-conversation-where"
)
const { createTagRequest, updateTagSchema } = await import(
  "../src/features/tags/schema/action"
)
describe("Pancake conversation metadata", () => {
  test("uses stable normalized fallback colors and readable explicit colors", () => {
    expect(getTagColor(" VIP ")).toEqual(getTagColor("vip"))
    expect(TAG_COLOR_PRESETS).toContain(getTagColor("VIP").backgroundColor)
    expect(
      new Set(
        ["a", "b", "c", "d"].map((name) => getTagColor(name).backgroundColor),
      ).size,
    ).toBe(4)
    expect(getTagColor("vip", "#FFFFFF").color).toBe("#000000")
    expect(getTagColor("vip", "#000000").color).toBe("#FFFFFF")
    expect(getTagColor("vip", "invalid")).toEqual(getTagColor("vip"))
  })
  test.each([
    ["message", { isNull: true }],
    ["comment", { isNotNull: true }],
  ] as const)("filters %s by source", (kind, sourceId) => {
    expect(buildConversationWhere("1", { kind }, null)).toMatchObject({
      workspaceId: "1",
      sourceId,
      archivedAt: { isNull: true },
    })
  })
  test("requires nonempty nonnull phone without losing keyword or blocked guards", () => {
    const where = buildConversationWhere(
      "1",
      { hasPhone: "with_phone", keyword: "Alice" },
      null,
    )
    expect(where.contact).toEqual({
      AND: [
        {
          blockedAt: { isNull: true },
          OR: [
            { firstName: { ilike: "%alice%" } },
            { lastName: { ilike: "%alice%" } },
          ],
        },
        { phoneNumber: { isNotNull: true, ne: "" } },
      ],
    })
  })
  test("combines missing phone with existing contact OR and cursor OR", () => {
    const where = buildConversationWhere(
      "1",
      {
        hasPhone: "without_phone",
        keyword: "A",
        contactFilter: { operator: "and", conditions: [] },
      },
      { id: "5", lastActivityAt: new Date() },
    )
    expect(where.OR).toBeDefined()
    expect(where.contact).toMatchObject({
      AND: [
        {
          OR: [{ firstName: { ilike: "%a%" } }, { lastName: { ilike: "%a%" } }],
          AND: [{ OR: [{ email: "test@example.com" }] }],
        },
        { OR: [{ phoneNumber: { isNull: true } }, { phoneNumber: "" }] },
      ],
    })
  })
  test("unread includes never-read incoming conversations and retains pagination", () => {
    const where = buildConversationWhere(
      "1",
      { tags: ["unread", "noAdminReply"] },
      { id: "5", lastActivityAt: null },
    )
    expect(where.OR).toEqual([
      { lastActivityAt: { isNull: true }, id: { lt: "5" } },
    ])
    expect(where.AND).toHaveLength(2)
    expect(where.AND).toContainEqual({
      OR: [
        {
          agentLastReadAt: { isNull: true },
          contactRepliedAt: { isNotNull: true },
        },
        { contactRepliedAt: { gt: '"agentLastReadAt"' } },
      ],
    })
  })
  test("bounds unread, excludes outgoing and keeps an incoming fallback", () => {
    const incoming = { messageType: "incoming", createdAt: "2026-12-17" }
    expect(
      getUnreadCount(
        { agentLastReadAt: null, contactRepliedAt: incoming.createdAt },
        [],
      ),
    ).toBe(1)
    expect(
      getUnreadCount(
        { agentLastReadAt: null, contactRepliedAt: null },
        new Array(20).fill(incoming),
      ),
    ).toBe(10)
    expect(
      getUnreadCount(
        { agentLastReadAt: "2026-12-18", contactRepliedAt: incoming.createdAt },
        [incoming],
      ),
    ).toBe(0)
    expect(
      getUnreadCount({ agentLastReadAt: null, contactRepliedAt: null }, [
        { ...incoming, messageType: "outgoing" },
      ]),
    ).toBe(0)
  })
})

test("tag schemas accept preset hex or clear and reject invalid CSS colors", () => {
  for (const color of [null, undefined, "#123ABC"]) {
    expect(createTagRequest.safeParse({ name: "VIP", color }).success).toBe(
      true,
    )
    expect(updateTagSchema.safeParse({ name: "VIP", color }).success).toBe(true)
  }
  for (const color of ["red", "#123", "url(example)"]) {
    expect(updateTagSchema.safeParse({ name: "VIP", color }).success).toBe(
      false,
    )
  }
})
