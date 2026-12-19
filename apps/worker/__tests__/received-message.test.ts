import { UnrecoverableError } from "bullmq"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { mergeConversationAttribution } from "../../../packages/business/src/conversation/attribution"
import {
  containsVietnamesePhone,
  resolveWorkspaceInboxSettings,
} from "../../../packages/business/src/inbox-settings/helpers"
import { receiveMessage } from "../src/integration/handlers/received-message"
import { integrationService } from "../src/services/integrations"

// ---------------------------------------------------------------------------
// Hoist mock references
// ---------------------------------------------------------------------------

const {
  mockPersistAttribution,
  mockClearReminder,
  mockSettings,
  mockOnline,
  mockPickNext,
  mockAssignment,
  mockAttributes,
  mockChatAdd,
  mockCreateOrUpdate,
  mockCreateOrUpdateWithAttachments,
  mockCreateMessageRepository,
  mockDbUpdate,
  mockFindOrFail,
  mockFindContactInbox,
  mockRunChannelHandler,
  mockBroadcast,
  mockEmit,
  mockBuildContext,
  mockresolveTenantSettings,
  mockUpdateContactFromMessage,
  mockIntegrationQueueAdd,
  mockDbSet,
  mockDbTransaction,
  mockCreateNewContactWithMac,
  mockContactFindProfile,
  mockWorkspaceFind,
  mockQuotaIncrement,
} = vi.hoisted(() => {
  const mockDbSet = vi.fn()
  const updateChain = { set: mockDbSet, where: vi.fn() }
  updateChain.set.mockReturnValue(updateChain)
  updateChain.where.mockResolvedValue(undefined)
  const mockDbUpdate = vi.fn().mockReturnValue(updateChain)
  const mockDbTransaction = vi
    .fn()
    .mockImplementation((fn: (tx: unknown) => unknown) =>
      fn({ update: mockDbUpdate }),
    )

  const mockFindContactInbox = vi.fn()
  const mockFindOrFail = vi.fn()

  const mockRunChannelHandler = vi.fn()

  const mockCreateOrUpdate = vi.fn()
  const mockCreateOrUpdateWithAttachments = vi.fn()
  const mockCreateMessageRepository = vi.fn().mockResolvedValue({
    createOrUpdate: mockCreateOrUpdate,
    createOrUpdateWithAttachments: mockCreateOrUpdateWithAttachments,
  })

  return {
    mockPersistAttribution: vi.fn().mockResolvedValue(undefined),
    mockClearReminder: vi.fn().mockResolvedValue(undefined),
    mockSettings: vi.fn(),
    mockOnline: vi.fn(),
    mockPickNext: vi.fn(),
    mockAssignment: vi.fn(),
    mockAttributes: vi.fn(),
    mockChatAdd: vi.fn(),
    mockCreateOrUpdate,
    mockCreateOrUpdateWithAttachments,
    mockCreateMessageRepository,
    mockDbUpdate,
    mockFindContactInbox,
    mockFindOrFail,
    mockRunChannelHandler,
    mockBroadcast: vi.fn(),
    mockEmit: vi.fn().mockResolvedValue(undefined),
    mockBuildContext: vi.fn().mockResolvedValue({ workspaceId: "ws-1" }),
    mockresolveTenantSettings: vi.fn().mockResolvedValue({}),
    mockUpdateContactFromMessage: vi.fn().mockResolvedValue(undefined),
    mockIntegrationQueueAdd: vi.fn().mockResolvedValue(undefined),
    mockDbSet,
    mockDbTransaction,
    mockCreateNewContactWithMac: vi.fn(),
    mockContactFindProfile: vi
      .fn()
      .mockResolvedValue({ avatar: "existing", firstName: "Test" }),
    mockWorkspaceFind: vi.fn().mockResolvedValue(null),
    mockQuotaIncrement: vi.fn().mockResolvedValue(undefined),
  }
})

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock("@chatbotx.io/redis", () => ({
  distributedLock: {
    runExclusive: vi.fn(({ fn }: { fn: () => Promise<unknown> }) => fn()),
  },
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  createMessageRepository: mockCreateMessageRepository,
}))

vi.mock("@chatbotx.io/database/client", () => ({
  db: {
    update: mockDbUpdate,
    query: {
      contactInboxModel: { findFirst: mockFindContactInbox },
    },
    transaction: mockDbTransaction,
  },
  eq: vi.fn((col: unknown, val: unknown) => ({ __eq: [col, val] })),
  findOrFail: mockFindOrFail,
}))

vi.mock("@chatbotx.io/database/schema", () => ({
  contactInboxModel: {
    id: "id",
    lastMessageAt: "lastMessageAt",
    lastIncomingMessageAt: "lastIncomingMessageAt",
  },
  contactModel: { id: "id" },
  conversationModel: { id: "id", lastActivityAt: "lastActivityAt" },
}))

vi.mock("@chatbotx.io/business", () => ({
  getWorkspaceInboxSettings: mockSettings,
  getOnlineInboxAgentIds: mockOnline,
  pickNextRoundRobinAgent: mockPickNext,
  containsVietnamesePhone: (text: string) => containsVietnamesePhone(text),
  contactService: { findProfile: mockContactFindProfile },
  broadcastToWorkspaceParty: mockBroadcast,
  buildContext: mockBuildContext,
  resolveTenantSettings: mockresolveTenantSettings,
  updateContactFromMessage: mockUpdateContactFromMessage,
  workspaceService: { find: mockWorkspaceFind },
  conversationService: {
    persistSourceAttribution: mockPersistAttribution,
    clearIncomingReminder: mockClearReminder,
    findOrCreate: mockFindOrFail,
    updateAssignment: mockAssignment,
  },
  quotaEnforcementService: {
    increment: mockQuotaIncrement,
    createNewContactWithMac: mockCreateNewContactWithMac,
  },
  userQuotaService: {
    isLimitReached: vi.fn().mockResolvedValue(false),
    increment: vi.fn().mockResolvedValue(undefined),
  },
}))

vi.mock("@chatbotx.io/event-bus", () => ({
  emit: mockEmit,
}))

vi.mock("@chatbotx.io/events", () => ({
  emitContactCreated: vi.fn().mockResolvedValue(undefined),
  setWebhookExecutionContext: vi.fn(),
}))

vi.mock("@chatbotx.io/partysocket-config", () => ({
  RealtimeEventType: { messageCreated: "messageCreated" },
}))

vi.mock("@chatbotx.io/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@chatbotx.io/sdk")>()),
  SdkException: class SdkException extends Error {},
}))

vi.mock("@chatbotx.io/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@chatbotx.io/utils")>()
  return { ...actual, createId: vi.fn(() => "test-id") }
})

vi.mock("@chatbotx.io/flow-config", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@chatbotx.io/flow-config")>()
  return { ...actual }
})

vi.mock("@chatbotx.io/worker-config", () => ({
  chatQueue: { add: mockChatAdd },
  ChatJobAction: { changeChannelMessageState: "changeChannelMessageState" },
  IntegrationJobAction: {
    updateContactAvatar: "updateContactAvatar",
    runFlowPostback: "runFlowPostback",
    runFlowQuickReply: "runFlowQuickReply",
    runRef: "runRef",
  },
  integrationQueue: { add: mockIntegrationQueueAdd },
}))

vi.mock("../src/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

vi.mock("../src/services/integrations", () => ({
  allIntegrations: {
    messenger: {
      runChannelHandler: mockRunChannelHandler,
    },
  },
  integrationService: {
    identifyInboxAndIntegrationAuthFromIdentifier: vi.fn(),
  },
}))

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const fakeInbox = {
  id: "inbox-1",
  workspaceId: "ws-1",
  channel: "messenger",
} as unknown as import("@chatbotx.io/database/types").InboxModel

const fakeIntegrationRow = {
  id: "integration-1",
  auth: {},
  inboxId: "inbox-1",
} as unknown as { id: string; auth: unknown; inboxId: string }

const fakeContactInbox = {
  id: "ci-1",
  contactId: "contact-1",
  inboxId: "inbox-1",
  sourceId: "psid-123",
  channel: "messenger",
  source: "messenger",
} as unknown as import("@chatbotx.io/database/types").ContactInboxModel

const fakeConversation = {
  id: "conv-1",
  workspaceId: "ws-1",
  contactId: "contact-1",
} as unknown as import("@chatbotx.io/database/types").ConversationModel

const baseIncomingMessage = {
  sourceId: "msg-src-1",
  messageType: "incoming" as const,
  text: "hello",
  contentType: "text" as const,
  contentAttributes: {},
  attachments: undefined,
}

const fakeCreatedMessage = {
  id: "msg-created",
  sourceId: "msg-src-1",
  conversationId: "conv-1",
  contactInboxId: "ci-1",
  workspaceId: "ws-1",
  messageType: "incoming",
  contentType: "text",
  senderType: "contact",
  text: "hello",
  contentAttributes: {},
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
}

const baseProps = {
  integrationType: "messenger",
  integrationIdentifier: "inbox-1",
  payload: {},
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("receiveMessage — message repository branch", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fakeConversation.assignedUserId = null
    mockSettings.mockResolvedValue(resolveWorkspaceInboxSettings({}))
    mockOnline.mockResolvedValue(["2"])
    mockPickNext.mockResolvedValue("2")
    mockAssignment.mockResolvedValue([
      { ...fakeConversation, assignedUserId: "2" },
    ])
    mockAttributes.mockResolvedValue(undefined)
    mockChatAdd.mockResolvedValue(undefined)
    mockContactFindProfile.mockResolvedValue({
      avatar: "existing",
      firstName: "Test",
    })

    // Setup: existing contact inbox → skip transaction contact creation
    mockFindContactInbox.mockResolvedValue(fakeContactInbox)
    mockFindOrFail.mockResolvedValue(fakeConversation)

    vi.mocked(
      integrationService.identifyInboxAndIntegrationAuthFromIdentifier,
    ).mockResolvedValue({
      inbox: fakeInbox,
      integrationRow: fakeIntegrationRow,
    } as never)

    mockBuildContext.mockResolvedValue({ workspaceId: "ws-1" })
    mockresolveTenantSettings.mockResolvedValue({})
    mockCreateMessageRepository.mockResolvedValue({
      updateMessageAttributes: mockAttributes,
      createOrUpdate: mockCreateOrUpdate,
      createOrUpdateWithAttachments: mockCreateOrUpdateWithAttachments,
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: fakeCreatedMessage,
      isNew: true,
    })
    mockCreateOrUpdateWithAttachments.mockResolvedValue({
      result: { ...fakeCreatedMessage, attachments: [] },
      isNew: true,
    })
    mockEmit.mockResolvedValue(undefined)
    mockBroadcast.mockReturnValue(undefined)
    mockIntegrationQueueAdd.mockResolvedValue(undefined)
  })

  test("clears all reminder fields only for customer incoming messages", async () => {
    Object.assign(fakeConversation, {
      reminderAt: new Date(),
      reminderNote: "Call",
      reminderUserId: "2",
    })
    mockRunChannelHandler.mockResolvedValue({
      message: baseIncomingMessage,
      contact: { sourceId: "psid-123" },
    })
    const result = await receiveMessage(baseProps)
    expect(mockClearReminder).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      conversationId: "conv-1",
    })
    expect(result.conversation).toMatchObject({
      reminderAt: null,
      reminderNote: null,
      reminderUserId: null,
    })
  })

  test.each([
    "outgoing",
    "activity",
  ])("does not clear reminders on %s", async (messageType) => {
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, messageType },
      contact: { sourceId: "psid-123" },
    })
    await receiveMessage(baseProps)
    expect(mockClearReminder).not.toHaveBeenCalled()
  })

  test("persists attribution with workspace scope and tolerates persistence failures", async () => {
    const sourceAttribution = { source: "ADS", adId: "123" }
    mockPersistAttribution.mockRejectedValueOnce(
      new Error("database unavailable"),
    )
    mockRunChannelHandler.mockResolvedValue({
      message: baseIncomingMessage,
      sourceAttribution,
      contact: { sourceId: "psid-123" },
    })
    expect((await receiveMessage(baseProps)).message?.id).toBe("msg-created")
    expect(mockPersistAttribution).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      conversationId: "conv-1",
      sourceAttribution,
    })
  })

  const enableAssignment = (overrides = {}) => {
    mockSettings.mockResolvedValue(
      resolveWorkspaceInboxSettings({
        autoAssign: {
          enabled: true,
          onlyOnline: false,
          agentUserIds: ["3", "2", "1"],
          ...overrides,
        },
      }),
    )
    mockRunChannelHandler.mockResolvedValue({
      message: baseIncomingMessage,
      contact: { sourceId: "psid-123" },
    })
  }

  test("auto-assign preserves configured order and updates returned conversation", async () => {
    enableAssignment()
    const result = await receiveMessage(baseProps)
    expect(mockPickNext).toHaveBeenCalledWith("ws-1", ["3", "2", "1"])
    expect(mockAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "ws-1",
        assignedUserId: "2",
        assignedInboxTeamId: null,
      }),
    )
    expect(result.conversation.assignedUserId).toBe("2")
  })
  test("onlyOnline intersects while retaining configured order", async () => {
    enableAssignment({ onlyOnline: true })
    mockOnline.mockResolvedValue(["1", "3", "outsider"])
    await receiveMessage(baseProps)
    expect(mockPickNext).toHaveBeenCalledWith("ws-1", ["3", "1"])
  })
  test("keepPreviousAssignee skips existing assignee", async () => {
    enableAssignment()
    fakeConversation.assignedUserId = "previous"
    await receiveMessage(baseProps)
    expect(mockPickNext).not.toHaveBeenCalled()
    expect(mockAssignment).not.toHaveBeenCalled()
  })
  test("disabling keepPreviousAssignee replaces existing assignee", async () => {
    enableAssignment({ keepPreviousAssignee: false })
    fakeConversation.assignedUserId = "previous"
    await receiveMessage(baseProps)
    expect(mockAssignment).toHaveBeenCalled()
  })
  test("empty online set leaves conversation unassigned", async () => {
    enableAssignment({ onlyOnline: true })
    mockOnline.mockResolvedValue([])
    mockPickNext.mockResolvedValue(null)
    await receiveMessage(baseProps)
    expect(mockAssignment).not.toHaveBeenCalled()
  })
  test("assignment failure does not stop ingestion or realtime message", async () => {
    enableAssignment()
    mockAssignment.mockRejectedValueOnce(new Error("assignment down"))
    await expect(receiveMessage(baseProps)).resolves.toMatchObject({
      message: { id: "msg-created" },
    })
    expect(mockBroadcast).toHaveBeenCalled()
  })
  test.each([
    ["off", "0901234567", false],
    ["all", "hello", true],
    ["phone_only", "+84 912 345 678", true],
    ["phone_only", "Order ABC123", false],
  ])("comment auto-hide %s with %s => %s", async (mode, text, hidden) => {
    mockSettings.mockResolvedValue(
      resolveWorkspaceInboxSettings({
        facebookComments: { autoHideMode: mode },
      }),
    )
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, type: "comment", text },
      contact: { sourceId: "psid-123" },
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: {
        ...fakeCreatedMessage,
        type: "comment",
        text,
        attributes: { liked: true, hidden: false },
      },
      isNew: true,
    })
    await receiveMessage(baseProps)
    expect(mockAttributes).toHaveBeenCalledTimes(hidden ? 1 : 0)
    expect(mockChatAdd).toHaveBeenCalledTimes(hidden ? 1 : 0)
    if (hidden) {
      expect(mockAttributes).toHaveBeenCalledWith(
        "msg-created",
        "ws-1",
        { liked: true, hidden: true },
        fakeCreatedMessage.createdAt,
      )
    }
  })
  test.each([
    "attributes",
    "queue",
  ])("auto-hide %s failure preserves ingestion", async (failure) => {
    mockSettings.mockResolvedValue(
      resolveWorkspaceInboxSettings({
        facebookComments: { autoHideMode: "all" },
      }),
    )
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, type: "comment" },
      contact: { sourceId: "psid-123" },
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: { ...fakeCreatedMessage, type: "comment" },
      isNew: true,
    })
    if (failure === "attributes") {
      mockAttributes.mockRejectedValueOnce(new Error("db down"))
    } else {
      mockChatAdd.mockRejectedValueOnce(new Error("queue down"))
    }
    await expect(receiveMessage(baseProps)).resolves.toMatchObject({
      message: { id: "msg-created" },
    })
    expect(mockBroadcast).toHaveBeenCalled()
  })
  test("settings outage and replayed messages do not fail ingestion or repeat automation", async () => {
    enableAssignment()
    mockSettings.mockRejectedValueOnce(new Error("settings unavailable"))
    await expect(receiveMessage(baseProps)).resolves.toBeDefined()
    mockSettings.mockClear()
    mockCreateOrUpdate.mockResolvedValueOnce({
      message: fakeCreatedMessage,
      isNew: false,
    })
    await receiveMessage(baseProps)
    expect(mockSettings).not.toHaveBeenCalled()
  })

  test.each([
    { avatar: null, firstName: "Test", lastName: null },
    { avatar: "existing", firstName: null, lastName: "" },
  ])("schedules profile backfill for incomplete existing contact %j", async (contact) => {
    mockContactFindProfile.mockResolvedValueOnce(contact)
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123" },
    })
    await receiveMessage(baseProps)
    expect(mockIntegrationQueueAdd).toHaveBeenCalledWith(
      "updateContactAvatar",
      {
        type: "updateContactAvatar",
        data: {
          workspaceId: "ws-1",
          contactInboxId: "ci-1",
          sourceId: "psid-123",
        },
      },
      {
        jobId: "update-avatar-ci-1",
        removeOnComplete: true,
        removeOnFail: { count: 100 },
      },
    )
  })
  test("continues receiving when backfill scheduling fails", async () => {
    mockContactFindProfile.mockResolvedValueOnce({ avatar: null })
    mockIntegrationQueueAdd.mockRejectedValueOnce(
      new Error("queue unavailable"),
    )
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123" },
    })
    await expect(receiveMessage(baseProps)).resolves.toMatchObject({
      conversation: fakeConversation,
    })
  })
  test("does not schedule profile backfill for a populated contact", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123" },
    })
    await receiveMessage(baseProps)
    expect(mockIntegrationQueueAdd).not.toHaveBeenCalledWith(
      "updateContactAvatar",
      expect.anything(),
      expect.anything(),
    )
  })

  test("calls repository.createOrUpdate() when message has no attachments", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })

    await receiveMessage(baseProps)

    expect(mockCreateOrUpdate).toHaveBeenCalledTimes(1)
    expect(mockCreateOrUpdateWithAttachments).not.toHaveBeenCalled()
  })

  test("calls repository.createOrUpdateWithAttachments() when message has attachments", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: {
        ...baseIncomingMessage,
        attachments: [
          {
            fileType: "image/jpeg",
            fileName: "img.jpg",
            originPath: "uploads/img.jpg",
            fileSize: 10_000,
            sourceUrl: "https://example.com/img.jpg",
          },
        ],
      },
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })

    await receiveMessage(baseProps)

    expect(mockCreateOrUpdateWithAttachments).toHaveBeenCalledTimes(1)
    expect(mockCreateOrUpdate).not.toHaveBeenCalled()
  })

  test("updates contact inbox and conversation activity timestamps when incoming message is new", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: fakeCreatedMessage,
      isNew: true,
    })

    await receiveMessage(baseProps)

    expect(mockDbSet).toHaveBeenCalledWith({
      lastMessageAt: fakeCreatedMessage.createdAt,
      lastIncomingMessageAt: fakeCreatedMessage.createdAt,
    })
    expect(mockDbSet).toHaveBeenCalledWith({
      lastActivityAt: fakeCreatedMessage.createdAt,
      contactRepliedAt: fakeCreatedMessage.createdAt,
    })
  })

  test("updates conversation activity but not lastIncomingMessageAt for outgoing webhook echo", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: {
        ...baseIncomingMessage,
        messageType: "outgoing",
        attachments: [],
      },
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: { ...fakeCreatedMessage, messageType: "outgoing" },
      isNew: true,
    })

    await receiveMessage(baseProps)

    expect(mockDbSet).toHaveBeenCalledWith({
      lastMessageAt: fakeCreatedMessage.createdAt,
    })
    expect(mockDbSet).toHaveBeenCalledWith({
      lastActivityAt: fakeCreatedMessage.createdAt,
      adminRepliedAt: fakeCreatedMessage.createdAt,
      agentLastReadAt: fakeCreatedMessage.createdAt,
    })
    expect(mockDbSet).not.toHaveBeenCalledWith(
      expect.objectContaining({
        lastIncomingMessageAt: expect.any(Date),
      }),
    )
  })

  test("does NOT update lastMessageAt when isNew=false", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: fakeCreatedMessage,
      isNew: false,
    })

    await receiveMessage(baseProps)

    expect(mockDbUpdate).not.toHaveBeenCalled()
  })

  test("does NOT call createMessageRepository when message is null", async () => {
    mockRunChannelHandler.mockResolvedValue({
      message: null,
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })

    const result = await receiveMessage(baseProps)

    expect(mockCreateMessageRepository).not.toHaveBeenCalled()
    expect(result.message).toBeNull()
  })

  test("throws for unsupported integration type", async () => {
    await expect(
      receiveMessage({
        ...baseProps,
        integrationType: "unknown_channel" as never,
      }),
    ).rejects.toThrow("Unsupported integration")
  })
})

describe("receiveMessage — new contact MAC gate", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fakeConversation.assignedUserId = null
    mockSettings.mockResolvedValue(resolveWorkspaceInboxSettings({}))
    mockOnline.mockResolvedValue(["2"])
    mockPickNext.mockResolvedValue("2")
    mockAssignment.mockResolvedValue([
      { ...fakeConversation, assignedUserId: "2" },
    ])
    mockAttributes.mockResolvedValue(undefined)
    mockChatAdd.mockResolvedValue(undefined)
    // No existing contact inbox → new-contact creation path.
    mockFindContactInbox.mockResolvedValue(undefined)
    mockFindOrFail.mockResolvedValue(fakeConversation)
    mockWorkspaceFind.mockResolvedValue({ ownerId: "owner-1" })
    vi.mocked(
      integrationService.identifyInboxAndIntegrationAuthFromIdentifier,
    ).mockResolvedValue({
      inbox: fakeInbox,
      integrationRow: fakeIntegrationRow,
    } as never)
    mockBuildContext.mockResolvedValue({ workspaceId: "ws-1" })
    mockresolveTenantSettings.mockResolvedValue({})
    mockRunChannelHandler.mockResolvedValue({
      message: { ...baseIncomingMessage, attachments: [] },
      contact: { sourceId: "psid-123", firstName: "Test" },
      postbackAction: null,
      quickReplyAction: null,
      ref: null,
    })
    mockCreateMessageRepository.mockResolvedValue({
      updateMessageAttributes: mockAttributes,
      createOrUpdate: mockCreateOrUpdate,
      createOrUpdateWithAttachments: mockCreateOrUpdateWithAttachments,
    })
    mockCreateOrUpdate.mockResolvedValue({
      message: fakeCreatedMessage,
      isNew: true,
    })
  })

  test("reuses the contact found inside the lock without profile or quota work", async () => {
    mockFindContactInbox
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(fakeContactInbox)
    await expect(receiveMessage(baseProps)).resolves.toMatchObject({
      conversation: fakeConversation,
    })
    expect(mockRunChannelHandler).not.toHaveBeenCalledWith(
      "contact",
      "getProfile",
      expect.anything(),
    )
    expect(mockCreateNewContactWithMac).not.toHaveBeenCalled()
    expect(mockFindOrFail).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      contactId: "contact-1",
      sourceId: null,
    })
  })

  test.each([
    false,
    true,
  ])("recovers a duplicate contact race (wrapped=%s)", async (wrapped) => {
    const duplicate = {
      code: "23505",
      constraint: "ContactInbox_inboxId_sourceId_key",
    }
    mockFindContactInbox
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(fakeContactInbox)
    mockCreateNewContactWithMac.mockRejectedValueOnce(
      wrapped ? { cause: duplicate } : duplicate,
    )
    await expect(receiveMessage(baseProps)).resolves.toMatchObject({
      conversation: fakeConversation,
    })
    expect(mockCreateOrUpdate).toHaveBeenCalledTimes(1)
    expect(mockQuotaIncrement).not.toHaveBeenCalled()
  })

  test.each([
    "23505",
    "08006",
  ])("rethrows %s when no matching contact exists", async (code) => {
    const error = Object.assign(new Error("database failure"), { code })
    mockCreateNewContactWithMac.mockRejectedValueOnce(error)
    await expect(receiveMessage(baseProps)).rejects.toBe(error)
    expect(mockCreateOrUpdate).not.toHaveBeenCalled()
  })

  test("rejects with a non-retryable error and creates no message when the MAC limit is reached", async () => {
    mockCreateNewContactWithMac.mockResolvedValue({ ok: false, level: "user" })

    // Must be UnrecoverableError so BullMQ fails the job once without retrying —
    // a deterministic billing cap must never dead-letter (drop) the inbound message.
    await expect(receiveMessage(baseProps)).rejects.toBeInstanceOf(
      UnrecoverableError,
    )
    expect(mockCreateMessageRepository).not.toHaveBeenCalled()
    expect(mockQuotaIncrement).not.toHaveBeenCalled()
  })

  test("creates the contact via the atomic helper (which records contacts itself)", async () => {
    const newContact = {
      id: "contact-new",
      workspaceId: "ws-1",
      firstName: "Test",
      phoneNumber: null,
      email: null,
      createdAt: new Date("2026-06-21T00:00:00Z"),
    }
    const contactInbox = {
      ...fakeContactInbox,
      id: "ci-new",
      contactId: "contact-new",
    }
    mockCreateNewContactWithMac.mockResolvedValue({
      ok: true,
      value: { newContact, contactInbox, conversation: fakeConversation },
    })

    await receiveMessage(baseProps)

    expect(mockCreateNewContactWithMac).toHaveBeenCalledWith(
      expect.objectContaining({ ownerId: "owner-1", workspaceId: "ws-1" }),
    )
    // `contacts` is recorded inside createNewContactWithMac now, so the handler
    // must not increment it separately (avoids double-counting).
    expect(mockQuotaIncrement).not.toHaveBeenCalled()
  })

  test("saves the incoming message despite a failed profile lookup", async () => {
    mockRunChannelHandler.mockImplementation((_channel, handler) => {
      if (handler === "getProfile") {
        throw new Error("Meta 400 code 100 subcode 33")
      }
      return Promise.resolve({
        message: { ...baseIncomingMessage, attachments: [] },
        contact: { sourceId: "psid-123", firstName: "Test" },
        postbackAction: null,
        quickReplyAction: null,
        ref: null,
      })
    })
    mockCreateNewContactWithMac.mockResolvedValue({
      ok: true,
      value: {
        newContact: {
          id: "contact-new",
          workspaceId: "ws-1",
          firstName: "Test",
        },
        contactInbox: fakeContactInbox,
        conversation: fakeConversation,
      },
    })
    await receiveMessage(baseProps)
    expect(mockRunChannelHandler).toHaveBeenCalledWith(
      "contact",
      "getProfile",
      expect.anything(),
    )
    expect(mockCreateNewContactWithMac).toHaveBeenCalled()
    expect(mockCreateOrUpdate).toHaveBeenCalled()
  })
})

describe("source attribution merging", () => {
  test("preserves unrelated keys and first attribution while enriching latest", () => {
    const first = { source: "ADS", adId: "1" }
    expect(
      mergeConversationAttribution(
        { custom: true, firstAttribution: first, sourceAttribution: first },
        { adId: "2", adTitle: "New ad" },
      ),
    ).toMatchObject({
      custom: true,
      firstAttribution: first,
      sourceAttribution: { adId: "2", adTitle: "New ad" },
      latestAttribution: { adId: "2", adTitle: "New ad" },
    })
  })
  test("ignores empty input and retains richer data on a weaker referral", () => {
    const rich = { adId: "1", adTitle: "Sale", source: "ADS", postId: "123" }
    expect(
      mergeConversationAttribution(
        { sourceAttribution: rich },
        { channel: "messenger", capturedAt: "now" },
      ),
    ).toBeUndefined()
    expect(
      mergeConversationAttribution(
        { sourceAttribution: rich },
        { source: "OTHER" },
      ),
    ).toMatchObject({ sourceAttribution: rich, latestAttribution: rich })
  })
})

test("normalizes malformed/blank attribution and keeps a richer legacy latest source", () => {
  expect(mergeConversationAttribution(null, { adId: 123 })).toBeUndefined()
  expect(mergeConversationAttribution(null, { source: "   " })).toBeUndefined()
  const rich = { adId: "1", adTitle: "Sale", source: "ADS" }
  expect(
    mergeConversationAttribution(
      { sourceAttribution: {}, latestAttribution: rich },
      { source: "  OTHER  ", photoUrl: "javascript:alert(1)" },
    ),
  ).toMatchObject({ sourceAttribution: rich, latestAttribution: rich })
})
