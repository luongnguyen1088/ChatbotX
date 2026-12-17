import { describe, expect, it, vi } from "vitest"
import {
  getContactAvatarColor,
  getContactInitials,
} from "../src/features/contacts/utils"

vi.mock("@/features/tenant", () => ({ useTenantSettings: vi.fn() }))

describe("contact avatar fallback", () => {
  it.each([
    ["Trần Hữu Thuyết", "TT"],
    ["My Hoàng", "MH"],
    ["Nhi", "NH"],
    ["A", "A"],
    ["  My   Hoàng  ", "MH"],
    ["", "?"],
    ["  ", "?"],
    [null, "?"],
    [undefined, "?"],
    [{ firstName: "My", lastName: "Hoàng" }, "MH"],
    [{ fullName: "Trần Hữu Thuyết", firstName: "Other" }, "TT"],
    [{ fullName: "  ", firstName: "Nhi", lastName: null }, "NH"],
    [{}, "?"],
  ])("derives initials for %j", (contact, expected) => {
    expect(getContactInitials(contact)).toBe(expected)
  })
  it("uses a neutral color for empty seeds", () => {
    for (const seed of [undefined, null, "", "  "]) {
      expect(getContactAvatarColor(seed)).toBe("bg-muted text-muted-foreground")
    }
  })
  it("normalizes seed whitespace, casing and Unicode deterministically", () => {
    const color = getContactAvatarColor("My Hoàng")
    expect(getContactAvatarColor("  MY   HOÀNG ")).toBe(color)
    expect(getContactAvatarColor("My Hoàng".normalize("NFD"))).toBe(color)
    expect(color).toContain("dark:")
    expect(getContactAvatarColor("My Hoàng")).toBe(color)
  })
})
