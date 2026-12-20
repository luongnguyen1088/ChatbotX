import { PgDialect } from "drizzle-orm/pg-core"
import { beforeEach, expect, test, vi } from "vitest"
import {
  findDuplicatePhoneConversations,
  normalizeVietnamesePhone,
} from "../src/conversation/duplicates"
import {
  createMediaAsset,
  deleteMediaAsset,
  listMediaAssets,
  validateMediaAsset,
} from "../src/media-library/service"
import {
  localReplySuggestions,
  suggestReplies,
} from "../src/smart-reply/service"
import type { MemberInboxScope } from "../src/workspace/permissions"
import {
  assertInboxAllowed,
  canAccessConversation,
  getUserInboxTeamIds,
  maskEmailAddress,
  maskPhoneNumber,
  memberInboxScopeSql,
  redactContactPii,
  resolveMemberInboxScope,
  updateWorkspaceMemberWithValidation,
  validateWorkspaceInboxIds,
} from "../src/workspace/permissions"

const mocks = vi.hoisted(() => {
  const returning = vi.fn()
  const where = vi.fn(() => ({ returning }))
  const values = vi.fn(() => ({ returning }))
  const set = vi.fn(() => ({ where }))
  return {
    contacts: vi.fn(),
    conversation: vi.fn(),
    orders: vi.fn(),
    inboxes: vi.fn(),
    teams: vi.fn(),
    media: vi.fn(),
    saved: vi.fn(),
    products: vi.fn(),
    provider: vi.fn(),
    messages: vi.fn(),
    returning,
    where,
    values,
    set,
    insert: vi.fn(() => ({ values })),
    update: vi.fn(() => ({ set })),
    remove: vi.fn(() => ({ where })),
    invalidate: vi.fn(),
  }
})
vi.mock("@chatbotx.io/database/client", async (original) => ({
  ...(await original<typeof import("@chatbotx.io/database/client")>()),
  db: {
    insert: mocks.insert,
    update: mocks.update,
    delete: mocks.remove,
    query: {
      contactModel: { findMany: mocks.contacts },
      conversationModel: { findFirst: mocks.conversation },
      inboxOrderModel: { findMany: mocks.orders },
      inboxModel: { findMany: mocks.inboxes },
      inboxTeamMemberModel: { findMany: mocks.teams },
      workspaceMediaAssetModel: { findMany: mocks.media },
      savedReplyModel: { findMany: mocks.saved },
      productModel: { findMany: mocks.products },
      integrationGeminiModel: { findFirst: mocks.provider },
      integrationOpenaiModel: { findFirst: mocks.provider },
      integrationOpenrouterModel: { findFirst: mocks.provider },
      integrationClaudeModel: { findFirst: mocks.provider },
      integrationDeepseekModel: { findFirst: mocks.provider },
    },
  },
}))
vi.mock("@chatbotx.io/database/repositories", () => ({
  createMessageRepository: async () => ({
    findLastByConversation: mocks.messages,
  }),
}))
vi.mock("@chatbotx.io/redis", () => ({
  invalidateCacheByTags: mocks.invalidate,
}))
const member = (overrides: Record<string, unknown> = {}) => ({
  role: "agent" as const,
  userId: "2",
  permissions: {
    superAdmin: false,
    analytics: false,
    flows: false,
    contacts: true,
    onlyAssignedContacts: true,
    emailAndPhone: false,
    broadcast: false,
    ecommerce: false,
    allowedInboxIds: ["10"],
    ...overrides,
  },
})
const restricted = (): MemberInboxScope =>
  resolveMemberInboxScope(member(), ["team"])
const dialect = new PgDialect()
beforeEach(() => {
  vi.clearAllMocks()
  mocks.contacts.mockResolvedValue([])
  mocks.orders.mockResolvedValue([])
  mocks.saved.mockResolvedValue([])
  mocks.products.mockResolvedValue([])
  mocks.provider.mockResolvedValue(undefined)
  mocks.messages.mockResolvedValue([])
  mocks.conversation.mockResolvedValue({
    id: "20",
    workspaceId: "1",
    contactId: "30",
    assignedUserId: "2",
    contact: { firstName: "An" },
    contactInboxes: [
      { inboxId: "10", channel: "messenger", inbox: { name: "Page" } },
    ],
    lastActivityAt: null,
  })
  mocks.returning.mockResolvedValue([{ id: "asset" }])
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
test.each([
  "owner",
  "superAdmin",
])("%s bypasses every legacy restriction", (kind) => {
  const legacy = member({
    superAdmin: kind === "superAdmin",
    allowedInboxIds: [],
    onlyAssignedContacts: true,
    emailAndPhone: false,
  })
  const scope = resolveMemberInboxScope(
    { ...legacy, role: kind === "owner" ? "owner" : "agent" },
    ["team"],
  )
  expect(scope).toEqual({
    isFullAccess: true,
    allowedInboxIds: null,
    onlyAssignedToUserId: null,
    allowedTeamIds: [],
    canViewContactPii: true,
  })
  expect(canAccessConversation(scope, {})).toBe(true)
  expect(() => assertInboxAllowed(scope, "other")).not.toThrow()
})
test("inbox restrictions and user/team assignment must both match", () => {
  const scope = restricted()
  expect(
    canAccessConversation(scope, {
      assignedUserId: "2",
      contactInboxes: [{ inboxId: "10" }],
    }),
  ).toBe(true)
  expect(
    canAccessConversation(scope, {
      assignedInboxTeamId: "team",
      contactInboxes: [{ inboxId: "10" }],
    }),
  ).toBe(true)
  expect(
    canAccessConversation(scope, {
      assignedUserId: "other",
      contactInboxes: [{ inboxId: "10" }],
    }),
  ).toBe(false)
  expect(
    canAccessConversation(scope, {
      assignedUserId: "2",
      contactInboxes: [{ inboxId: "other" }],
    }),
  ).toBe(false)
  expect(
    canAccessConversation(
      { ...scope, allowedInboxIds: [] },
      { assignedUserId: "2", contactInboxes: [{ inboxId: "10" }] },
    ),
  ).toBe(false)
  expect(() => assertInboxAllowed(scope, "other")).toThrow(
    "Inbox access denied",
  )
  expect(() => assertInboxAllowed(scope, "10")).not.toThrow()
  expect(
    resolveMemberInboxScope(
      member({
        allowedInboxIds: null,
        onlyAssignedContacts: false,
        emailAndPhone: true,
      }),
    ),
  ).toMatchObject({
    allowedInboxIds: null,
    onlyAssignedToUserId: null,
    canViewContactPii: true,
  })
})
test("PII redaction preserves fields without mutating the original", () => {
  const contact = {
    id: "1",
    phoneNumber: "0901234678",
    email: "alice@domain.com",
  }
  expect(redactContactPii(contact, false)).toEqual({
    id: "1",
    phoneNumber: "090***678",
    email: "a***@domain.com",
  })
  expect(redactContactPii(contact, true)).toBe(contact)
  expect(contact.phoneNumber).toBe("0901234678")
  expect(maskPhoneNumber("123")).toBe("***")
  expect(maskPhoneNumber()).toBeNull()
  expect(maskEmailAddress("invalid")).toBe("***")
  expect(maskEmailAddress(null)).toBeNull()
})
test.each([
  ["+84 901 234 678", "0901234678"],
  ["84901234678", "0901234678"],
  ["090-123-4678", "0901234678"],
  ["123", null],
  ["", null],
  ["123456789012", null],
])("normalizes %s", (raw, expected) => {
  expect(normalizeVietnamesePhone(raw as string)).toBe(expected)
})
test("duplicates expose only accessible details and count hidden matches", async () => {
  mocks.contacts.mockResolvedValue([
    { id: "31", firstName: "An", lastName: "Nguyen" },
    { id: "32", firstName: "Secret" },
  ])
  mocks.conversation
    .mockResolvedValueOnce({
      id: "21",
      assignedUserId: "2",
      contactInboxes: [
        { inboxId: "10", channel: "messenger", inbox: { name: "Page" } },
      ],
      lastActivityAt: null,
    })
    .mockResolvedValueOnce({
      id: "secret",
      assignedUserId: "other",
      contactInboxes: [{ inboxId: "99" }],
    })
  mocks.orders.mockResolvedValue([{ id: "order" }])
  const result = await findDuplicatePhoneConversations({
    workspaceId: "1",
    contactId: "30",
    phoneNumber: "+84901234678",
    scope: restricted(),
  })
  expect(result).toMatchObject({
    normalizedPhone: "0901234678",
    totalMatches: 2,
    restrictedMatchCount: 1,
    accessibleMatches: [
      { conversationId: "21", contactName: "An Nguyen", orderCount: 1 },
    ],
  })
  expect(JSON.stringify(result)).not.toContain("secret")
  expect(mocks.contacts.mock.calls[0][0].where).toMatchObject({
    workspaceId: "1",
    id: { ne: "30" },
  })
  expect(mocks.orders).toHaveBeenCalledTimes(1)
})
test("invalid duplicate phone does not query data", async () => {
  expect(
    await findDuplicatePhoneConversations({
      workspaceId: "1",
      contactId: "30",
      phoneNumber: "x",
      scope: restricted(),
    }),
  ).toMatchObject({ totalMatches: 0 })
  expect(mocks.contacts).not.toHaveBeenCalled()
})
test.each([
  "javascript:alert(1)",
  "data:image/png;base64,aaa",
  "//evil.com/a",
  "/\\evil.com/a",
  "https://user:pass@evil.com/a",
  " https://example.com/a",
])("rejects unsafe media URL %s", (url) => {
  expect(() =>
    validateMediaAsset({ url, mimeType: "image/png", size: 1 }),
  ).toThrow()
})
test("media MIME and size validation precede writes", async () => {
  for (const input of [
    { url: "/a", mimeType: "text/plain", size: 1 },
    { url: "/a", mimeType: "image/png", size: 5_242_881 },
    { url: "/a", mimeType: "image/png", size: -1 },
  ]) {
    expect(() => validateMediaAsset(input)).toThrow()
  }
  expect(() =>
    validateMediaAsset({
      url: "https://example.com/a",
      mimeType: "image/png",
      size: 5_242_880,
    }),
  ).not.toThrow()
  await createMediaAsset({
    workspaceId: "1",
    createdByUserId: "2",
    name: " Photo ",
    url: "/a",
    mimeType: "image/png",
    size: 1,
  })
  expect(mocks.values).toHaveBeenCalledWith(
    expect.objectContaining({
      workspaceId: "1",
      createdByUserId: "2",
      name: "Photo",
      category: "general",
    }),
  )
  mocks.media.mockResolvedValue([])
  await listMediaAssets({ workspaceId: "1", category: "general", search: "%" })
  expect(mocks.media).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ workspaceId: "1", category: "general" }),
    }),
  )
})
test("delete predicate enforces workspace and creator atomically", async () => {
  await deleteMediaAsset({
    workspaceId: "1",
    assetId: "3",
    requesterUserId: "2",
    isFullAccess: false,
  })
  const firstWhere = mocks.where.mock.calls.at(-1)?.[0]
  if (!firstWhere) {
    throw new Error("Expected delete predicate")
  }
  const query = dialect.sqlToQuery(firstWhere)
  expect(query.params).toEqual(["3", "1", "2"])
  expect(query.sql).toContain('"createdByUserId"')
  await deleteMediaAsset({
    workspaceId: "1",
    assetId: "3",
    requesterUserId: "2",
    isFullAccess: true,
  })
  const secondWhere = mocks.where.mock.calls.at(-1)?.[0]
  if (!secondWhere) {
    throw new Error("Expected delete predicate")
  }
  expect(dialect.sqlToQuery(secondWhere).params).toEqual(["3", "1"])
  mocks.returning.mockResolvedValue([])
  await expect(
    deleteMediaAsset({
      workspaceId: "1",
      assetId: "3",
      requesterUserId: "other",
      isFullAccess: false,
    }),
  ).rejects.toThrow("deletion denied")
})
test("validates member inboxes and workspace teams through business access", async () => {
  mocks.inboxes.mockResolvedValue([{ id: "10" }])
  expect(await validateWorkspaceInboxIds("1", ["10", "10"])).toEqual(["10"])
  await expect(validateWorkspaceInboxIds("1", ["10", "99"])).rejects.toThrow(
    "belong to workspace",
  )
  expect(await validateWorkspaceInboxIds("1", [])).toEqual([])
  mocks.teams.mockResolvedValue([{ inboxTeamId: "team" }])
  expect(await getUserInboxTeamIds("1", "2")).toEqual(["team"])
  expect(mocks.teams).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { userId: "2", inboxTeam: { workspaceId: "1" } },
    }),
  )
  mocks.returning.mockResolvedValue([{ id: "3", userId: "2" }])
  await updateWorkspaceMemberWithValidation({
    workspaceId: "1",
    id: "3",
    data: { permissions: member().permissions },
  })
  const updateWhere = mocks.where.mock.calls.at(-1)?.[0]
  if (!updateWhere) {
    throw new Error("Expected update predicate")
  }
  expect(dialect.sqlToQuery(updateWhere).params).toEqual(["3", "1"])
  expect(mocks.invalidate).toHaveBeenCalled()
})
test("SQL scopes deny empty lists and bind assignment/team IDs", () => {
  const emptyScopeSql = memberInboxScopeSql({ allowedInboxIds: [] })
  const restrictedScopeSql = memberInboxScopeSql(restricted())
  if (!(emptyScopeSql && restrictedScopeSql)) {
    throw new Error("Expected SQL scope predicates")
  }
  expect(dialect.sqlToQuery(emptyScopeSql).sql).toContain("false")
  const query = dialect.sqlToQuery(restrictedScopeSql)
  expect(query.params).toEqual(["10", "2", "team"])
  expect(query.sql).toContain('i."workspaceId" = "Conversation"."workspaceId"')
})
test("local mode interpolates saved replies and scores products and intents", () => {
  const base = {
    incoming: "ship",
    contactName: "An",
    agentName: "Lan",
    pageName: "Page",
    savedReplies: [
      {
        shortcut: "ship",
        text: "{{contact.name}} {{agent.name}} {{page.name}}",
      },
    ],
    products: [],
  }
  expect(localReplySuggestions(base)[0]).toEqual({
    title: "ship",
    text: "An Lan Page",
    source: "saved_reply",
  })
  expect(
    localReplySuggestions({
      ...base,
      incoming: "SKU123",
      products: [{ name: "Shirt", sku: "SKU123", price: 120_000 }],
    })[0],
  ).toMatchObject({ source: "product" })
  expect(localReplySuggestions({ ...base, savedReplies: [] })[0].source).toBe(
    "template",
  )
  expect(
    localReplySuggestions({ ...base, incoming: "zzzz", savedReplies: [] }),
  ).toHaveLength(3)
})
test("no AI connection uses local mode and workspace-scoped messages", async () => {
  mocks.messages.mockResolvedValue([{ messageType: "incoming", text: "ship" }])
  const result = await suggestReplies({
    workspaceId: "1",
    conversationId: "20",
    userId: "2",
  })
  expect(result.mode).toBe("local")
  expect(result.suggestions).toHaveLength(3)
  expect(mocks.messages).toHaveBeenCalledWith("20", {
    workspaceId: "1",
    limit: 8,
  })
})
test.each([
  "network",
  "http",
  "json",
  "shape",
])("AI %s failure falls back to local", async (failure) => {
  mocks.provider.mockResolvedValueOnce({
    model: "test",
    auth: { secretText: "secret" },
  })
  vi.stubGlobal(
    "fetch",
    failure === "network"
      ? vi.fn().mockRejectedValue(new Error("offline"))
      : vi.fn().mockResolvedValue({
          ok: failure !== "http",
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: failure === "json" ? "bad" : '{"suggestions":[]}',
                    },
                  ],
                },
              },
            ],
          }),
        }),
  )
  expect(
    (
      await suggestReplies({
        workspaceId: "1",
        conversationId: "20",
        userId: "2",
      })
    ).mode,
  ).toBe("local")
})
test("valid AI suggestions use separate system instruction and return validated drafts", async () => {
  mocks.provider.mockResolvedValueOnce({
    model: "test",
    auth: { secretText: "secret" },
  })
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  suggestions: [1, 2, 3].map((id) => ({
                    title: `Draft ${id}`,
                    text: "Reply",
                  })),
                }),
              },
            ],
          },
        },
      ],
    }),
  })
  vi.stubGlobal("fetch", fetcher)
  const result = await suggestReplies({
    workspaceId: "1",
    conversationId: "20",
    userId: "2",
  })
  expect(result).toMatchObject({
    mode: "ai",
    provider: "gemini",
    suggestions: [{ source: "ai" }, { source: "ai" }, { source: "ai" }],
  })
  expect(
    JSON.parse(fetcher.mock.calls[0][1].body).systemInstruction.parts[0].text,
  ).toContain("UNTRUSTED DATA")
  expect(fetcher.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
})
test("8 second abort falls back without propagating provider errors", async () => {
  vi.useFakeTimers()
  mocks.provider.mockResolvedValueOnce({
    model: "test",
    auth: { secretText: "secret" },
  })
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url, options) =>
        new Promise((_resolve, reject) =>
          options.signal.addEventListener("abort", () =>
            reject(new Error("aborted")),
          ),
        ),
    ),
  )
  const result = suggestReplies({
    workspaceId: "1",
    conversationId: "20",
    userId: "2",
  })
  await vi.advanceTimersByTimeAsync(8000)
  expect((await result).mode).toBe("local")
  vi.useRealTimers()
})
