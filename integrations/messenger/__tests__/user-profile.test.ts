import type { Context } from "@chatbotx.io/sdk"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getUserProfile } from "../src/apis/user"
import { facebookGraphClient } from "../src/lib/http-client"
import { logger } from "../src/lib/logger"
import type { MessengerAuthValue } from "../src/schema"

vi.mock("../src/lib/http-client", () => ({
  facebookGraphClient: { get: vi.fn() },
}))
vi.mock("../src/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}))
const ctx = {
  auth: {
    metadata: { version: "v24.0", pageId: "page" },
    tokens: { accessToken: "token" },
  },
} as Context<MessengerAuthValue>
const avatarPath = /^public\/space\/workspace\/avatars\//
const lookup = () => getUserProfile({ ctx, data: { sourceId: "psid" } })

describe("Messenger profile fallback", () => {
  beforeEach(() => vi.resetAllMocks())
  it("requests explicit profile fields and mirrors the picture", async () => {
    vi.mocked(facebookGraphClient.get).mockResolvedValueOnce({
      first_name: "My",
      last_name: "Hoàng",
      profile_pic: "https://example.com/avatar",
    })
    const putObject = vi.fn().mockResolvedValue(undefined)
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response("image", { headers: { "content-type": "image/jpeg" } }),
      )
    const profile = await getUserProfile({
      ctx: {
        ...ctx,
        storagePrefix: "workspace",
        uploader: { putObject },
      } as unknown as Context<MessengerAuthValue>,
      data: { sourceId: "psid" },
    })
    expect(profile).toMatchObject({
      sourceId: "psid",
      firstName: "My",
      lastName: "Hoàng",
      avatar: expect.stringMatching(avatarPath),
    })
    expect(facebookGraphClient.get).toHaveBeenCalledWith("v24.0/psid", {
      suppressErrorLog: true,
      searchParams: { fields: "first_name,last_name,profile_pic" },
      headers: { Authorization: "Bearer token" },
    })
    expect(putObject).toHaveBeenCalledWith(
      profile?.avatar,
      Buffer.from("image"),
      { ACL: "public-read", ContentType: "image/jpeg" },
    )
    fetchMock.mockRestore()
  })
  it("splits a name when separate fields are omitted", async () => {
    vi.mocked(facebookGraphClient.get).mockResolvedValueOnce({
      name: "  Trần   Hữu Thuyết  ",
    })
    await expect(lookup()).resolves.toEqual({
      sourceId: "psid",
      firstName: "Trần",
      lastName: "Hữu Thuyết",
    })
  })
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
    expect(facebookGraphClient.get).toHaveBeenNthCalledWith(1, "v24.0/psid", {
      suppressErrorLog: true,
      searchParams: { fields: "first_name,last_name,profile_pic" },
      headers: { Authorization: "Bearer token" },
    })
    expect(logger.error).not.toHaveBeenCalled()
    expect(logger.warn).not.toHaveBeenCalled()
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
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      { sourceId: "psid" },
      "Unable to resolve Messenger contact profile",
    )
  })
  it("warns once when the page fallback cannot run", async () => {
    vi.mocked(facebookGraphClient.get).mockRejectedValueOnce(new Error("400"))
    await expect(
      getUserProfile({
        ctx: {
          ...ctx,
          auth: { ...ctx.auth, metadata: { ...ctx.auth.metadata, pageId: "" } },
        },
        data: { sourceId: "psid" },
      }),
    ).resolves.toEqual({ sourceId: "psid" })
    expect(facebookGraphClient.get).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      { sourceId: "psid" },
      "Unable to resolve Messenger contact profile",
    )
  })
  it("returns basic contact when no participant matches", async () => {
    vi.mocked(facebookGraphClient.get)
      .mockRejectedValueOnce(new Error("400"))
      .mockResolvedValueOnce({ data: [] })
    await expect(lookup()).resolves.toEqual({ sourceId: "psid" })
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      { sourceId: "psid" },
      "Unable to resolve Messenger contact profile",
    )
  })
})
