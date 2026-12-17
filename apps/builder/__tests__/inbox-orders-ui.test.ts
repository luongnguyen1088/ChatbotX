import { describe, expect, it } from "vitest"
import { extractChatOrderHints } from "../src/features/inbox-orders/utils/chat-hints"

const message = (text: string | null, overrides = {}) => ({
  text,
  senderType: "contact",
  messageType: "incoming",
  createdAt: "2026-12-17T10:00:00Z",
  ...overrides,
})
describe("extractChatOrderHints", () => {
  it("normalizes and deduplicates domestic and international phones", () => {
    expect(
      extractChatOrderHints([
        message("0912 345 678; +84.912.345.678; 84-912-345-678"),
      ]).phones,
    ).toEqual(["0912345678"])
  })
  it("orders hints by timestamp without mutating messages", () => {
    const messages = [
      message("0901234567"),
      message("0987654321", { createdAt: "2026-12-17T11:00:00Z" }),
    ]
    expect(extractChatOrderHints(messages).phones).toEqual([
      "0987654321",
      "0901234567",
    ])
    expect(messages[0].text).toBe("0901234567")
  })
  it("ignores staff, bot, activity, outgoing and deleted text", () => {
    for (const overrides of [
      { senderType: "user" },
      { senderType: "bot" },
      { senderType: "system" },
      { messageType: "activity" },
      { messageType: "outgoing" },
      { deletedAt: new Date() },
    ]) {
      expect(
        extractChatOrderHints([
          message(
            "0912345678 \u0111\u1ecba ch\u1ec9: 12 ph\u1ed1 Hu\u1ebf",
            overrides,
          ),
        ]),
      ).toEqual({ phones: [], addresses: [] })
    }
  })
  it("handles empty and missing text", () => {
    expect(extractChatOrderHints([])).toEqual({ phones: [], addresses: [] })
    expect(extractChatOrderHints([message(null)])).toEqual({
      phones: [],
      addresses: [],
    })
  })
  it("rejects embedded identifiers and oversized phone numbers", () => {
    expect(
      extractChatOrderHints([
        message("abc0912345678 0091234567890123 09123456789012"),
      ]).phones,
    ).toEqual([])
  })
  it("extracts and deduplicates address lines, removing labels", () => {
    expect(
      extractChatOrderHints([
        message(
          "\u0111\u1ecba ch\u1ec9: 12 ph\u1ed1 Hu\u1ebf\n\u0111/c: 12 ph\u1ed1 Hu\u1ebf\nhello",
        ),
      ]).addresses,
    ).toEqual(["12 ph\u1ed1 Hu\u1ebf"])
  })
  it("recognizes Vietnamese markers and multi-comma addresses", () => {
    for (const address of [
      "h\u1ebbm 12",
      "ng\u00e1ch 2",
      "chung c\u01b0 A",
      "t\u00f2a B",
      "x\u00e3 A",
      "tp. HCM",
      "12 A, B, C",
    ]) {
      expect(extractChatOrderHints([message(address)]).addresses).toEqual([
        address,
      ])
    }
  })
  it("trims, collapses whitespace and bounds address length", () => {
    const result = extractChatOrderHints([
      message(`  \u0111\u01b0\u1eddng   ${"a".repeat(200)}  `),
    ])
    expect(result.addresses[0]).toHaveLength(180)
    expect(result.addresses[0]?.startsWith("\u0111\u01b0\u1eddng a")).toBe(true)
  })
})
