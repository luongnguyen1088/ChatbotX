import { expect, test, vi } from "vitest"
import { sendPrivateReply } from "../src/apis/comment"
import type { MessengerAuthValue } from "../src/schema"

const post = vi.hoisted(() => vi.fn())
vi.mock("../src/lib/http-client", () => ({ facebookGraphClient: { post } }))
test("private reply addresses the comment through the page messages endpoint", async () => {
  post.mockResolvedValue({ recipient_id: "recipient", message_id: "reply" })
  const auth = {
    version: "v23.0",
    metadata: { pageId: "page" },
    tokens: { accessToken: "page-token" },
  } as MessengerAuthValue
  expect(await sendPrivateReply(auth, "comment", "Private hello")).toEqual({
    recipient_id: "recipient",
    message_id: "reply",
  })
  expect(post).toHaveBeenCalledWith("v23.0/page/messages", {
    headers: { Authorization: "Bearer page-token" },
    json: {
      recipient: { comment_id: "comment" },
      message: { text: "Private hello" },
    },
  })
})
test("provider errors propagate through existing Messenger exception mapping", async () => {
  post.mockRejectedValue(new Error("permission denied"))
  await expect(
    sendPrivateReply(
      {
        metadata: { pageId: "page" },
        tokens: { accessToken: "token" },
      } as MessengerAuthValue,
      "comment",
      "hello",
    ),
  ).rejects.toThrow()
})
