import { emitConversationAssigned } from "@chatbotx.io/events"
import { PgDialect } from "drizzle-orm/pg-core"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { conversationService } from "../src/conversation/service"
import { broadcastToWorkspaceParty } from "../src/platform/realtime-broadcast"

const { select, invalidateCacheByTags, set, update, where } = vi.hoisted(() => {
  const where = vi.fn().mockResolvedValue(undefined)
  const set = vi.fn(() => ({ where }))
  return {
    select: vi.fn(),
    invalidateCacheByTags: vi.fn().mockResolvedValue(undefined),
    set,
    update: vi.fn(() => ({ set })),
    where,
  }
})

vi.mock("@chatbotx.io/database/client", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@chatbotx.io/database/client")>()
  return { ...original, db: { update, select } }
})
vi.mock("@chatbotx.io/redis", () => ({
  invalidateCacheByTags,
  withCache: vi.fn((_key: string, fn: () => unknown) => fn()),
}))

vi.mock("@chatbotx.io/events", () => ({ emitConversationAssigned: vi.fn() }))
vi.mock("../src/platform/realtime-broadcast", () => ({
  broadcastToWorkspaceParty: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@chatbotx.io/event-bus", () => ({ emit: vi.fn() }))

// Recursively collect bound parameter values from a Drizzle SQL object.
// Drizzle stores user-supplied values as { value: T } nodes inside queryChunks.
function collectSqlValues(
  node: unknown,
  seen = new WeakSet(),
  out: unknown[] = [],
): unknown[] {
  if (!node || typeof node !== "object") {
    return out
  }
  if (seen.has(node as object)) {
    return out
  }
  seen.add(node as object)
  if (Array.isArray(node)) {
    for (const item of node) {
      collectSqlValues(item, seen, out)
    }
    return out
  }
  const obj = node as Record<string, unknown>
  if ("value" in obj && obj.value !== null && typeof obj.value !== "object") {
    out.push(obj.value)
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      collectSqlValues(val, seen, out)
    }
  }
  return out
}

describe("conversationService.updateAIContextLastMessageId", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test("updates with workspace scope and invalidates conversation cache tags", async () => {
    await conversationService.updateAIContextLastMessageId({
      workspaceId: "ws-1",
      conversationId: "conv-1",
      messageId: "10",
    })

    expect(set).toHaveBeenCalledWith({ aiContextLastMessageId: "10" })
    expect(where).toHaveBeenCalledTimes(1)

    const whereValues = collectSqlValues(where.mock.calls[0][0])
    expect(whereValues).toContain("conv-1")
    expect(whereValues).toContain("ws-1")

    expect(invalidateCacheByTags).toHaveBeenCalledWith([
      "conversations",
      "conversations:ws-1",
      "conversations:conv-1",
    ])
  })

  test("scopes the null messageId update to the correct workspace", async () => {
    await conversationService.updateAIContextLastMessageId({
      workspaceId: "ws-2",
      conversationId: "conv-2",
      messageId: null,
    })

    expect(set).toHaveBeenCalledWith({ aiContextLastMessageId: null })

    const whereValues = collectSqlValues(where.mock.calls[0][0])
    expect(whereValues).toContain("conv-2")
    expect(whereValues).toContain("ws-2")
  })
})

describe("conversationService.claimIfUnassigned", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  test("claims atomically using workspace and both null assignment predicates", async () => {
    const claimed = {
      id: "12",
      workspaceId: "1",
      contactId: "2",
      assignedUserId: "3",
    }
    const returning = vi.fn().mockResolvedValue([claimed])
    where.mockReturnValueOnce({ returning } as never)
    const result = await conversationService.claimIfUnassigned({
      workspaceId: "1",
      conversationId: "12",
      userId: "3",
    })
    expect(result).toEqual(claimed)
    expect(broadcastToWorkspaceParty).toHaveBeenCalledWith("1", {
      eventType: "conversationAssigned",
      data: {
        conversationIds: ["12"],
        assignedUserId: "3",
        assignedInboxTeamId: null,
      },
    })
    expect(set).toHaveBeenCalledWith({ assignedUserId: "3" })
    const predicate = where.mock.calls[0][0]
    expect(collectSqlValues(predicate)).toEqual(
      expect.arrayContaining(["1", "12"]),
    )
    const query = new PgDialect().sqlToQuery(predicate)
    expect(query.sql).toContain('"assignedUserId" is null')
    expect(query.sql).toContain('"assignedInboxTeamId" is null')
    expect(invalidateCacheByTags).toHaveBeenCalledTimes(1)
    expect(emitConversationAssigned).toHaveBeenCalledWith(
      "1",
      "2",
      "12",
      "3",
      "3",
    )
  })
  test.each([
    "user-assigned",
    "team-assigned",
  ])("no side effects when %s row cannot be claimed", async () => {
    where.mockReturnValueOnce({
      returning: vi.fn().mockResolvedValue([]),
    } as never)
    expect(
      await conversationService.claimIfUnassigned({
        workspaceId: "1",
        conversationId: "12",
        userId: "3",
      }),
    ).toBeUndefined()
    expect(invalidateCacheByTags).not.toHaveBeenCalled()
  })
})

describe("conversationService.getInboxCounts", () => {
  test("uses a single scoped aggregate and integer decoders for all nine counters", async () => {
    const dialect = new PgDialect()
    const counts = {
      all: 8,
      unread: 3,
      noAdminReply: 4,
      mine: 2,
      unassigned: 1,
      followUp: 2,
      withPhone: 5,
      message: 6,
      comment: 2,
    }
    const aggregateWhere = vi.fn().mockResolvedValue([counts])
    const innerJoin = vi.fn(() => ({ where: aggregateWhere }))
    const from = vi.fn(() => ({ innerJoin }))
    select.mockReturnValue({ from })
    const result = await conversationService.getInboxCounts({
      workspaceId: "101",
      userId: "202",
    })
    expect(result).toEqual(counts)
    expect(select).toHaveBeenCalledTimes(1)
    expect(from).toHaveBeenCalledTimes(1)
    expect(innerJoin).toHaveBeenCalledTimes(1)
    const predicate = dialect.sqlToQuery(aggregateWhere.mock.calls[0][0])
    expect(predicate.params).toContain("101")
    expect(predicate.sql).toContain('"archivedAt" is null')
    expect(predicate.sql).toContain('"blockedAt" is null')
    const fields = select.mock.calls[0][0]
    for (const [key, expression] of Object.entries(fields)) {
      const sql = expression as import("drizzle-orm").SQL
      expect(sql.decoder.mapFromDriverValue("8")).toBe(8)
      const query = dialect.sqlToQuery(sql)
      expect(query.sql).toContain("count(*)")
      if (key !== "all") {
        expect(query.sql).toContain("filter (where")
      }
    }
    const unread = dialect.sqlToQuery(fields.unread).sql
    expect(unread).toContain('"contactRepliedAt" is not null')
    expect(unread).toContain('"agentLastReadAt" is null or')
    expect(dialect.sqlToQuery(fields.noAdminReply).sql).toContain(
      '"adminRepliedAt" is null or',
    )
    expect(dialect.sqlToQuery(fields.mine).params).toEqual(["202"])
    expect(dialect.sqlToQuery(fields.unassigned).sql).toContain(
      '"assignedInboxTeamId" is null',
    )
    expect(dialect.sqlToQuery(fields.withPhone).sql).toContain("<> ''")
    expect(dialect.sqlToQuery(fields.message).sql).toContain(
      '"sourceId" is null',
    )
    expect(dialect.sqlToQuery(fields.comment).sql).toContain(
      '"sourceId" is not null',
    )
  })
})

describe("round robin conditional assignment", () => {
  test("guards workspace-scoped assignment with an atomic NULL check", async () => {
    where.mockReturnValueOnce({
      returning: vi
        .fn()
        .mockResolvedValue([{ id: "12", contactId: "2", assignedUserId: "3" }]),
    } as never)
    await conversationService.updateAssignment({
      workspaceId: "1",
      conversations: [{ id: "12", contactId: "2" }],
      assignedUserId: "3",
      assignedInboxTeamId: null,
      onlyIfUnassigned: true,
      triggerContext: {
        triggerSource: "worker",
        triggerHandler: "receive",
        triggerType: "round_robin",
      },
    })
    const query = new PgDialect().sqlToQuery(where.mock.calls[0][0])
    expect(query.sql).toContain('"assignedUserId" is null')
    expect(query.params).toEqual(expect.arrayContaining(["1", "12"]))
    expect(broadcastToWorkspaceParty).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({
        data: {
          conversationIds: ["12"],
          assignedUserId: "3",
          assignedInboxTeamId: null,
        },
      }),
    )
  })
  test("a concurrent existing assignment produces no events or false broadcast", async () => {
    where.mockReturnValueOnce({
      returning: vi.fn().mockResolvedValue([]),
    } as never)
    expect(
      await conversationService.updateAssignment({
        workspaceId: "1",
        conversations: [{ id: "12", contactId: "2" }],
        assignedUserId: "3",
        assignedInboxTeamId: null,
        onlyIfUnassigned: true,
        triggerContext: {
          triggerSource: "worker",
          triggerHandler: "receive",
          triggerType: "round_robin",
        },
      }),
    ).toEqual([])
    expect(broadcastToWorkspaceParty).not.toHaveBeenCalled()
    expect(emitConversationAssigned).not.toHaveBeenCalled()
  })
})
