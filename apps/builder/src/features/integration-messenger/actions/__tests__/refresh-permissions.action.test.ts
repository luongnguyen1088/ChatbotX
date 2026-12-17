// @vitest-environment node
import { db, findOrFail } from "@chatbotx.io/database/client"
import { integrationMessengerModel } from "@chatbotx.io/database/schema"
import {
  exchangeLongLivedToken,
  subscribePageToAppWebhook,
} from "@chatbotx.io/integration-messenger/apis/page"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { logger } from "@/lib/log"
import { refreshMessengerPermissionsAction } from "../refresh-permissions.action"

vi.mock("@/lib/safe-action", () => ({
  workspaceActionClient: {
    bindArgsSchemas: () => ({ action: (handler: unknown) => handler }),
  },
}))
vi.mock("@chatbotx.io/database/client", () => ({
  db: { update: vi.fn() },
  findOrFail: vi.fn(),
  eq: (...args: unknown[]) => args,
}))
vi.mock("@chatbotx.io/database/schema", () => ({
  integrationMessengerModel: { id: "id" },
}))
vi.mock("@chatbotx.io/business/errors", () => ({
  ChatbotXException: class extends Error {},
}))
vi.mock("@chatbotx.io/integration-messenger/apis/page", () => ({
  exchangeLongLivedToken: vi.fn(),
  subscribePageToAppWebhook: vi.fn(),
}))
vi.mock("@/lib/log", () => ({ logger: { error: vi.fn() } }))
const auth = {
  clientId: "client",
  clientSecret: "secret",
  tokens: { accessToken: "old", refreshToken: "refresh" },
  metadata: { pageId: "page", version: "v25.0", pageName: "Page" },
}
const update = { set: vi.fn(), where: vi.fn() }
// Execute the registered action callback; authorization is covered by safe-action tests.
const invoke = () =>
  (
    refreshMessengerPermissionsAction as unknown as (
      props: unknown,
    ) => Promise<void>
  )({ bindArgsParsedInputs: ["100", "200"] })

describe("refreshMessengerPermissionsAction", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(findOrFail).mockResolvedValue({ auth } as never)
    vi.mocked(exchangeLongLivedToken).mockResolvedValue("new")
    vi.mocked(db.update).mockReturnValue(update as never)
    update.set.mockReturnValue(update)
    update.where.mockResolvedValue(undefined)
    vi.mocked(subscribePageToAppWebhook).mockResolvedValue(undefined as never)
  })

  it("persists the refreshed token before re-subscribing the page", async () => {
    await invoke()
    expect(findOrFail).toHaveBeenCalledWith({
      table: integrationMessengerModel,
      where: { id: "200", workspaceId: "100" },
      message: "Integration Messenger not found",
    })
    expect(exchangeLongLivedToken).toHaveBeenCalledWith(
      { clientId: "client", clientSecret: "secret", version: "v25.0" },
      "old",
    )
    expect(db.update).toHaveBeenCalledWith(integrationMessengerModel)
    expect(update.set).toHaveBeenCalledWith({
      auth: { ...auth, tokens: { ...auth.tokens, accessToken: "new" } },
    })
    expect(update.where).toHaveBeenCalledWith(["id", "200"])
    expect(subscribePageToAppWebhook).toHaveBeenCalledExactlyOnceWith({
      pageId: "page",
      accessToken: "new",
      version: "v25.0",
    })
    expect(update.where.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(subscribePageToAppWebhook).mock.invocationCallOrder[0],
    )
  })

  it("reports subscription failure after saving the token", async () => {
    const error = new Error("subscription failed")
    vi.mocked(subscribePageToAppWebhook).mockRejectedValue(error)
    await expect(invoke()).rejects.toThrow("Failed to refresh Messenger token")
    expect(update.where).toHaveBeenCalledTimes(1)
    expect(logger.error).toHaveBeenCalledWith(
      error,
      "Failed to refresh Messenger permissions or webhook subscription",
    )
  })

  it("does not save or subscribe when token exchange fails", async () => {
    vi.mocked(exchangeLongLivedToken).mockRejectedValue(
      new Error("exchange failed"),
    )
    await expect(invoke()).rejects.toThrow("Failed to refresh Messenger token")
    expect(db.update).not.toHaveBeenCalled()
    expect(subscribePageToAppWebhook).not.toHaveBeenCalled()
  })

  it("does not subscribe when saving the token fails", async () => {
    update.where.mockRejectedValue(new Error("database failed"))
    await expect(invoke()).rejects.toThrow("Failed to refresh Messenger token")
    expect(subscribePageToAppWebhook).not.toHaveBeenCalled()
  })
})
