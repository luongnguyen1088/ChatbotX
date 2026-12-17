import { beforeEach, describe, expect, it, vi } from "vitest"
import { updateContactAvatar } from "../src/integration/handlers/contact/update-avatar"

const { findInbox, findProfile, backfill, getProfile, resolveContext } =
  vi.hoisted(() => ({
    findInbox: vi.fn(),
    findProfile: vi.fn(),
    backfill: vi.fn(),
    getProfile: vi.fn(),
    resolveContext: vi.fn(),
  }))
vi.mock("@chatbotx.io/business", () => ({
  contactInboxService: { findByUncached: findInbox },
  contactService: { findProfile, backfillProfile: backfill },
}))
vi.mock("../src/services/integrations", () => ({
  allIntegrations: { messenger: { runChannelHandler: getProfile } },
  resolveIntegrationContextFromContactInbox: resolveContext,
}))
vi.mock("../src/lib/logger", () => ({ logger: { warn: vi.fn() } }))
const data = { workspaceId: "ws", contactInboxId: "ci", sourceId: "psid" }

describe("contact profile backfill", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    findInbox.mockResolvedValue({ contactId: "contact", channel: "messenger" })
    findProfile.mockResolvedValue({
      id: "contact",
      avatar: null,
      firstName: null,
      lastName: null,
    })
    resolveContext.mockResolvedValue({ ctx: {} })
    getProfile.mockResolvedValue({
      avatar: "new-avatar",
      firstName: "My",
      lastName: "Hoàng",
    })
  })
  it("fills all missing fields", async () => {
    await updateContactAvatar(data)
    expect(backfill).toHaveBeenCalledWith({
      id: "contact",
      workspaceId: "ws",
      profile: { avatar: "new-avatar", firstName: "My", lastName: "Hoàng" },
    })
  })
  it("preserves populated names while backfilling avatar", async () => {
    findProfile.mockResolvedValue({
      id: "contact",
      avatar: null,
      firstName: "Saved",
      lastName: "Name",
    })
    await updateContactAvatar(data)
    expect(backfill).toHaveBeenCalledWith({
      id: "contact",
      workspaceId: "ws",
      profile: { avatar: "new-avatar" },
    })
  })
  it("fills only the missing name and avatar", async () => {
    findProfile.mockResolvedValue({
      id: "contact",
      avatar: "",
      firstName: "Saved",
      lastName: null,
    })
    await updateContactAvatar(data)
    expect(backfill).toHaveBeenCalledWith({
      id: "contact",
      workspaceId: "ws",
      profile: { avatar: "new-avatar", lastName: "Ho\u00e0ng" },
    })
  })
  it("preserves avatar while backfilling missing names", async () => {
    findProfile.mockResolvedValue({
      id: "contact",
      avatar: "saved-avatar",
      firstName: "",
      lastName: null,
    })
    await updateContactAvatar(data)
    expect(backfill).toHaveBeenCalledWith({
      id: "contact",
      workspaceId: "ws",
      profile: { firstName: "My", lastName: "Hoàng" },
    })
  })
  it("skips a contact with avatar and either name", async () => {
    findProfile.mockResolvedValue({
      id: "contact",
      avatar: "saved",
      firstName: "Saved",
    })
    await updateContactAvatar(data)
    expect(getProfile).not.toHaveBeenCalled()
  })
  it("does not write an empty profile", async () => {
    getProfile.mockResolvedValue({ sourceId: "psid" })
    await updateContactAvatar(data)
    expect(backfill).not.toHaveBeenCalled()
  })
  it("handles profile lookup failure without writing", async () => {
    getProfile.mockRejectedValue(new Error("permissions"))
    await expect(updateContactAvatar(data)).resolves.toBeUndefined()
    expect(backfill).not.toHaveBeenCalled()
  })
  it("skips a deleted inbox or contact", async () => {
    findInbox.mockResolvedValueOnce(undefined)
    await updateContactAvatar(data)
    findProfile.mockResolvedValueOnce(undefined)
    await updateContactAvatar(data)
    expect(getProfile).not.toHaveBeenCalled()
  })
})
