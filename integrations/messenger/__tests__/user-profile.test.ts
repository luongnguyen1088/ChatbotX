import type { Context } from "@chatbotx.io/sdk"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getUserProfile } from "../src/apis/user"
import { facebookGraphClient } from "../src/lib/http-client"
import type { MessengerAuthValue } from "../src/schema"

vi.mock("../src/lib/http-client", () => ({
  facebookGraphClient: { get: vi.fn() },
}))
vi.mock("../src/lib/logger", () => ({ logger: { warn: vi.fn() } }))
const ctx = {
  auth: {
    metadata: { version: "v24.0", pageId: "page" },
    tokens: { accessToken: "token" },
  },
} as Context<MessengerAuthValue>
const lookup = () => getUserProfile({ ctx, data: { sourceId: "psid" } })

describe("Messenger profile fallback", () => {
  beforeEach(() => vi.resetAllMocks())
  it("uses conversation participants after a profile permission failure", async () => {
    vi.mocked(facebookGraphClient.get)
      .mockRejectedValueOnce(new Error("400 code 100 subcode 33"))
      .mockResolvedValueOnce({
        data: [
          {
            participants: {
              data: [
                { id: "page", name: "Page" },
                { id: "psid", name: "  Jane   Doe Smith  " },
              ],
            },
          },
        ],
      })
    await expect(lookup()).resolves.toEqual({
      sourceId: "psid",
      firstName: "Jane",
      lastName: "Doe Smith",
    })
    expect(facebookGraphClient.get).toHaveBeenLastCalledWith(
      "v24.0/page/conversations",
      {
        searchParams: {
          platform: "MESSENGER",
          user_id: "psid",
          fields: "participants",
        },
        headers: { Authorization: "Bearer token" },
      },
    )
  })
  it("returns basic contact when both requests fail", async () => {
    vi.mocked(facebookGraphClient.get).mockRejectedValue(new Error("400"))
    await expect(lookup()).resolves.toEqual({ sourceId: "psid" })
  })
  it("returns basic contact when no participant matches", async () => {
    vi.mocked(facebookGraphClient.get)
      .mockRejectedValueOnce(new Error("400"))
      .mockResolvedValueOnce({ data: [] })
    await expect(lookup()).resolves.toEqual({ sourceId: "psid" })
  })
})
