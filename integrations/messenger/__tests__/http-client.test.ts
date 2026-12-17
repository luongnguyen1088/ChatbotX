import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getUserProfile } from "../src/apis/user"
import { facebookGraphClient } from "../src/lib/http-client"
import { logger } from "../src/lib/logger"

vi.mock("../src/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn() },
}))

describe("Messenger HTTP error logging", () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal("fetch", fetchMock)
    fetchMock.mockResolvedValue(
      new Response("{}", { status: 400, statusText: "Bad Request" }),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it("preserves default HTTP error logging", async () => {
    await expect(facebookGraphClient.get("v24.0/psid")).rejects.toThrow()
    expect(logger.error).toHaveBeenCalledExactlyOnceWith(
      { url: "https://graph.facebook.com/v24.0/psid", method: "GET" },
      "HTTP 400: Bad Request",
    )
  })

  it("suppresses only the opted-in request without sending custom headers", async () => {
    await expect(
      facebookGraphClient.get("v24.0/psid", { suppressErrorLog: true }),
    ).rejects.toThrow()
    expect(logger.error).not.toHaveBeenCalled()
    const request = fetchMock.mock.calls[0]?.[0] as Request
    expect([...request.headers.keys()]).toEqual(["accept"])
    fetchMock.mockResolvedValue(
      new Response("{}", { status: 400, statusText: "Bad Request" }),
    )
    await expect(facebookGraphClient.get("v24.0/other")).rejects.toThrow()
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it("logs no errors when the real profile request fails and fallback succeeds", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response("{}", { status: 400, statusText: "Bad Request" }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { participants: { data: [{ id: "psid", name: "Jane Doe" }] } },
          ],
        }),
      )
    await expect(
      getUserProfile({
        ctx: {
          auth: {
            metadata: { version: "v24.0", pageId: "page" },
            tokens: { accessToken: "token" },
          },
        } as never,
        data: { sourceId: "psid" },
      }),
    ).resolves.toEqual({ sourceId: "psid", firstName: "Jane", lastName: "Doe" })
    expect(logger.error).not.toHaveBeenCalled()
    expect(logger.warn).not.toHaveBeenCalled()
  })
})
