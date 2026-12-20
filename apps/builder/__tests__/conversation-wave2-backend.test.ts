// @vitest-environment node

import { type SQL, sql } from "@chatbotx.io/database/client"
import { beforeEach, expect, test, vi } from "vitest"
import { markAllReadAction } from "../src/features/conversations/actions/mark-all-read.action"
import { setConversationReminderAction } from "../src/features/conversations/actions/set-conversation-reminder.action"
import { buildConversationWhere } from "../src/features/conversations/queries/build-conversation-where"
import { getConversationCounts } from "../src/features/conversations/queries/get-conversation-counts.query"
import { listConversationsRequest } from "../src/features/conversations/schema/query"
import {
  conversationResource,
  getConversationCountsResponse,
} from "../src/features/conversations/schema/resource"
import { seedInboxPresetsAction } from "../src/features/workspaces/actions/seed-inbox-presets.action"

const mocks = vi.hoisted(() => ({
  reminder: vi.fn(),
  read: vi.fn(),
  seed: vi.fn(),
  counts: vi.fn(),
  access: vi.fn(),
  scope: vi.fn(),
  conversationAccess: vi.fn(),
}))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: {
    setConversationReminder: mocks.reminder,
    markAllConversationsRead: mocks.read,
    getInboxCounts: mocks.counts,
  },
  seedInboxStarterPresets: mocks.seed,
  assertInboxAllowed: vi.fn(),
}))
vi.mock("../src/features/conversations/queries/member-inbox-scope", () => ({
  getCurrentMemberInboxScope: mocks.scope,
  assertCurrentMemberConversationAccess: mocks.conversationAccess,
}))
vi.mock("@/lib/auth/utils", () => ({
  assertCurrentUserCanAccessChatbot: mocks.access,
}))
vi.mock("@/lib/safe-action", () => ({
  workspaceActionClient: {
    bindArgsSchemas: () => ({
      inputSchema: () => ({ action: (handler: unknown) => handler }),
      action: (handler: unknown) => handler,
    }),
  },
}))
vi.mock("@chatbotx.io/database/queries", () => ({
  applyContactFilter: () => ({}),
}))

const fullScope = {
  isFullAccess: true,
  allowedInboxIds: null,
  onlyAssignedToUserId: null,
  allowedTeamIds: [],
  canViewContactPii: true,
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.scope.mockResolvedValue({ user: { id: "2" }, scope: fullScope })
  mocks.conversationAccess.mockResolvedValue({
    user: { id: "2" },
    scope: fullScope,
  })
})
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

test("escapes message ILIKE metacharacters, binds workspace, and keeps cursor separate", () => {
  const where = buildConversationWhere(
    "10",
    { keyword: "  a%_\\b  ", searchScope: "message" },
    { id: "5", lastActivityAt: new Date() },
  )
  expect(where.workspaceId).toBe("10")
  expect(where.OR).toBeDefined()
  const match = (where.AND as { RAW: (table: { id: SQL }) => SQL }[])[0]
  const query = dialect.sqlToQuery(
    match.RAW({ id: sql.raw('"Conversation"."id"') }),
  )
  expect(query.params).toEqual(["10", "%a\\%\\_\\\\b%"])
  expect(query.sql).toContain('m."conversationId" = "Conversation"."id"')
  expect(query.sql).toContain('m."workspaceId" = $1')
  expect(query.sql).toContain('m."deletedAt" IS NULL')
  expect(query.sql).toContain("m.\"createdAt\" >= NOW() - INTERVAL '90 days'")
  expect(query.sql).toContain("ESCAPE '\\'")
})
test("contact scope searches names/phone and all scope ORs contact and message", () => {
  const contact = buildConversationWhere(
    "10",
    { keyword: "An", searchScope: "contact" },
    null,
  )
  expect(contact.contact).toMatchObject({
    OR: [
      { firstName: { ilike: "%an%" } },
      { lastName: { ilike: "%an%" } },
      { phoneNumber: { ilike: "%an%" } },
    ],
  })
  const all = buildConversationWhere("10", { keyword: "An" }, null)
  expect((all.AND as { OR: unknown[] }[])[0]?.OR).toHaveLength(2)
  const short = buildConversationWhere(
    "10",
    { keyword: "a", searchScope: "message" },
    null,
  )
  expect(dialect.sqlToQuery((short.AND as { RAW: SQL }[])[0].RAW).sql).toBe(
    "false",
  )
})
test("due reminders are active, due now, and exposed by query/resource schemas", () => {
  const input = listConversationsRequest.parse({
    workspaceId: "10",
    tags: ["reminderDue"],
    searchScope: "message",
  })
  const where = buildConversationWhere("10", input, null)
  expect(where).toMatchObject({
    workspaceId: "10",
    archivedAt: { isNull: true },
    reminderAt: { isNotNull: true },
  })
  expect(dialect.sqlToQuery((where.reminderAt as { lte: SQL }).lte).sql).toBe(
    "now()",
  )
  expect(
    getConversationCountsResponse.shape.reminderDue.safeParse(-1).success,
  ).toBe(false)
  expect(getConversationCountsResponse.shape.reminderDue.parse(2)).toBe(2)
  expect(conversationResource.shape).toHaveProperty("reminderAt")
  expect(conversationResource.shape).toHaveProperty("reminderNote")
  expect(conversationResource.shape).toHaveProperty("reminderUserId")
  expect(conversationResource.shape).toHaveProperty("additionalAttributes")
})
test("counts use the authorized workspace and preserve reminderDue", async () => {
  mocks.access.mockResolvedValue({ user: { id: "2" } })
  mocks.counts.mockResolvedValue({ reminderDue: 3 })
  expect(await getConversationCounts("10")).toEqual({ reminderDue: 3 })
  expect(mocks.counts).toHaveBeenCalledWith({
    workspaceId: "10",
    userId: "2",
    scope: fullScope,
  })
})

type InvokeAction = (props: {
  bindArgsParsedInputs: string[]
  parsedInput: Record<string, unknown>
  ctx: { user: { id: string } }
}) => Promise<unknown>
test("actions use bound workspace and authenticated user rather than input overrides", async () => {
  const invoke = (action: unknown, parsedInput: Record<string, unknown>) =>
    (action as InvokeAction)({
      bindArgsParsedInputs: ["10"],
      parsedInput,
      ctx: { user: { id: "2" } },
    })
  await invoke(setConversationReminderAction, {
    workspaceId: "evil",
    conversationId: "20",
    reminderAt: null,
  })
  expect(mocks.reminder).toHaveBeenCalledWith({
    workspaceId: "10",
    conversationId: "20",
    reminderAt: null,
  })
  await invoke(markAllReadAction, {
    workspaceId: "evil",
    scope: "older_than_7d",
    inboxId: "30",
  })
  expect(mocks.read).toHaveBeenCalledWith({
    workspaceId: "10",
    scope: "older_than_7d",
    memberScope: fullScope,
    inboxId: "30",
  })
  await invoke(seedInboxPresetsAction, { userId: "evil", workspaceId: "evil" })
  expect(mocks.seed).toHaveBeenCalledWith({ workspaceId: "10", userId: "2" })
})
