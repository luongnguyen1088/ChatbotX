// @vitest-environment node
import type { MemberInboxScope } from "@chatbotx.io/business"
import { type SQL, sql } from "@chatbotx.io/database/client"
import { expect, test, vi } from "vitest"
import {
  buildConversationWhere,
  type ConversationCursor,
} from "../src/features/conversations/queries/build-conversation-where"
import { listConversationsRequest } from "../src/features/conversations/schema/query"
import {
  conversationResource,
  getConversationCountsResponse,
} from "../src/features/conversations/schema/resource"

vi.mock("@chatbotx.io/database/queries", () => ({
  applyContactFilter: () => ({}),
}))
const scope: MemberInboxScope = {
  isFullAccess: false,
  allowedInboxIds: ["10", "11"],
  onlyAssignedToUserId: "2",
  allowedTeamIds: ["3"],
  canViewContactPii: false,
}
const dialect = {
  sqlToQuery: (query: SQL) =>
    query.toQuery({
      casing: {
        getColumnCasing: (column: { name: string }) => column.name,
      } as unknown as Parameters<SQL["toQuery"]>[0]["casing"],
      escapeName: (name) => `"${name}"`,
      escapeParam: (index) => `$${index + 1}`,
      escapeString: (value) => `'${value.replaceAll("'", "''")}'`,
    }),
}
test("allowed inboxes intersect requested inbox and assignment is an independent AND", () => {
  const where = buildConversationWhere(
    "1",
    { inboxId: "10", assignedId: "u_4" },
    null,
    scope,
  )
  expect(where.contactInboxes).toEqual({ inboxId: { in: ["10"] } })
  expect(where.assignedUserId).toBe("4")
  expect(where.AND).toContainEqual({
    OR: [{ assignedUserId: "2" }, { assignedInboxTeamId: { in: ["3"] } }],
  })
})
test.each([
  [[]],
  [["other"]],
])("empty intersection denies every conversation: %j", (ids) => {
  const where = buildConversationWhere("1", { inboxId: "10" }, null, {
    ...scope,
    allowedInboxIds: ids,
  })
  expect(dialect.sqlToQuery(where.RAW as ReturnType<typeof sql>).sql).toBe(
    "false",
  )
})
test("full access ignores restrictions, null inbox scope allows all, and user assignment works without teams", () => {
  expect(
    buildConversationWhere("1", {}, null, { ...scope, isFullAccess: true }),
  ).not.toHaveProperty("AND")
  const where = buildConversationWhere("1", {}, null, {
    ...scope,
    allowedInboxIds: null,
    allowedTeamIds: [],
  })
  expect(where).not.toHaveProperty("contactInboxes")
  expect(where.AND).toEqual([{ OR: [{ assignedUserId: "2" }] }])
})
test("any tags use relation matching; all tags bind independent EXISTS queries", () => {
  expect(
    buildConversationWhere(
      "1",
      { contactTagIds: ["5", "6"], tagMatchMode: "any" },
      null,
    ).contact,
  ).toMatchObject({ AND: [{}, { tags: { id: { in: ["5", "6"] } } }] })
  const where = buildConversationWhere(
    "1",
    { contactTagIds: ["5", "6"], tagMatchMode: "all" },
    null,
  )
  const clauses = where.AND as Array<{
    RAW: (table: {
      contactId: ReturnType<typeof sql>
    }) => ReturnType<typeof sql>
  }>
  expect(clauses).toHaveLength(2)
  for (const [index, clause] of clauses.entries()) {
    const query = dialect.sqlToQuery(
      clause.RAW({ contactId: sql.raw('"Conversation"."contactId"') }),
    )
    expect(query.params).toEqual([["5", "6"][index], "1"])
    expect(query.sql).toContain('t."deletedAt" IS NULL')
  }
})
test("excluded tags bind IDs and use NOT EXISTS with active workspace tags", () => {
  const where = buildConversationWhere(
    "1",
    { excludeContactTagIds: ["5", "6"] },
    null,
  )
  const clause = (
    where.AND as Array<{
      RAW: (table: {
        contactId: ReturnType<typeof sql>
      }) => ReturnType<typeof sql>
    }>
  )[0]
  const query = dialect.sqlToQuery(
    clause.RAW({ contactId: sql.raw('"Conversation"."contactId"') }),
  )
  expect(query.sql).toContain("NOT EXISTS")
  expect(query.sql).toContain('t."deletedAt" IS NULL')
  expect(query.params).toEqual(["5", "6", "1"])
})
test("valid date bounds and pinned filter coexist; invalid dates are ignored", () => {
  const where = buildConversationWhere(
    "1",
    { dateFrom: "2026-12-01", dateTo: "2026-12-20", tags: ["pinned"] },
    null,
  )
  expect(where.pinnedAt).toEqual({ isNotNull: true })
  expect(where.AND).toEqual([
    { lastActivityAt: { gte: new Date("2026-12-01") } },
    { lastActivityAt: { lte: new Date("2026-12-20") } },
  ])
  expect(
    buildConversationWhere(
      "1",
      { dateFrom: "invalid", dateTo: "invalid" },
      null,
    ),
  ).not.toHaveProperty("AND")
  expect(conversationResource.shape).toHaveProperty("pinnedAt")
  expect(getConversationCountsResponse.shape.pinned.parse(2)).toBe(2)
  expect(
    listConversationsRequest.parse({ workspaceId: "1", tags: ["pinned"] }).tags,
  ).toEqual(["pinned"])
})
// Evaluate the relational cursor predicate independently of the implementation using scalar comparisons.
function matches(
  row: ConversationCursor,
  where: Record<string, unknown>,
): boolean {
  if (
    Array.isArray(where.OR) &&
    !where.OR.some((clause) => matches(row, clause))
  ) {
    return false
  }
  for (const field of ["pinnedAt", "lastActivityAt", "id"] as const) {
    if (!(field in where)) {
      continue
    }
    const condition = where[field]
    const value = row[field] ?? null
    if (condition instanceof Date) {
      if (!(value instanceof Date) || value.getTime() !== condition.getTime()) {
        return false
      }
    } else if (typeof condition === "object" && condition !== null) {
      const c = condition as { isNull?: boolean; lt?: Date | string }
      if (c.isNull && value !== null) {
        return false
      }
      if (c.lt !== undefined) {
        if (value === null) {
          return false
        }
        if (typeof value === "string" && typeof c.lt === "string") {
          if (BigInt(value) >= BigInt(c.lt)) {
            return false
          }
        } else if (
          !(value instanceof Date && c.lt instanceof Date) ||
          value.getTime() >= c.lt.getTime()
        ) {
          return false
        }
      }
    } else if (value !== condition) {
      return false
    }
  }
  return true
}
test("cursor traverses exact five-part order across all null and timestamp ties without gaps or duplicates", () => {
  const earlier = new Date("2026-12-01"),
    later = new Date("2026-12-20")
  const rows: ConversationCursor[] = []
  for (const pinnedAt of [later, earlier, null]) {
    for (const lastActivityAt of [later, earlier, null]) {
      for (const id of ["12", "9", "1"]) {
        rows.push({ pinnedAt, lastActivityAt, id })
      }
    }
  }
  // Rows were constructed in the specified SQL order, including bigint ID ties.
  for (const [index, row] of rows.entries()) {
    const where = buildConversationWhere("1", {}, row)
    expect(
      rows.filter((candidate) => matches(candidate, { OR: where.OR })),
    ).toEqual(rows.slice(index + 1))
  }
  const visited: ConversationCursor[] = []
  let cursor: ConversationCursor | null = null
  while (true) {
    const where = buildConversationWhere("1", {}, cursor)
    const page = rows
      .filter((row) => !cursor || matches(row, { OR: where.OR }))
      .slice(0, 4)
    if (!page.length) {
      break
    }
    const last = page.at(-1)
    if (!last) {
      break
    }
    visited.push(...page)
    cursor = last
  }
  expect(visited).toEqual(rows)
})
