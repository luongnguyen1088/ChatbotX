import { PgDialect } from "drizzle-orm/pg-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  claimQuickBroadcastBatch,
  createQuickBroadcast,
  finalizeQuickBroadcastIfDone,
  listQuickBroadcasts,
  markQuickBroadcastRecipientResult,
  previewQuickBroadcastAudience,
  resolveEffectiveInboxIds,
} from "../src/quick-broadcast/service"
import {
  claimDueTagFollowups,
  createTagFollowupRule,
  deleteTagFollowupRule,
  isEligibleForTagFollowup,
  listTagFollowupDeliveries,
  listTagFollowupRules,
  markTagFollowupDeliveryResult,
  renderVietnameseTemplate,
  toggleTagFollowupRule,
  updateTagFollowupRule,
  validateSafeImageUrl,
} from "../src/tag-followup/service"

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  select: vi.fn(),
  selectDistinctOn: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  tag: vi.fn(),
  inboxes: vi.fn(),
  insert: vi.fn(),
  returning: vi.fn(),
}))
vi.mock("@chatbotx.io/database/client", async (original) => ({
  ...(await original<typeof import("@chatbotx.io/database/client")>()),
  db: {
    transaction: mocks.transaction,
    select: mocks.select,
    selectDistinctOn: mocks.selectDistinctOn,
    update: mocks.update,
    delete: mocks.delete,
    insert: mocks.insert,
    query: { tagModel: { findFirst: mocks.tag } },
  },
}))
vi.mock("../src/workspace/permissions", () => ({
  validateWorkspaceInboxIds: mocks.inboxes,
}))
beforeEach(() => {
  vi.clearAllMocks()
  mocks.tag.mockResolvedValue({ id: "2" })
  mocks.inboxes.mockResolvedValue([])
  mocks.returning.mockResolvedValue([{ id: "3" }])
  mocks.insert.mockReturnValue({
    values: vi.fn(() => ({ returning: mocks.returning })),
  })
})
describe("Vietnamese templates", () => {
  it.each([
    [{ fullName: "  Nguyễn An  " }, "Nguyễn An"],
    [{ fullName: " ", firstName: " An ", lastName: " Nguyễn " }, "An Nguyễn"],
    [{ firstName: "An" }, "An"],
    [{}, "anh/chị"],
    [{ fullName: "$&" }, "$&"],
  ])("renders repeated placeholders with %j", (contact, name) => {
    expect(
      renderVietnameseTemplate(
        "Chào {{contact.name}}, {{name}} / {{name}}",
        contact,
      ),
    ).toBe(`Chào ${name}, ${name} / ${name}`)
  })
})
describe("safe image URLs", () => {
  it.each([
    "https://example.com/a.jpg",
    "http://example.com/a.jpg",
  ])("accepts %s", (url) => {
    expect(validateSafeImageUrl(` ${url} `)).toBe(url)
  })
  it.each([undefined, null, "", "   "])("normalizes empty %s", (url) => {
    expect(validateSafeImageUrl(url)).toBeNull()
  })
  it.each([
    "javascript:alert(1)",
    "data:image/png;base64,AA",
    "not a URL",
    `https://example.com/${"a".repeat(2048)}`,
    `https://example.com/${String.fromCharCode(0)}`,
    `https://example.com/${String.fromCharCode(127)}`,
    `${String.fromCharCode(10)}https://example.com/`,
  ])("rejects unsafe URL %#", (url) => {
    expect(() => validateSafeImageUrl(url)).toThrow()
  })
})
describe("follow-up silence and window", () => {
  const now = new Date("2026-12-20T12:00:00Z")
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000)
  it.each([
    [29, false],
    [30, true],
    [90, true],
    [1410, true],
    [1411, false],
    [-1, false],
  ])("incoming age %i yields %s", (age, eligible) => {
    expect(
      isEligibleForTagFollowup({
        now,
        delayMinutes: 30,
        lastIncomingMessageAt: ago(age),
      }),
    ).toBe(eligible)
  })
  it("resets silence on activity", () => {
    expect(
      isEligibleForTagFollowup({
        now,
        delayMinutes: 30,
        lastIncomingMessageAt: ago(90),
        lastActivityAt: ago(10),
      }),
    ).toBe(false)
  })
  it.each([
    null,
    new Date(Number.NaN),
  ])("rejects invalid incoming dates", (lastIncomingMessageAt) => {
    expect(
      isEligibleForTagFollowup({
        now,
        delayMinutes: 30,
        lastIncomingMessageAt,
      }),
    ).toBe(false)
  })
})
describe("effective inbox scope", () => {
  it("uses all inboxes when unrestricted and no request", () => {
    expect(resolveEffectiveInboxIds([], null)).toEqual({
      effectiveInboxIds: null,
      isEmpty: false,
    })
  })
  it("preserves requested inboxes when unrestricted", () => {
    expect(resolveEffectiveInboxIds(["1"], null)).toEqual({
      effectiveInboxIds: ["1"],
      isEmpty: false,
    })
  })
  it("intersects restricted inboxes", () => {
    expect(resolveEffectiveInboxIds(["1", "2"], ["2", "3"])).toEqual({
      effectiveInboxIds: ["2"],
      isEmpty: false,
    })
  })
  it("defaults an empty request to allowed inboxes", () => {
    expect(resolveEffectiveInboxIds([], ["2"])).toEqual({
      effectiveInboxIds: ["2"],
      isEmpty: false,
    })
  })
  it.each([
    [["1"], ["2"]],
    [[], []],
  ])("denies empty intersections", (requested, allowed) => {
    expect(resolveEffectiveInboxIds(requested, allowed)).toEqual({
      effectiveInboxIds: [],
      isEmpty: true,
    })
  })
})
describe("rule validation", () => {
  const valid = {
    workspaceId: "1",
    tagId: "2",
    name: "Follow up",
    messageText: "Xin chào",
    delayMinutes: 30,
  }
  it.each([
    29,
    1381,
    30.5,
    Number.NaN,
  ])("rejects delay %s before querying", async (delayMinutes) => {
    await expect(
      createTagFollowupRule({ ...valid, delayMinutes }),
    ).rejects.toThrow("Delay")
    expect(mocks.tag).not.toHaveBeenCalled()
    expect(mocks.insert).not.toHaveBeenCalled()
  })
  it.each([
    "",
    "  ",
    "x".repeat(2001),
  ])("rejects invalid text %#", async (messageText) => {
    await expect(
      createTagFollowupRule({ ...valid, messageText }),
    ).rejects.toThrow("Message text")
  })
  it.each([30, 1380])("accepts delay boundary %i", async (delayMinutes) => {
    await expect(
      createTagFollowupRule({ ...valid, delayMinutes }),
    ).resolves.toEqual({ id: "3" })
  })
  it("rejects foreign workspace tags", async () => {
    mocks.tag.mockResolvedValue(undefined)
    await expect(createTagFollowupRule(valid)).rejects.toThrow(
      "Tag must belong to workspace",
    )
    expect(mocks.insert).not.toHaveBeenCalled()
  })
})

describe("claim and acknowledgement safety", () => {
  it("returns immediately for a restricted empty preview", async () => {
    await expect(
      previewQuickBroadcastAudience({
        workspaceId: "1",
        inboxIds: ["9"],
        allowedInboxIds: [],
        includeTagIds: [],
        excludeTagIds: [],
      }),
    ).resolves.toEqual({
      totalCount: 0,
      inboxBreakdown: [],
      sampleContacts: [],
    })
  })
  it("does not scan when the transaction advisory lock is held elsewhere", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [{ locked: false }] })
    const tx = { execute }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    await expect(claimDueTagFollowups()).resolves.toEqual([])
    const query = new PgDialect().sqlToQuery(execute.mock.calls[0]?.[0])
    expect(query.sql).toContain("pg_try_advisory_xact_lock")
    expect(query.sql).not.toContain("pg_try_advisory_lock(")
  })
  it("claims pending recipients using SKIP LOCKED on the transaction", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [] })
    const where = vi.fn().mockResolvedValue([])
    const tx = {
      update: vi.fn(() => ({ set: vi.fn(() => ({ where })) })),
      query: {
        quickBroadcastModel: {
          findFirst: vi.fn().mockResolvedValue({
            id: "4",
            workspaceId: "1",
            status: "sending",
          }),
        },
      },
      execute,
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    const result = await claimQuickBroadcastBatch("4", 50)
    expect(result.items).toEqual([])
    const query = new PgDialect().sqlToQuery(execute.mock.calls[0]?.[0])
    expect(query.sql).toContain("FOR UPDATE SKIP LOCKED")
    expect(query.sql).toContain("status = 'pending'")
    expect(query.sql).toContain("SET status = 'processing'")
    expect(query.params).toEqual(["4", 50])
  })
  it.each([
    false,
    true,
  ])("increments follow-up counters only for a newly acknowledged claim: %s", async (changed) => {
    const returning = vi.fn().mockResolvedValue(changed ? [{ id: "2" }] : [])
    const where = vi.fn(
      (_condition: Parameters<PgDialect["sqlToQuery"]>[0]) => ({ returning }),
    )
    const update = vi.fn(() => ({ set: vi.fn(() => ({ where })) }))
    mocks.transaction.mockImplementation((callback) => callback({ update }))
    await markTagFollowupDeliveryResult({
      workspaceId: "1",
      deliveryId: "2",
      ruleId: "3",
      status: "sent",
    })
    expect(update).toHaveBeenCalledTimes(changed ? 2 : 1)
    const query = new PgDialect().sqlToQuery(where.mock.calls[0]?.[0])
    expect(query.params).toEqual(["2", "3", "1", "queued"])
  })
  it.each([
    false,
    true,
  ])("increments broadcast counters only for a newly acknowledged recipient: %s", async (changed) => {
    const returning = vi.fn().mockResolvedValue(changed ? [{ id: "2" }] : [])
    const where = vi.fn(
      (_condition: Parameters<PgDialect["sqlToQuery"]>[0]) => ({ returning }),
    )
    const update = vi.fn(() => ({ set: vi.fn(() => ({ where })) }))
    mocks.transaction.mockImplementation((callback) => callback({ update }))
    await markQuickBroadcastRecipientResult({
      recipientId: "2",
      quickBroadcastId: "3",
      status: "sent",
    })
    expect(update).toHaveBeenCalledTimes(changed ? 2 : 1)
    const query = new PgDialect().sqlToQuery(where.mock.calls[0]?.[0])
    expect(query.params).toEqual(["2", "3", "processing"])
  })
})

function resultChain(rows: unknown[]) {
  const chain = Object.assign(Promise.resolve(rows), {
    from: vi.fn(),
    innerJoin: vi.fn(),
    where: vi.fn(),
    orderBy: vi.fn(),
    limit: vi.fn(),
    returning: vi.fn(),
    values: vi.fn(),
    onConflictDoNothing: vi.fn(),
    set: vi.fn(),
  })
  for (const method of [
    chain.from,
    chain.innerJoin,
    chain.where,
    chain.orderBy,
    chain.limit,
    chain.returning,
    chain.values,
    chain.onConflictDoNothing,
    chain.set,
  ]) {
    method.mockReturnValue(chain)
  }
  return chain
}
const audienceInput = {
  workspaceId: "1",
  inboxIds: [],
  includeTagIds: [],
  excludeTagIds: [],
  allowedInboxIds: null,
}
const broadcastInput = {
  ...audienceInput,
  name: "Campaign",
  messageText: "Hello",
  imageUrls: [],
  createdByUserId: "8",
}
const ruleInput = {
  workspaceId: "1",
  tagId: "2",
  name: "Follow up",
  messageText: "Hello",
  delayMinutes: 30,
}
const candidate = {
  conversation: { id: "10" },
  contact: { id: "11", fullName: "An" },
  contactInbox: {
    id: "12",
    inboxId: "13",
    channel: "webchat",
    lastIncomingMessageAt: new Date("2026-12-20T10:00:00Z"),
  },
  inboxName: "Website",
}

describe("workspace-scoped service behavior", () => {
  it("lists scoped rules and deliveries with joined names", async () => {
    const chain = resultChain([{ id: "2", ruleName: "Follow up" }])
    mocks.select.mockReturnValue(chain)
    await expect(listTagFollowupRules("1")).resolves.toHaveLength(1)
    await expect(listTagFollowupDeliveries("1")).resolves.toHaveLength(1)
    expect(
      new PgDialect().sqlToQuery(chain.where.mock.calls[0]?.[0]).params,
    ).toEqual(["1"])
  })
  it("updates a rule only in its workspace and never writes the input id", async () => {
    const chain = resultChain([{ id: "3" }])
    mocks.update.mockReturnValue(chain)
    await expect(
      updateTagFollowupRule({ ...ruleInput, id: "3" }),
    ).resolves.toEqual({ id: "3" })
    expect(chain.set.mock.calls[0]?.[0]).not.toHaveProperty("id")
    expect(
      new PgDialect().sqlToQuery(chain.where.mock.calls[0]?.[0]).params,
    ).toEqual(["1", "3"])
  })
  it("rejects updating a missing or foreign rule", async () => {
    mocks.update.mockReturnValue(resultChain([]))
    await expect(
      updateTagFollowupRule({ ...ruleInput, id: "3" }),
    ).rejects.toThrow("not found")
  })
  it("toggles only scoped rules and rejects missing rows", async () => {
    mocks.update
      .mockReturnValueOnce(resultChain([{ id: "3", enabled: false }]))
      .mockReturnValueOnce(resultChain([]))
    await expect(
      toggleTagFollowupRule({ workspaceId: "1", id: "3", enabled: false }),
    ).resolves.toHaveProperty("enabled", false)
    await expect(
      toggleTagFollowupRule({ workspaceId: "1", id: "3", enabled: true }),
    ).rejects.toThrow("not found")
  })
  it("deletes only the requested workspace rule", async () => {
    const chain = resultChain([{ id: "3" }])
    mocks.delete.mockReturnValue(chain)
    await expect(
      deleteTagFollowupRule({ workspaceId: "1", id: "3" }),
    ).resolves.toHaveLength(1)
    expect(
      new PgDialect().sqlToQuery(chain.where.mock.calls[0]?.[0]).params,
    ).toEqual(["1", "3"])
  })
  it.each([
    "",
    "x".repeat(121),
  ])("rejects invalid rule name %#", async (name) => {
    await expect(createTagFollowupRule({ ...ruleInput, name })).rejects.toThrow(
      "Name",
    )
  })
  it("deduplicates a preview by the database conversation selection and groups inboxes", async () => {
    const chain = resultChain([
      candidate,
      { ...candidate, contact: { id: "14" }, conversation: { id: "15" } },
    ])
    mocks.selectDistinctOn.mockReturnValue(chain)
    const preview = await previewQuickBroadcastAudience({
      ...audienceInput,
      inboxIds: ["13"],
      includeTagIds: ["2"],
      excludeTagIds: ["3"],
    })
    expect(preview.totalCount).toBe(2)
    expect(preview.inboxBreakdown).toEqual([
      { inboxId: "13", inboxName: "Website", channel: "webchat", count: 2 },
    ])
    expect(preview.sampleContacts[0]).toEqual({
      contactId: "11",
      name: "An",
      inboxName: "Website",
    })
    const query = new PgDialect().sqlToQuery(chain.where.mock.calls[0]?.[0])
    expect(query.sql).toContain("NOT EXISTS")
    expect(query.params).toContain("13")
  })
  it("creates recipients and records the actual inserted count in one transaction", async () => {
    const inserted = resultChain([{ id: "20" }])
    const updated = resultChain([{ id: "20", totalRecipients: 1 }])
    const tx = {
      insert: vi.fn(() => inserted),
      update: vi.fn(() => updated),
      selectDistinctOn: vi.fn(() => resultChain([candidate])),
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    await expect(createQuickBroadcast(broadcastInput)).resolves.toHaveProperty(
      "totalRecipients",
      1,
    )
    expect(tx.insert).toHaveBeenCalledTimes(2)
    expect(inserted.onConflictDoNothing).toHaveBeenCalledOnce()
  })
  it("throws within the transaction when no eligible audience exists", async () => {
    const tx = {
      insert: vi.fn(() => resultChain([{ id: "20" }])),
      selectDistinctOn: vi.fn(() => resultChain([])),
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    await expect(createQuickBroadcast(broadcastInput)).rejects.toThrow(
      "No eligible contacts within 24h window",
    )
    expect(tx.insert).toHaveBeenCalledOnce()
  })
  it("rejects when recipient insertion returns no rows", async () => {
    const tx = {
      insert: vi
        .fn()
        .mockReturnValueOnce(resultChain([{ id: "20" }]))
        .mockReturnValueOnce(resultChain([])),
      selectDistinctOn: vi.fn(() => resultChain([candidate])),
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    await expect(createQuickBroadcast(broadcastInput)).rejects.toThrow(
      "No eligible contacts within 24h window",
    )
  })
  it.each([
    [{ name: "" }, "Name"],
    [{ messageText: "" }, "Message text"],
    [
      {
        imageUrls: [
          "https://example.com/",
          "https://example.com/",
          "https://example.com/",
          "https://example.com/",
          "https://example.com/",
        ],
      },
      "At most 4",
    ],
    [{ imageUrls: [""] }, "must not be empty"],
  ])("rejects invalid broadcast input %#", async (changes, message) => {
    await expect(
      createQuickBroadcast({ ...broadcastInput, ...changes }),
    ).rejects.toThrow(message)
  })
  it("rejects requesting an inbox outside member permissions", async () => {
    mocks.inboxes.mockResolvedValue(["13"])
    await expect(
      createQuickBroadcast({
        ...broadcastInput,
        inboxIds: ["13"],
        allowedInboxIds: ["14"],
      }),
    ).rejects.toThrow("Inbox access denied")
  })
  it("lists only workspace broadcasts", async () => {
    const chain = resultChain([{ id: "20" }])
    mocks.select.mockReturnValue(chain)
    await expect(listQuickBroadcasts("1")).resolves.toHaveLength(1)
    expect(
      new PgDialect().sqlToQuery(chain.where.mock.calls[0]?.[0]).params,
    ).toEqual(["1"])
  })
  it.each([
    0, 1,
  ])("finalizes only with no pending or processing recipients: %i", async (count) => {
    mocks.select.mockReturnValue(resultChain([{ count }]))
    mocks.update.mockReturnValue(resultChain([]))
    await expect(finalizeQuickBroadcastIfDone("20")).resolves.toEqual({
      hasMorePending: count > 0,
    })
    expect(mocks.update).toHaveBeenCalledTimes(count ? 0 : 1)
  })
  it("loads the rows belonging to an atomic broadcast claim", async () => {
    const tx = {
      update: vi.fn(() => resultChain([])),
      query: {
        quickBroadcastModel: {
          findFirst: vi.fn().mockResolvedValue({
            id: "20",
            workspaceId: "1",
            status: "sending",
          }),
        },
      },
      execute: vi.fn().mockResolvedValue({ rows: [{ id: "30" }] }),
      select: vi.fn(() =>
        resultChain([{ ...candidate, recipient: { id: "30" } }]),
      ),
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    const result = await claimQuickBroadcastBatch("20")
    expect(result.items).toHaveLength(1)
  })
  it.each([
    undefined,
    { id: "20", status: "completed" },
  ])("does not claim a missing or completed campaign %#", async (broadcast) => {
    const tx = {
      update: vi.fn(() => resultChain([])),
      query: {
        quickBroadcastModel: {
          findFirst: vi.fn().mockResolvedValue(broadcast),
        },
      },
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    if (!broadcast) {
      await expect(claimQuickBroadcastBatch("20")).rejects.toThrow("not found")
      return
    }
    await expect(claimQuickBroadcastBatch("20")).resolves.toHaveProperty(
      "items",
      [],
    )
  })
  it.each([
    true,
    false,
  ])("claims follow-ups with order and inbox scope enabled: %s", async (stopOnOrder) => {
    const rule = {
      id: "2",
      workspaceId: "1",
      tagId: "3",
      delayMinutes: 30,
      stopOnOrder,
      inboxIds: stopOnOrder ? ["13"] : [],
    }
    const chain = resultChain([candidate])
    const insert = resultChain([{ id: "30" }])
    const tx = {
      execute: vi.fn().mockResolvedValue({ rows: [{ locked: true }] }),
      select: vi.fn(() => resultChain([rule])),
      selectDistinctOn: vi.fn(() => chain),
      insert: vi.fn(() => insert),
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    const result = await claimDueTagFollowups(new Date("2026-12-20T12:00:00Z"))
    expect(result).toHaveLength(1)
    expect(insert.onConflictDoNothing).toHaveBeenCalledOnce()
    const query = new PgDialect().sqlToQuery(chain.where.mock.calls[0]?.[0])
    expect(query.sql).toContain('"TagFollowupDelivery"')
    expect(query.sql.includes('"InboxOrder"')).toBe(stopOnOrder)
    expect(query.sql).toContain('"sourceId" is null')
  })
  it("respects the global follow-up batch limit", async () => {
    const tx = {
      execute: vi.fn().mockResolvedValue({ rows: [{ locked: true }] }),
      select: vi.fn(() => resultChain([{ id: "2" }])),
    }
    mocks.transaction.mockImplementation((callback) => callback(tx))
    await expect(claimDueTagFollowups(new Date(), 0)).resolves.toEqual([])
  })
})
