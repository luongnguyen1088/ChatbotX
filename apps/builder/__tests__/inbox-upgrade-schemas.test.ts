// @vitest-environment node
import { describe, expect, test } from "vitest"
import { bulkUpdateConversationsSchema } from "../src/features/conversations/schema/bulk-update"
import { createMessageRequest } from "../src/features/messages/schema/mutation"
import { createSavedReplyRequest } from "../src/features/saved-replies/schema/mutation"

describe("saved reply attachment validation", () => {
  test("accepts nullable category and six HTTP attachments", () => {
    expect(
      createSavedReplyRequest.parse({
        shortcut: "hello",
        text: "Hi {{ten_khach}}",
        category: null,
        attachments: Array.from({ length: 6 }, () => ({
          url: "https://example.com/image.png",
          mimeType: "image/png",
          name: "Product",
        })),
      }).attachments,
    ).toHaveLength(6)
  })
  test("retains category and attachment metadata", () => {
    const input = {
      shortcut: "hi",
      text: "Hi",
      category: "Sales",
      attachments: [
        {
          path: "public/1",
          url: "https://example.com/a.png",
          mimeType: "image/png",
          name: "A",
        },
      ],
    }
    expect(createSavedReplyRequest.parse(input)).toEqual(input)
  })
  test.each([
    "javascript:alert(1)",
    "file:///etc/passwd",
    "data:image/png;base64,AAA",
  ])("rejects unsafe scheme %s", (url) => {
    expect(
      createSavedReplyRequest.safeParse({
        shortcut: "hi",
        text: "Hi",
        attachments: [{ url }],
      }).success,
    ).toBe(false)
  })
  test("rejects more than six attachments", () => {
    expect(
      createSavedReplyRequest.safeParse({
        shortcut: "hi",
        text: "Hi",
        attachments: Array.from({ length: 7 }, () => ({
          url: "https://example.com/a.png",
        })),
      }).success,
    ).toBe(false)
  })
})

describe("bulk input", () => {
  test("validates action-specific required fields", () => {
    expect(
      bulkUpdateConversationsSchema.safeParse({
        conversationIds: ["1"],
        action: "assign",
      }).success,
    ).toBe(false)
    expect(
      bulkUpdateConversationsSchema.safeParse({
        conversationIds: ["1"],
        action: "add_tag",
      }).success,
    ).toBe(false)
    expect(
      bulkUpdateConversationsSchema.parse({
        conversationIds: ["1"],
        action: "assign",
        assignedUserId: null,
      }).assignedUserId,
    ).toBeNull()
  })
  test("bounds batches to 1–100 IDs", () => {
    expect(
      bulkUpdateConversationsSchema.safeParse({
        conversationIds: [],
        action: "archive",
      }).success,
    ).toBe(false)
    expect(
      bulkUpdateConversationsSchema.safeParse({
        conversationIds: new Array(101).fill("1"),
        action: "archive",
      }).success,
    ).toBe(false)
  })
})

describe("message schema", () => {
  test("accepts text notes and external-image-only messages", () => {
    expect(
      createMessageRequest.safeParse({ text: "Private", isInternalNote: true })
        .success,
    ).toBe(true)
    expect(
      createMessageRequest.safeParse({
        externalAttachments: [{ url: "https://img.vietqr.io/image/a.png" }],
      }).success,
    ).toBe(true)
  })
  test("rejects blank notes, note flows and note attachments", () => {
    expect(
      createMessageRequest.safeParse({ text: " ", isInternalNote: true })
        .success,
    ).toBe(false)
    expect(
      createMessageRequest.safeParse({ flowId: "1", isInternalNote: true })
        .success,
    ).toBe(false)
    expect(
      createMessageRequest.safeParse({
        text: "Hi",
        isInternalNote: true,
        externalAttachments: [{ url: "https://example.com/a.png" }],
      }).success,
    ).toBe(false)
  })
  test.each([
    "http://127.0.0.1/a",
    "http://10.0.0.1/a",
    "http://169.254.169.254/a",
    "http://192.168.1.1/a",
    "http://[::1]/a",
    "file:///a",
    "javascript:alert(1)",
  ])("rejects external SSRF URL %s", (url) => {
    expect(
      createMessageRequest.safeParse({ externalAttachments: [{ url }] })
        .success,
    ).toBe(false)
  })
})
