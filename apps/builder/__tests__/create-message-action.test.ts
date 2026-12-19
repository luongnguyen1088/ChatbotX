// @vitest-environment node

import {
  broadcastToWorkspaceParty,
  conversationService,
  uploadExternalInboxImages,
} from "@chatbotx.io/business"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { createMessage } from "../src/features/messages/actions/create-message.action"

const {
  mockChatQueueAdd,
  mockCreateMessageRepository,
  mockDbUpdate,
  mockIntegrationQueueAdd,
  mockRepositoryCreate,
  updateBuilder,
} = vi.hoisted(() => {
  const updateBuilder = {
    set: vi.fn(),
    where: vi.fn(),
  }
  updateBuilder.set.mockReturnValue(updateBuilder)
  updateBuilder.where.mockResolvedValue(undefined)

  const mockRepositoryCreate = vi.fn()

  return {
    mockChatQueueAdd: vi.fn().mockResolvedValue(undefined),
    mockCreateMessageRepository: vi.fn().mockResolvedValue({
      create: mockRepositoryCreate,
      createWithAttachments: vi.fn(),
    }),
    mockDbUpdate: vi.fn().mockReturnValue(updateBuilder),
    mockIntegrationQueueAdd: vi.fn().mockResolvedValue(undefined),
    mockRepositoryCreate,
    updateBuilder,
  }
})

vi.mock("@/lib/safe-action", () => ({
  workspaceActionClient: {
    bindArgsSchemas: vi.fn(() => ({
      inputSchema: vi.fn(() => ({
        action: vi.fn(),
      })),
    })),
  },
}))

vi.mock("@chatbotx.io/business", () => ({
  broadcastToWorkspaceParty: vi.fn().mockResolvedValue(undefined),
  uploadExternalInboxImages: vi.fn().mockResolvedValue([]),
  conversationService: {
    claimIfUnassigned: vi.fn(),
    findWithFullRelations: vi.fn(),
  },
  resolveTenantSettings: vi
    .fn()
    .mockResolvedValue({ storageUrl: "https://storage.example.com" }),
}))

vi.mock("@chatbotx.io/business/errors", () => ({
  ChatbotXException: class ChatbotXException extends Error {},
}))

vi.mock("@chatbotx.io/business/utils", () => ({
  getPublicFileUrl: vi.fn((path: string, base: string) => `${base}/${path}`),
}))

vi.mock("@chatbotx.io/database/client", () => ({
  db: {
    query: {
      contactInboxModel: { findFirst: vi.fn() },
    },
    update: mockDbUpdate,
  },
  eq: vi.fn((col: unknown, val: unknown) => ({ __eq: [col, val] })),
  findOrFail: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  createMessageRepository: mockCreateMessageRepository,
}))

vi.mock("@chatbotx.io/database/schema", () => ({
  contactInboxModel: { id: "contactInboxId" },
  conversationModel: { id: "conversationId" },
}))

vi.mock("@chatbotx.io/filesystem", () => ({
  uploadMultipleFiles: vi.fn(),
}))

vi.mock("@chatbotx.io/partysocket-config", () => ({
  RealtimeEventType: { messageCreated: "messageCreated" },
}))

vi.mock("@chatbotx.io/worker-config", () => ({
  ChatJobAction: {
    broadcastEvent: "broadcastEvent",
    sendChannelMessage: "sendChannelMessage",
  },
  chatQueue: { add: mockChatQueueAdd },
  IntegrationJobAction: { sendFlow: "sendFlow" },
  integrationQueue: { add: mockIntegrationQueueAdd },
}))

const conversation = {
  id: "conv-1",
  workspaceId: "ws-1",
  contactId: "contact-1",
}

const contactInbox = {
  id: "ci-1",
  inboxId: "inbox-1",
  contactId: "contact-1",
}

describe("createMessage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateBuilder.set.mockReturnValue(updateBuilder)
    updateBuilder.where.mockResolvedValue(undefined)
    mockDbUpdate.mockReturnValue(updateBuilder)
    mockRepositoryCreate.mockImplementation((input) =>
      Promise.resolve({
        id: "msg-1",
        ...input,
        sourceId: null,
        updatedAt: input.createdAt,
      }),
    )
    mockCreateMessageRepository.mockResolvedValue({
      create: mockRepositoryCreate,
      createWithAttachments: vi.fn(),
    })
    mockChatQueueAdd.mockResolvedValue(undefined)
  })

  test("uses one shared timestamp for the message and conversation read/activity fields", async () => {
    await createMessage({
      conversation: conversation as never,
      contactInbox: contactInbox as never,
      parsedInput: { text: "hello", clientId: "client-1" },
      user: { id: "user-1" } as never,
    })

    const messageInput = mockRepositoryCreate.mock.calls[0]?.[0] as {
      createdAt: Date
    }
    const conversationSet = updateBuilder.set.mock.calls[0]?.[0] as {
      agentLastReadAt: Date
      lastActivityAt: Date
      adminRepliedAt: Date
    }

    expect(conversationSet.agentLastReadAt).toBe(messageInput.createdAt)
    expect(conversationSet.lastActivityAt).toBe(messageInput.createdAt)
    expect(conversationSet.adminRepliedAt).toBe(messageInput.createdAt)
  })

  test("updates contact inbox lastMessageAt from the created message timestamp", async () => {
    await createMessage({
      conversation: conversation as never,
      contactInbox: contactInbox as never,
      parsedInput: { text: "hello" },
    })

    const messageInput = mockRepositoryCreate.mock.calls[0]?.[0] as {
      createdAt: Date
    }
    expect(updateBuilder.set).toHaveBeenNthCalledWith(2, {
      lastMessageAt: messageInput.createdAt,
    })
  })
})

test("only human non-flow replies attempt atomic assignment and expose authoritative assignment", async () => {
  mockRepositoryCreate.mockResolvedValue({ id: "msg", createdAt: new Date() })
  vi.mocked(conversationService.findWithFullRelations).mockResolvedValue({
    assignedUserId: "winner",
    assignedInboxTeamId: null,
    assignedUser: { id: "winner", name: "Winner" },
    assignedInboxTeam: null,
  } as never)
  const props = { conversation, contactInbox, parsedInput: { text: "Hello" } }
  await createMessage(props as never)
  expect(conversationService.claimIfUnassigned).not.toHaveBeenCalled()
  const result = await createMessage({
    ...props,
    user: { id: "agent" },
  } as never)
  expect(conversationService.claimIfUnassigned).toHaveBeenCalledWith({
    workspaceId: "ws-1",
    conversationId: "conv-1",
    userId: "agent",
  })
  expect(result?.assignment?.assignedUserId).toBe("winner")
  vi.mocked(conversationService.claimIfUnassigned).mockClear()
  await createMessage({
    ...props,
    user: { id: "agent" },
    parsedInput: { flowId: "flow", nodeId: "node" },
  } as never)
  expect(conversationService.claimIfUnassigned).not.toHaveBeenCalled()
})

test("internal notes persist activity and broadcast without queues, assignment or read/reply timestamp writes", async () => {
  mockRepositoryCreate.mockResolvedValue({
    id: "note",
    createdAt: new Date(),
    workspaceId: "ws-1",
  })
  const result = await createMessage({
    conversation: conversation as never,
    contactInbox: contactInbox as never,
    parsedInput: { text: "  Private context  ", isInternalNote: true },
    user: { id: "agent", name: "Alice" } as never,
  })
  expect(mockRepositoryCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      messageType: "activity",
      senderType: "user",
      senderId: "agent",
      contentType: "text",
      text: "Private context",
      contentAttributes: { internalNote: true, authorName: "Alice" },
    }),
  )
  expect(broadcastToWorkspaceParty).toHaveBeenCalledWith(
    "ws-1",
    expect.objectContaining({ eventType: "messageCreated" }),
  )
  expect(mockChatQueueAdd).not.toHaveBeenCalled()
  expect(mockIntegrationQueueAdd).not.toHaveBeenCalled()
  expect(mockDbUpdate).not.toHaveBeenCalled()
  expect(conversationService.claimIfUnassigned).not.toHaveBeenCalled()
  expect(result?.id).toBe("note")
})

test("blank internal notes fail before writes or external dispatch", async () => {
  await expect(
    createMessage({
      conversation: conversation as never,
      contactInbox: contactInbox as never,
      parsedInput: { text: "   ", isInternalNote: true },
    }),
  ).rejects.toThrow("Internal note requires text")
  expect(mockChatQueueAdd).not.toHaveBeenCalled()
  expect(mockIntegrationQueueAdd).not.toHaveBeenCalled()
})

test("external images use the safe upload service and normal channel queue", async () => {
  const attachments = [
    { url: "https://img.vietqr.io/image/970436-123-compact2.png" },
  ]
  const file = {
    originPath: "public/qr",
    mimeType: "image/png",
    fileType: "image" as const,
    name: "QR",
    size: 100,
  }
  vi.mocked(uploadExternalInboxImages).mockResolvedValue([file])
  const createWithAttachments = vi.fn().mockResolvedValue({
    id: "qr-message",
    workspaceId: "ws-1",
    createdAt: new Date(),
    attachments: [{ ...file, id: "attachment" }],
  })
  mockCreateMessageRepository.mockResolvedValueOnce({
    create: mockRepositoryCreate,
    createWithAttachments,
  })
  await createMessage({
    conversation: conversation as never,
    contactInbox: contactInbox as never,
    parsedInput: { text: "Pay here", externalAttachments: attachments },
  })
  expect(uploadExternalInboxImages).toHaveBeenCalledWith(
    attachments,
    "public/space/ws-1/conversations/conv-1",
  )
  expect(mockChatQueueAdd).toHaveBeenCalledWith(
    "sendChannelMessage",
    expect.objectContaining({
      data: expect.objectContaining({
        message: expect.objectContaining({
          attachments: [
            expect.objectContaining({
              originPath: "public/qr",
              url: "https://storage.example.com/public/qr",
              fileType: "image",
              mimeType: "image/png",
            }),
          ],
        }),
      }),
    }),
  )
  expect(createWithAttachments).toHaveBeenCalledWith(
    expect.objectContaining({ messageType: "outgoing" }),
    [
      expect.objectContaining({
        workspaceId: "ws-1",
        conversationId: "conv-1",
        originPath: "public/qr",
      }),
    ],
  )
})
