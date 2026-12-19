import { EventEmitter } from "node:events"
import https from "node:https"
import { Readable } from "node:stream"
import { beforeEach, expect, test, vi } from "vitest"
import {
  isPublicImageUrl,
  uploadExternalInboxImages,
} from "../src/inbox-settings/external-images"

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  dimensions: vi.fn(),
  upload: vi.fn(),
}))
vi.mock("node:dns/promises", () => ({ lookup: mocks.lookup }))
vi.mock("@chatbotx.io/filesystem", () => ({
  getImageDimensions: mocks.dimensions,
  uploadMultipleFiles: mocks.upload,
}))

beforeEach(() => {
  mocks.lookup.mockResolvedValue([{ address: "8.8.8.8", family: 4 }])
  mocks.dimensions.mockResolvedValue({ fileType: "image", width: 1, height: 1 })
  mocks.upload.mockResolvedValue([
    { originPath: "public/qr", fileType: "image", mimeType: "image/png" },
  ])
})

function respond(
  statusCode = 200,
  mimeType = "image/png",
  bytes = Buffer.from("image"),
  length?: string,
) {
  const request = new EventEmitter()
  Object.assign(request, {
    destroy: (error: Error) => {
      request.emit("error", error)
      request.emit("close")
    },
  })
  const get = vi.spyOn(https, "get").mockImplementation(((
    _url: unknown,
    _options: unknown,
    callback: (response: Readable) => void,
  ) => {
    const response = Object.assign(
      new Readable({
        read() {
          this.push(bytes)
          this.push(null)
        },
      }),
      {
        statusCode,
        headers: {
          "content-type": mimeType,
          ...(length ? { "content-length": length } : {}),
        },
      },
    )
    response.on("close", () => request.emit("close"))
    queueMicrotask(() => callback(response))
    return request
  }) as never)
  return get
}

test.each([
  "http://127.1/a",
  "http://0x7f000001/a",
  "http://10.0.0.1/a",
  "http://100.64.0.1/a",
  "http://169.254.169.254/a",
  "http://[::ffff:127.0.0.1]/a",
  "http://[fc00::1]/a",
  "https://metadata.internal/a",
  "http://localhost/a",
  "http://user:secret@example.com/a",
  "data:image/png;base64,AA",
  "file:///a",
])("rejects private or unsafe image URL %s", async (url) => {
  expect(isPublicImageUrl(url)).toBe(false)
  await expect(uploadExternalInboxImages([{ url }], "prefix")).rejects.toThrow(
    "Invalid external image URL",
  )
  expect(mocks.lookup).not.toHaveBeenCalled()
})
test("rejects hosts with any private DNS answer", async () => {
  mocks.lookup.mockResolvedValue([
    { address: "8.8.8.8", family: 4 },
    { address: "192.168.1.1", family: 4 },
  ])
  await expect(
    uploadExternalInboxImages([{ url: "https://example.com/image" }], "prefix"),
  ).rejects.toThrow("public addresses")
  expect(mocks.upload).not.toHaveBeenCalled()
})
test("pins DNS and re-uploads a bounded image as the existing attachment shape", async () => {
  const get = respond()
  const result = await uploadExternalInboxImages(
    [{ url: "https://img.vietqr.io/image/qr.png", name: "QR" }],
    "prefix",
  )
  expect(result).toEqual([
    { originPath: "public/qr", fileType: "image", mimeType: "image/png" },
  ])
  expect(mocks.upload).toHaveBeenCalledWith([expect.any(File)], "prefix")
  const options = get.mock.calls[0][1] as {
    lookup: (
      host: string,
      options: { all?: boolean },
      callback: (...args: unknown[]) => void,
    ) => void
  }
  const callback = vi.fn()
  options.lookup("img.vietqr.io", { all: true }, callback)
  expect(callback).toHaveBeenLastCalledWith(null, [
    { address: "8.8.8.8", family: 4 },
  ])
  options.lookup("img.vietqr.io", {}, callback)
  expect(callback).toHaveBeenLastCalledWith(null, "8.8.8.8", 4)
})
test.each([
  [302, "image/png", undefined],
  [200, "text/html", undefined],
  [200, "image/png", "5000001"],
] as const)("rejects status/MIME/size %s %s %s", async (status, mime, length) => {
  respond(status, mime, Buffer.from("image"), length)
  await expect(
    uploadExternalInboxImages([{ url: "https://example.com/image" }], "prefix"),
  ).rejects.toThrow("Expected a public image")
  expect(mocks.upload).not.toHaveBeenCalled()
})
test("enforces byte limit even without Content-Length", async () => {
  respond(200, "image/png", Buffer.alloc(5_000_001))
  await expect(
    uploadExternalInboxImages([{ url: "https://example.com/image" }], "prefix"),
  ).rejects.toThrow("Image exceeds 5MB")
  expect(mocks.upload).not.toHaveBeenCalled()
})
test("rejects bytes which do not decode as an image", async () => {
  respond()
  mocks.dimensions.mockResolvedValue({ fileType: "file" })
  await expect(
    uploadExternalInboxImages([{ url: "https://example.com/image" }], "prefix"),
  ).rejects.toThrow("Invalid image bytes")
  expect(mocks.upload).not.toHaveBeenCalled()
})
