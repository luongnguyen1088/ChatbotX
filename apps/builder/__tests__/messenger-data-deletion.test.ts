// @vitest-environment node
import { createHmac } from "node:crypto"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { POST } from "../src/app/api/integrations/messenger/data-deletion/route"

const mocks = vi.hoisted(() => ({
  platform: vi.fn(),
  user: vi.fn(),
  domain: vi.fn(),
  tenant: vi.fn(),
  cloud: vi.fn(),
  info: vi.fn(),
}))
vi.mock("@chatbotx.io/business", () => ({
  platformCredentialService: {
    findDecryptedPlatform: mocks.platform,
    findDecryptedForUser: mocks.user,
  },
  customDomainService: { findActiveByDomain: mocks.domain },
  tenantService: { findById: mocks.tenant },
}))
vi.mock("@chatbotx.io/integration-messenger", async () => {
  const auth = await vi.importActual(
    "../../../integrations/messenger/src/apis/auth",
  )
  return auth
})
vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_BUILDER_URL: "https://chat.claro.vn" },
  isCloud: mocks.cloud,
}))
vi.mock("@/lib/log", () => ({ logger: { info: mocks.info, error: vi.fn() } }))
const CONFIRMATION_PATTERN = /^claro-del-[a-f0-9]{24}$/
const secret = "test-secret"
function signedRequest(key = secret) {
  const payload = Buffer.from(
    JSON.stringify({
      algorithm: "HMAC-SHA256",
      user_id: "123",
      issued_at: 1234,
    }),
  ).toString("base64url")
  return `${createHmac("sha256", key).update(payload).digest("base64url")}.${payload}`
}
function request(value: unknown, format = "json", host = "chat.claro.vn") {
  if (format === "multipart") {
    const body = new FormData()
    body.set("signed_request", String(value))
    return new Request(
      `https://${host}/api/integrations/messenger/data-deletion`,
      { method: "POST", body },
    )
  }
  return new Request(
    `https://${host}/api/integrations/messenger/data-deletion`,
    {
      method: "POST",
      headers: {
        "content-type":
          format === "json"
            ? "application/json"
            : "application/x-www-form-urlencoded",
      },
      body:
        format === "json"
          ? JSON.stringify({ signed_request: value })
          : new URLSearchParams({ signed_request: String(value) }),
    },
  )
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.cloud.mockReturnValue(false)
  mocks.platform.mockResolvedValue({ config: { clientSecret: secret } })
})
describe("Messenger data deletion callback", () => {
  test.each([
    "json",
    "form",
    "multipart",
  ])("acknowledges valid %s requests", async (format) => {
    const response = await POST(request(signedRequest(), format))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.confirmation_code).toMatch(CONFIRMATION_PATTERN)
    expect(body.url).toBe(
      `https://chat.claro.vn/data-deletion?code=${body.confirmation_code}`,
    )
    expect(mocks.platform).toHaveBeenCalledWith({ type: "messenger" })
    expect(JSON.stringify(mocks.info.mock.calls)).not.toContain(secret)
    expect(JSON.stringify(mocks.info.mock.calls)).not.toContain(signedRequest())
  })
  test("rejects invalid signatures", async () => {
    expect((await POST(request(signedRequest("wrong")))).status).toBe(400)
  })
  test.each([
    undefined,
    "",
    123,
  ])("rejects missing or non-string signed_request %s", async (value) => {
    expect((await POST(request(value))).status).toBe(400)
    expect(mocks.platform).not.toHaveBeenCalled()
  })
  test("rejects malformed JSON", async () => {
    expect(
      (
        await POST(
          new Request("https://chat.claro.vn", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{",
          }),
        )
      ).status,
    ).toBe(400)
  })
  test("returns explicit configuration error", async () => {
    mocks.platform.mockResolvedValue(undefined)
    expect((await POST(request(signedRequest()))).status).toBe(500)
  })
  test("uses platform credentials on the default cloud host", async () => {
    mocks.cloud.mockReturnValue(true)
    expect((await POST(request(signedRequest()))).status).toBe(200)
    expect(mocks.platform).toHaveBeenCalledWith({ type: "messenger" })
  })
  test("uses only active tenant credentials on custom domains", async () => {
    mocks.cloud.mockReturnValue(true)
    mocks.domain.mockResolvedValue({ tenantId: "tenant" })
    mocks.tenant.mockResolvedValue({ status: "active", ownerId: "owner" })
    mocks.user.mockResolvedValue({ config: { clientSecret: secret } })
    expect(
      (await POST(request(signedRequest(), "json", "tenant.example"))).status,
    ).toBe(200)
    expect(mocks.user).toHaveBeenCalledWith({
      userId: "owner",
      type: "messenger",
    })
    expect(mocks.platform).not.toHaveBeenCalled()
  })
  test("does not fall back to global credentials for unknown custom domains", async () => {
    mocks.cloud.mockReturnValue(true)
    expect(
      (await POST(request(signedRequest(), "json", "unknown.example"))).status,
    ).toBe(500)
    expect(mocks.platform).not.toHaveBeenCalled()
  })
})
