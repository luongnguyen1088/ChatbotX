import { createHmac } from "node:crypto"
import { describe, expect, test } from "vitest"
import { generateAuthUrl, parseAndVerifySignedRequest } from "../src/apis/auth"

const secret = "test-secret"
function sign(data: unknown, key = secret) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url")
  return `${createHmac("sha256", key).update(payload).digest("base64url")}.${payload}`
}

describe("Messenger authentication", () => {
  test("requests exactly the six core scopes", () => {
    const url = new URL(
      generateAuthUrl({
        clientId: "app",
        redirectUrl: "https://chat.claro.vn/callback",
      }),
    )
    expect(url.searchParams.get("scope")?.split(",")).toEqual([
      "public_profile",
      "email",
      "pages_messaging",
      "pages_manage_metadata",
      "pages_show_list",
      "pages_read_engagement",
    ])
  })
  test("verifies a valid signed payload and preserves fields", () => {
    const data = {
      algorithm: "HMAC-SHA256",
      user_id: "123",
      issued_at: 1234,
      extra: true,
    }
    expect(parseAndVerifySignedRequest(sign(data), secret)).toEqual(data)
  })
  test("rejects an invalid signature", () => {
    expect(() =>
      parseAndVerifySignedRequest(
        sign({ algorithm: "HMAC-SHA256" }, "wrong"),
        secret,
      ),
    ).toThrow()
  })
  test("rejects a different algorithm even with a valid signature", () => {
    expect(() =>
      parseAndVerifySignedRequest(sign({ algorithm: "SHA256" }), secret),
    ).toThrow()
  })
  test.each([
    "",
    "abc",
    "a.b.c",
    ".abc",
    "abc.",
    "@@.abc",
    "abc.@@",
    "eA.eA",
  ])("rejects malformed input %s", (input) => {
    expect(() => parseAndVerifySignedRequest(input, secret)).toThrow()
  })
  test.each([
    null,
    [],
    {},
    { algorithm: "HMAC-SHA256", user_id: 1 },
    { algorithm: "HMAC-SHA256", issued_at: "1" },
  ])("rejects invalid payload shape %j", (data) => {
    expect(() => parseAndVerifySignedRequest(sign(data), secret)).toThrow()
  })
  test("rejects signed non-JSON payloads", () => {
    const payload = Buffer.from("not json").toString("base64url")
    const signature = createHmac("sha256", secret)
      .update(payload)
      .digest("base64url")
    expect(() =>
      parseAndVerifySignedRequest(`${signature}.${payload}`, secret),
    ).toThrow()
  })
})
