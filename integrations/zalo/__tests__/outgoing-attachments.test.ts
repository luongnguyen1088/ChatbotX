import { beforeEach, expect, test, vi } from "vitest"
import { convertMessageToZaloMessage } from "../src/handlers/message/outgoing-message"
import type { ZaloAuthValue } from "../src/schema/definition"

const upload = vi.hoisted(() => vi.fn())
vi.mock("../src/api/message", () => ({
  uploadAttachment: upload,
  sendMessageToZaloOA: vi.fn(),
}))
const auth = { tokens: { accessToken: "token" } } as ZaloAuthValue
beforeEach(() =>
  upload.mockResolvedValue({
    data: { attachment_id: "image-id", token: "file-token" },
  }),
)

test("text with an image sends both caption and uploaded image", async () => {
  const output: unknown[] = []
  for await (const message of convertMessageToZaloMessage(auth, {
    text: "Payment",
    attachments: [
      { fileType: "image", url: "https://storage.example.com/qr.png" },
    ],
  } as never)) {
    output.push(message)
  }
  expect(output).toHaveLength(2)
  expect(output[0]).toEqual({ text: "Payment" })
  expect(output[1]).toMatchObject({
    attachment: { payload: { elements: [{ attachment_id: "image-id" }] } },
  })
  expect(upload).toHaveBeenCalledWith(
    auth,
    "image",
    "https://storage.example.com/qr.png",
  )
})
test("image-only messages still deliver", async () => {
  const output: unknown[] = []
  for await (const message of convertMessageToZaloMessage(auth, {
    attachments: [
      { fileType: "image", url: "https://storage.example.com/product.png" },
    ],
  } as never)) {
    output.push(message)
  }
  expect(output).toHaveLength(1)
})
test("empty messages fail rather than silently succeeding", async () => {
  const generator = convertMessageToZaloMessage(auth, {} as never)
  await expect(generator.next()).rejects.toThrow("Unsupported message type")
})
