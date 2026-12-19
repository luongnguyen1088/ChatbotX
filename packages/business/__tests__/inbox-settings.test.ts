import { describe, expect, test } from "vitest"
import {
  buildVietQrUrl,
  containsVietnamesePhone,
  DEFAULT_WORKSPACE_INBOX_SETTINGS,
  interpolateSavedReply,
  resolveWorkspaceInboxSettings,
  VIETQR_BANKS,
  workspaceInboxSettingsSchema,
} from "../src/inbox-settings/helpers"

describe("saved reply interpolation", () => {
  test("replaces repeated mixed-case tokens with whitespace and preserves unknown tokens", () => {
    expect(
      interpolateSavedReply(
        "Hi {{ TEN_KHACH }}, {{sdt}} / {{ten_nhan_vien}} @ {{ten_page}} {{ten_khach}} {{unknown}}",
        {
          customerName: "Lan",
          customerPhone: "0901234567",
          agentName: "An",
          pageName: "Shop",
        },
      ),
    ).toBe("Hi Lan, 0901234567 / An @ Shop Lan {{unknown}}")
  })
  test("clears absent values and treats replacement values literally", () => {
    expect(
      interpolateSavedReply(
        "{{ten_khach}}{{sdt}}{{ten_page}}{{ten_nhan_vien}}",
        { customerName: "$&", customerPhone: null },
      ),
    ).toBe("$&")
  })
})

describe("VietQR", () => {
  test("encodes names, notes and amount independently", () => {
    const url = new URL(
      buildVietQrUrl({
        bankBin: "970436",
        accountNumber: "123456",
        accountName: "Nguyễn An & Co",
        amount: 125_000,
        addInfo: "Order #2 & x=1",
        template: "qr_only",
      }),
    )
    expect(url.origin + url.pathname).toBe(
      "https://img.vietqr.io/image/970436-123456-qr_only.png",
    )
    expect(url.searchParams.get("accountName")).toBe("Nguyễn An & Co")
    expect(url.searchParams.get("addInfo")).toBe("Order #2 & x=1")
    expect(url.searchParams.get("amount")).toBe("125000")
    expect(VIETQR_BANKS).toHaveLength(18)
  })
  test("defaults template and omits absent query fields", () => {
    expect(buildVietQrUrl({ bankBin: "970436", accountNumber: "123" })).toBe(
      "https://img.vietqr.io/image/970436-123-compact2.png",
    )
  })
  test.each([
    { bankBin: "", accountNumber: "1" },
    { bankBin: "1", accountNumber: "  " },
    { bankBin: "1", accountNumber: "2", amount: Number.NaN },
    { bankBin: "1", accountNumber: "2", amount: -1 },
  ])("rejects invalid QR parameters %j", (input) => {
    expect(() => buildVietQrUrl(input)).toThrow()
  })
})

describe("Vietnamese phone detection", () => {
  test.each([
    "Call 0901234567!",
    "SĐT: 03 1234 5678",
    "+84 912 345 678",
    "84-912-345-678",
    "028.3822.1234",
    "+84 24 38221234",
    "0591234567",
    "079-123-4567",
    "0891234567",
  ])("detects %s", (text) => expect(containsVietnamesePhone(text)).toBe(true))
  test.each([
    "",
    "order AB0901234567XY",
    "99909012345679999",
    "12345678901234567890",
    "12345",
    "0123456789",
    "+1 202 555 0199",
    "ID_0901234567",
  ])("rejects %s", (text) => expect(containsVietnamesePhone(text)).toBe(false))
})

describe("workspace settings defaults", () => {
  test.each([
    null,
    undefined,
    12,
    "bad",
    {},
  ])("resolves absent or malformed input %j", (input) => {
    expect(resolveWorkspaceInboxSettings(input)).toEqual(
      DEFAULT_WORKSPACE_INBOX_SETTINGS,
    )
  })
  test("fills partial sections while retaining valid configuration", () => {
    const result = resolveWorkspaceInboxSettings({
      autoAssign: { enabled: true, agentUserIds: ["123"] },
      facebookComments: { autoHideMode: "all" },
    })
    expect(result.autoAssign).toMatchObject({
      enabled: true,
      mode: "round_robin",
      onlyOnline: true,
      agentUserIds: ["123"],
    })
    expect(result.facebookComments.autoHideMode).toBe("all")
    expect(result.vietQr.enabled).toBe(false)
  })
  test("disables malformed automation while preserving other valid sections", () => {
    expect(
      resolveWorkspaceInboxSettings({
        autoAssign: { enabled: "yes" },
        facebookComments: { autoHideMode: "phone_only" },
      }),
    ).toMatchObject({
      autoAssign: { enabled: false },
      facebookComments: { autoHideMode: "phone_only" },
    })
    expect(
      workspaceInboxSettingsSchema.safeParse({
        autoAssign: { agentUserIds: ["bad"] },
      }).success,
    ).toBe(false)
  })
  test("returns isolated defaults", () => {
    const first = resolveWorkspaceInboxSettings(null)
    first.autoAssign.agentUserIds.push("123")
    expect(resolveWorkspaceInboxSettings(null).autoAssign.agentUserIds).toEqual(
      [],
    )
  })
})
