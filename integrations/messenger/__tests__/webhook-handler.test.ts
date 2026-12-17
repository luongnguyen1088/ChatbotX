import { createHmac } from "node:crypto"
import type { HandleRequestProps } from "@chatbotx.io/sdk"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { webhookHandler } from "../src/handlers/webhook"
import { logger } from "../src/lib/logger"
import type { MessengerConfig } from "../src/schema"

vi.mock("../src/lib/logger", () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn() },
}))

const event = (id: string, extra: object = {}) => ({
  sender: { id: "user" },
  recipient: { id: "page" },
  timestamp: 1,
  message: { mid: id, text: "private text" },
  ...extra,
})
const entry = (extra: object = {}) => ({ id: "page", time: 1, ...extra })
const queue = { add: vi.fn().mockResolvedValue(undefined) }
async function invoke(
  entries: object[],
  signature?: string,
  object: unknown = "page",
) {
  const body = JSON.stringify({ object, entry: entries })
  return await webhookHandler({
    config: { clientSecret: "secret" } as MessengerConfig,
    req: new Request("https://example.com/webhook", {
      method: "POST",
      body,
      headers: {
        "x-hub-signature-256":
          signature ??
          `sha256=${createHmac("sha256", "secret").update(body).digest("hex")}`,
      },
    }),
    queue,
  } as unknown as HandleRequestProps<MessengerConfig>)
}

describe("Messenger webhook batches", () => {
  beforeEach(() => vi.clearAllMocks())

  it("enqueues every messaging and standby event in entry order", async () => {
    const events = [event("1"), event("2"), event("3"), event("4")]
    expect(
      await invoke([
        entry({ messaging: events.slice(0, 2), standby: [events[2]] }),
        entry({ id: "other-page", messaging: [events[3]] }),
      ]),
    ).toBe("ok")
    expect(queue.add).toHaveBeenCalledTimes(4)
    for (const [i, e] of events.entries()) {
      expect(queue.add).toHaveBeenNthCalledWith(i + 1, "incomingMessage", {
        type: "incomingMessage",
        data: {
          integrationType: "messenger",
          integrationIdentifier: "page",
          payload: {
            object: "page",
            entry: [
              { id: i === 3 ? "other-page" : "page", time: 1, messaging: [e] },
            ],
          },
        },
      })
    }
  })

  it("preserves single-message payloads", async () => {
    const entries = [entry({ messaging: [event("1")] })]
    await invoke(entries)
    expect(queue.add.mock.calls[0][1].data.payload).toEqual({
      object: "page",
      entry: entries,
    })
  })

  it("skips delivery and own echoes while processing external echoes", async () => {
    await invoke([
      entry({
        messaging: [
          event("delivery", {
            message: undefined,
            delivery: { mids: ["1"], watermark: 1 },
          }),
          event("own", {
            message: {
              mid: "own",
              is_echo: true,
              metadata: "SENT_FROM_CHATBOTX",
            },
          }),
          event("external", { message: { mid: "external", is_echo: true } }),
        ],
      }),
    ])
    expect(queue.add).toHaveBeenCalledTimes(1)
    expect(queue.add.mock.calls[0][1].data.integrationIdentifier).toBe("user")
  })

  it("handles reads, postbacks and referrals without stopping the batch", async () => {
    await invoke([
      entry({
        standby: [
          event("read", { message: undefined, read: { watermark: 1 } }),
          event("postback", {
            message: undefined,
            postback: { mid: "p", title: "title", payload: "action" },
          }),
          event("referral", {
            message: undefined,
            referral: { ref: "ref", source: "SHORTLINK", type: "OPEN_THREAD" },
          }),
        ],
      }),
    ])
    expect(queue.add.mock.calls.map(([name]) => name)).toEqual([
      "contactMarkAsRead",
      "incomingMessage",
      "incomingMessage",
    ])
    expect(queue.add.mock.calls[0][1].data.sourceConversationId).toBe("user")
    expect(queue.add.mock.calls[1][1].data.action).toBe("action")
  })

  it("scopes labels and processes feed and messages in the same entry and later entries", async () => {
    const first = entry({
      changes: [
        {
          field: "inbox_labels",
          value: { action: "add_label", label: { id: "label" } },
        },
        {
          field: "feed",
          value: {
            item: "comment",
            verb: "add",
            comment_id: "c",
            post_id: "p",
            from: { id: "user", name: "private name" },
            message: "private comment",
            created_time: 1,
          },
        },
      ],
      messaging: [event("1")],
    })
    await invoke([first, entry({ standby: [event("2")] })])
    expect(queue.add.mock.calls.map(([name]) => name)).toEqual([
      "channelLabelChange",
      "incomingComment",
      "incomingMessage",
      "incomingMessage",
    ])
    expect(queue.add.mock.calls[0][1].data.payload.entry).toEqual([first])
    expect(logger.info).toHaveBeenCalledWith(
      {
        object: "page",
        entryCount: 2,
        entries: [
          {
            id: "page",
            messagingCount: 1,
            standbyCount: 0,
            changes: ["inbox_labels", "feed"],
          },
          { id: "page", messagingCount: 0, standbyCount: 1, changes: [] },
        ],
      },
      "Received Messenger webhook",
    )
  })

  it("accepts empty batches", async () => {
    expect(await invoke([])).toBe("ok")
    expect(queue.add).not.toHaveBeenCalled()
  })

  it("accepts Meta attachment, referral, postback and system variants", async () => {
    await expect(
      invoke([
        entry({
          messaging: [
            event("media", {
              message: {
                mid: "media",
                attachments: [
                  {
                    type: "fallback",
                    payload: { url: "https://example.com/share" },
                  },
                  { type: "reel" },
                  { type: "location" },
                  { type: "share" },
                ],
              },
            }),
            event("ref", { message: undefined, referral: { source: "ADS" } }),
            event("post", { message: undefined, postback: { title: "Start" } }),
            { message_edit: { mid: "edited" } },
            event("delivery", { message: undefined, delivery: {} }),
            event("read", { message: undefined, read: {} }),
          ],
        }),
      ]),
    ).resolves.toBe("ok")
    expect(queue.add).toHaveBeenCalledTimes(4)
    expect(queue.add.mock.calls[2][1].data).not.toHaveProperty("action")
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it("rejects bad signatures with safe diagnostic context", async () => {
    await expect(
      invoke([entry({ messaging: [event("1")] })], "sha256=bad"),
    ).rejects.toThrow()
    expect(logger.warn).toHaveBeenCalledWith(
      { stage: "signature" },
      "Messenger webhook processing failed",
    )
    expect(queue.add).not.toHaveBeenCalled()
  })

  it("rejects malformed schemas without logging input values", async () => {
    await expect(invoke([{ id: "private input" }])).rejects.toThrow(
      "Webhook parse failed",
    )
    expect(logger.warn).toHaveBeenCalledWith(
      {
        stage: "parse",
        issuePaths: [{ path: "entry.0.time", code: "invalid_type" }],
      },
      "Messenger webhook processing failed",
    )
    expect(queue.add).not.toHaveBeenCalled()
  })

  it.each([
    "private unsupported object",
    null,
    { toJSON: () => undefined },
  ])("reports invalid or missing object safely (%j)", async (object) => {
    await expect(invoke([], undefined, object)).rejects.toThrow(
      "Webhook parse failed",
    )
    expect(logger.warn).toHaveBeenCalledWith(
      {
        stage: "parse",
        issuePaths: [{ path: "object", code: "invalid_value" }],
      },
      "Messenger webhook processing failed",
    )
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain(
      "private unsupported object",
    )
  })
})
