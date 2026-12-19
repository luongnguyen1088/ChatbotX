import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { beforeEach, describe, expect, test, vi } from "vitest"
import enMessages from "../messages/en.json"
import viMessages from "../messages/vi.json"
import { defaultLocale, isSupportedLocale, locales } from "../src/i18n/config"
import { getUserLocale, setUserLocale } from "../src/lib/locale"

const unnaturalTerminology = /phát sóng|luồng|Sequences|AI Agents/i

const { getCookie, setCookie } = vi.hoisted(() => ({
  getCookie: vi.fn(),
  setCookie: vi.fn(),
}))

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: getCookie, set: setCookie })),
}))

type MessageNode = {
  type: number
  value?: string
  children?: MessageNode[]
  options?: Record<string, { value: MessageNode[] }>
}

// Resolve the ICU parser used by next-intl, including plural/select branches.
const requireIntl = createRequire(import.meta.resolve("next-intl"))
const { parse } = requireIntl("@formatjs/icu-messageformat-parser") as {
  parse: (message: string) => MessageNode[]
}

function argumentsIn(message: string) {
  const args: string[] = []
  function visit(nodes: MessageNode[]) {
    for (const node of nodes) {
      if (node.type !== 0 && node.type !== 7 && node.value) {
        args.push(`${node.type}:${node.value}`)
      }
      if (node.children) {
        visit(node.children)
      }
      for (const option of Object.values(node.options ?? {})) {
        visit(option.value)
      }
    }
  }
  visit(parse(message))
  return args.sort()
}

function flatten(messages: object, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(messages).flatMap(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key
      return typeof value === "string"
        ? [[path, value]]
        : Object.entries(flatten(value, path))
    }),
  )
}

describe("locale preferences", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCookie.mockReturnValue(undefined)
  })

  test("defaults to Vietnamese and supports only Vietnamese and English", () => {
    expect(defaultLocale).toBe("vi")
    expect(locales).toEqual(["vi", "en"])
    expect(isSupportedLocale("vi")).toBe(true)
    expect(isSupportedLocale("en")).toBe(true)
    expect(isSupportedLocale("de")).toBe(false)
    expect(isSupportedLocale(undefined)).toBe(false)
  })

  test.each([
    undefined,
    "de",
    "",
    "vi",
    "en",
  ])("resolves cookie %s to a supported locale", async (value) => {
    getCookie.mockReturnValue(value === undefined ? undefined : { value })
    expect(await getUserLocale()).toBe(value === "en" ? "en" : "vi")
  })

  test("persists the locale across routes for one year", async () => {
    await setUserLocale("en")
    expect(setCookie).toHaveBeenCalledWith("NEXT_LOCALE", "en", {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    })
  })

  test("ignores unsupported locale values at the server action boundary", async () => {
    // @ts-expect-error Server actions can receive invalid runtime input.
    await setUserLocale("de")
    expect(setCookie).not.toHaveBeenCalled()
  })
})

describe("Vietnamese messages", () => {
  const en = flatten(enMessages)
  const vn = flatten(viMessages)

  test("has exactly the same keys as English", () => {
    expect(Object.keys(vn).sort()).toEqual(Object.keys(en).sort())
  })

  test("preserves every ICU argument and rich text tag", () => {
    for (const [key, message] of Object.entries(en)) {
      expect(argumentsIn(vn[key]), key).toEqual(argumentsIn(message))
    }
  })

  test("uses natural sales and customer service terminology", () => {
    expect(vn["fields.analytics.label"]).toBe("Báo cáo")
    expect(vn["fields.inbox.label"]).toBe("Hộp thư")
    expect(vn["fields.contacts.label"]).toBe("Khách hàng")
    expect(vn["fields.contact.label"]).toBe("Khách hàng")
    expect(vn["flows.title"]).toBe("Kịch bản")
    expect(vn["aiAgent.title"]).toBe("Trợ lý AI")
    expect(vn["broadcasts.title"]).toBe("Gửi tin hàng loạt")
    expect(vn["sequences.title"]).toBe("Chuỗi chăm sóc")
    expect(vn["triggers.title"]).toBe("Kích hoạt tự động")
    for (const message of Object.values(vn)) {
      expect(message).not.toMatch(unnaturalTerminology)
    }
  })
})

test("locale files are valid UTF-8 without BOM and new inbox labels retain Vietnamese accents", () => {
  for (const locale of ["en", "vi"]) {
    const bytes = readFileSync(`messages/${locale}.json`)
    expect([...bytes.subarray(0, 3)]).not.toEqual([239, 187, 191])
    expect(Buffer.from(bytes.toString("utf8"), "utf8").equals(bytes)).toBe(true)
  }
  for (const value of Object.values(viMessages.inboxPass2)) {
    expect(value).not.toContain("?")
    expect(value).not.toContain("\uFFFD")
  }
})
