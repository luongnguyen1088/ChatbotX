import type { WorkspaceInboxSettings } from "@chatbotx.io/database/schema"
import { z } from "zod"

const autoAssign = z.object({
  enabled: z.boolean().default(false),
  mode: z.literal("round_robin").default("round_robin"),
  onlyOnline: z.boolean().default(true),
  keepPreviousAssignee: z.boolean().default(true),
  agentUserIds: z.array(z.string().regex(/^\d+$/)).max(500).default([]),
})
const vietQr = z.object({
  enabled: z.boolean().default(false),
  bankBin: z.string().trim().max(20).default(""),
  bankShortName: z.string().trim().max(100).default(""),
  accountNumber: z.string().trim().max(50).default(""),
  accountName: z.string().trim().max(200).default(""),
  template: z
    .enum(["compact2", "compact", "qr_only", "print"])
    .default("compact2"),
  notePrefix: z.string().max(200).default(""),
  autoTagOnOrder: z.boolean().default(false),
  autoTagName: z.string().trim().max(100).default(""),
})
const facebookComments = z.object({
  autoHideMode: z.enum(["off", "phone_only", "all"]).default("off"),
})
const VIETNAMESE_PHONE_PATTERN = /^(?:0[35789]\d{8}|02\d{9})$/

export const workspaceInboxSettingsSchema = z.object({
  autoAssign: autoAssign.prefault({}),
  vietQr: vietQr.prefault({}),
  facebookComments: facebookComments.prefault({}),
})
export const DEFAULT_WORKSPACE_INBOX_SETTINGS =
  workspaceInboxSettingsSchema.parse({})

export function resolveWorkspaceInboxSettings(raw: unknown) {
  const input =
    raw && typeof raw === "object" ? (raw as WorkspaceInboxSettings) : {}
  return {
    autoAssign:
      autoAssign.safeParse(input.autoAssign ?? {}).data ?? autoAssign.parse({}),
    vietQr: vietQr.safeParse(input.vietQr ?? {}).data ?? vietQr.parse({}),
    facebookComments:
      facebookComments.safeParse(input.facebookComments ?? {}).data ??
      facebookComments.parse({}),
  }
}

export function interpolateSavedReply(
  text: string,
  vars: {
    customerName?: string | null
    customerPhone?: string | null
    agentName?: string | null
    pageName?: string | null
  },
): string {
  const values: Record<string, string | null | undefined> = {
    ten_khach: vars.customerName,
    sdt: vars.customerPhone,
    ten_nhan_vien: vars.agentName,
    ten_page: vars.pageName,
  }
  return text.replace(
    /\{\{\s*(ten_khach|sdt|ten_nhan_vien|ten_page)\s*\}\}/gi,
    (_match, key: string) => values[key.toLowerCase()] ?? "",
  )
}

export const VIETQR_BANKS = [
  { bin: "970436", shortName: "VCB", name: "Vietcombank" },
  { bin: "970407", shortName: "TCB", name: "Techcombank" },
  { bin: "970422", shortName: "MB", name: "MB Bank" },
  { bin: "970418", shortName: "BIDV", name: "BIDV" },
  { bin: "970415", shortName: "ICB", name: "VietinBank" },
  { bin: "970416", shortName: "ACB", name: "ACB" },
  { bin: "970423", shortName: "TPB", name: "TPBank" },
  { bin: "970432", shortName: "VPB", name: "VPBank" },
  { bin: "970403", shortName: "STB", name: "Sacombank" },
  { bin: "970405", shortName: "VBA", name: "Agribank" },
  { bin: "970441", shortName: "VIB", name: "VIB" },
  { bin: "970437", shortName: "HDB", name: "HDBank" },
  { bin: "970443", shortName: "SHB", name: "SHB" },
  { bin: "970448", shortName: "OCB", name: "OCB" },
  { bin: "970426", shortName: "MSB", name: "MSB" },
  { bin: "970431", shortName: "EIB", name: "Eximbank" },
  { bin: "970449", shortName: "LPB", name: "LPBank" },
  { bin: "970440", shortName: "SEAB", name: "SeABank" },
] as const

export function buildVietQrUrl(input: {
  bankBin: string
  accountNumber: string
  accountName?: string
  amount?: number
  addInfo?: string
  template?: "compact2" | "compact" | "qr_only" | "print"
}): string {
  if (!(input.bankBin.trim() && input.accountNumber.trim())) {
    throw new Error("Bank BIN and account number are required")
  }
  if (
    input.amount !== undefined &&
    (!Number.isFinite(input.amount) || input.amount < 0)
  ) {
    throw new Error("Invalid amount")
  }
  const url = new URL(
    `https://img.vietqr.io/image/${encodeURIComponent(input.bankBin.trim())}-${encodeURIComponent(input.accountNumber.trim())}-${input.template ?? "compact2"}.png`,
  )
  if (input.amount !== undefined) {
    url.searchParams.set("amount", String(input.amount))
  }
  if (input.addInfo) {
    url.searchParams.set("addInfo", input.addInfo)
  }
  if (input.accountName) {
    url.searchParams.set("accountName", input.accountName)
  }
  return url.toString()
}

export function containsVietnamesePhone(text: string): boolean {
  // Consume the entire candidate, including separators, before checking length.
  // Word boundaries exclude phone-like fragments inside order identifiers.
  const candidates =
    text.match(/(?<![\p{L}\p{N}_+])\+?\d(?:[ .-]*\d)*(?![\p{L}\p{N}_])/gu) ?? []
  return candidates.some((candidate) => {
    let digits = candidate.replace(/[ .-]/g, "")
    if (digits.startsWith("+84")) {
      digits = `0${digits.slice(3)}`
    } else if (digits.startsWith("84")) {
      digits = `0${digits.slice(2)}`
    }
    return VIETNAMESE_PHONE_PATTERN.test(digits)
  })
}
