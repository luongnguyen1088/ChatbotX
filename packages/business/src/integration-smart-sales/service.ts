import { randomBytes } from "node:crypto"
import { db } from "@chatbotx.io/database/client"
import { smartSalesRepository } from "@chatbotx.io/database/repositories"
import { encryptedDataSchema, encryptUtils } from "@chatbotx.io/encryption"
import { z } from "zod"
import { BaseService } from "../base.service"
export const warehouseSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
})
export const productSchema = z.object({
  imageUrl: z.url().nullish(),
  id: z.string(),
  name: z.string(),
  sku: z.string().nullable(),
  unit: z.string(),
  price: z.string(),
  stock: z.number(),
  minStock: z.number(),
})
export const smartSalesConfigSchema = z.object({
  baseUrl: z.url(),
  apiToken: z.string().trim().default(""),
  defaultWarehouseId: z.string().nullish(),
  autoSyncContact: z.boolean().default(true),
  isActive: z.boolean().default(true),
})
const pingSchema = z.object({
  store: z.object({ code: z.string(), name: z.string() }),
  warehouses: z.array(warehouseSchema),
})
const remoteMoney = z.union([z.string(), z.number()])
export const remoteOrderSchema = z.object({
  id: z.string(),
  code: z.string(),
  status: z.string(),
  warehouseId: z.string(),
  total: remoteMoney,
  shippingFee: remoteMoney,
  totalDiscount: remoteMoney,
  prepaid: remoteMoney,
  moneyToCollect: remoteMoney,
  note: z.string().nullish(),
  createdAt: z.string(),
  items: z.array(
    z.object({
      id: z.string(),
      productId: z.string(),
      productName: z.string(),
      quantity: z.number(),
      price: remoteMoney,
    }),
  ),
})
const TRAILING_SLASHES = /\/+$/

export class IntegrationSmartSalesService extends BaseService {
  async assertAdmin(workspaceId: string, userId: string) {
    const member = await db.query.workspaceMemberModel.findFirst({
      where: { workspaceId, userId },
    })
    if (member?.role !== "owner") {
      throw new Error("Workspace administrator required")
    }
  }
  async webhookSecret(workspaceId: string) {
    const row = await this.findByWorkspaceId(workspaceId)
    if (!(row?.isActive && row.webhookSecret)) {
      return null
    }
    return encryptUtils.decryptText(
      encryptedDataSchema.parse(JSON.parse(row.webhookSecret)),
    )
  }
  async revealWebhookSecret(workspaceId: string) {
    const row = await this.findByWorkspaceId(workspaceId)
    return row?.webhookSecret
      ? encryptUtils.decryptText(
          encryptedDataSchema.parse(JSON.parse(row.webhookSecret)),
        )
      : null
  }
  async rotateWebhookSecret(workspaceId: string) {
    if (!(await this.findByWorkspaceId(workspaceId))) {
      throw new Error("Smart Sales not configured")
    }
    const secret = randomBytes(32).toString("hex")
    await smartSalesRepository.updateWebhookSecret(
      workspaceId,
      JSON.stringify(await encryptUtils.encryptText(secret)),
    )
    return secret
  }
  async pushSavedContact(workspaceId: string, contactId: string) {
    try {
      const contact = await db.query.contactModel.findFirst({
        where: { workspaceId, id: contactId },
      })
      if (!contact) {
        return
      }
      const field = await db.query.customFieldModel.findFirst({
        where: { workspaceId, name: "address", type: "shortText" },
      })
      const value = field
        ? await db.query.contactCustomFieldModel.findFirst({
            where: { contactId, customFieldId: field.id },
          })
        : null
      await this.pushContactToSmartSales(workspaceId, {
        id: contactId,
        name: contact.fullName ?? "",
        phone: contact.phoneNumber ?? "",
        address: value?.value ?? undefined,
      })
    } catch {
      // Contact saves must survive remote/configuration/read failures.
    }
  }
  async pushContactToSmartSales(
    workspaceId: string,
    contact: { id: string; name: string; phone: string; address?: string },
  ) {
    if (!contact.phone.trim()) {
      return
    }
    try {
      const row = await this.findByWorkspaceId(workspaceId)
      if (!(row?.isActive && row.autoSyncContact)) {
        return
      }
      const config = await this.credentials(workspaceId)
      await this.request(config.baseUrl, config.apiToken, undefined, {
        action: "upsert-customer",
        customer: {
          name: contact.name,
          phone: contact.phone,
          ...(contact.address === undefined
            ? {}
            : { address: contact.address }),
        },
        contactId: contact.id,
        workspaceId,
      })
    } catch {
      // Best effort: never fail a local Contact write when SSM is unavailable.
    }
  }

  findByWorkspaceId(workspaceId: string) {
    return smartSalesRepository.findConfig(workspaceId)
  }
  async getPublicStatus(workspaceId: string) {
    const row = await this.findByWorkspaceId(workspaceId)
    return {
      webhookPath: `/api/integrations/smart-sales/webhook/${workspaceId}`,
      hasWebhookSecret: !!row?.webhookSecret,
      connected: !!row,
      isActive: row?.isActive ?? false,
      baseUrl: row?.baseUrl ?? "",
      hasToken: !!row?.apiToken,
      defaultWarehouseId: row?.defaultWarehouseId ?? null,
      defaultWarehouseName: row?.defaultWarehouseName ?? null,
      storeName: row?.storeName ?? null,
      autoSyncContact: row?.autoSyncContact ?? true,
    }
  }
  normalizeUrl(value: string) {
    const url = new URL(value.trim())
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error("Invalid Smart Sales URL")
    }
    return url.toString().replace(TRAILING_SLASHES, "")
  }
  async request(
    baseUrl: string,
    apiToken: string,
    params?: Record<string, string>,
    body?: unknown,
  ): Promise<unknown> {
    const url = new URL(
      `${this.normalizeUrl(baseUrl)}/api/integrations/chatbotx`,
    )
    for (const [key, value] of Object.entries(params ?? {})) {
      url.searchParams.set(key, value)
    }
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
      cache: "no-store",
    })
    const data: unknown = await response.json()
    const result = z
      .object({ ok: z.boolean(), error: z.string().optional() })
      .parse(data)
    if (!(response.ok && result.ok)) {
      throw new Error(
        result.error
          ? result.error.split(apiToken).join("[redacted]")
          : `Smart Sales HTTP ${response.status}`,
      )
    }
    return data
  }
  async credentials(workspaceId: string, active = true) {
    const row = await this.findByWorkspaceId(workspaceId)
    if (!row || (active && !row.isActive)) {
      throw new Error("Smart Sales integration is not active")
    }
    const apiToken = await encryptUtils.decryptText(
      encryptedDataSchema.parse(JSON.parse(row.apiToken)),
    )
    return { ...row, apiToken }
  }
  async testConnection(input: { baseUrl: string; apiToken: string }) {
    if (!input.apiToken.trim()) {
      throw new Error("API token is required")
    }
    return pingSchema.parse(
      await this.request(input.baseUrl, input.apiToken, { action: "ping" }),
    )
  }
  async testSavedConnection(
    workspaceId: string,
    input: { baseUrl: string; apiToken: string },
  ) {
    const saved = input.apiToken.trim()
      ? null
      : await this.credentials(workspaceId, false)
    if (saved && saved.baseUrl !== this.normalizeUrl(input.baseUrl)) {
      throw new Error("API token is required when changing the URL")
    }
    return this.testConnection({
      ...input,
      apiToken: (input.apiToken.trim() || saved?.apiToken) ?? "",
    })
  }
  async upsertConfig(
    workspaceId: string,
    raw: z.input<typeof smartSalesConfigSchema>,
  ) {
    const input = smartSalesConfigSchema.parse(raw)
    const baseUrl = this.normalizeUrl(input.baseUrl)
    const { store, warehouses } = await this.testSavedConnection(workspaceId, {
      baseUrl,
      apiToken: input.apiToken,
    })
    const apiToken =
      input.apiToken || (await this.credentials(workspaceId, false)).apiToken
    const warehouse = warehouses.find((v) => v.id === input.defaultWarehouseId)
    if (input.defaultWarehouseId && !warehouse) {
      throw new Error("Invalid warehouse")
    }
    const previous = await this.findByWorkspaceId(workspaceId)
    await smartSalesRepository.saveConfig({
      webhookSecret:
        previous?.webhookSecret ??
        JSON.stringify(
          await encryptUtils.encryptText(randomBytes(32).toString("hex")),
        ),
      workspaceId,
      baseUrl,
      apiToken: JSON.stringify(await encryptUtils.encryptText(apiToken)),
      defaultWarehouseId: warehouse?.id ?? null,
      defaultWarehouseName: warehouse?.name ?? null,
      storeName: store.name,
      autoSyncContact: input.autoSyncContact,
      isActive: input.isActive,
    })
    return this.getPublicStatus(workspaceId)
  }
  disconnect(workspaceId: string) {
    return smartSalesRepository.disconnect(workspaceId).then(() => undefined)
  }
  async fetchCatalog(
    workspaceId: string,
    input: {
      warehouseId?: string
      query?: string
      limit?: number
      productIds?: string[]
    } = {},
  ) {
    const config = await this.credentials(workspaceId)
    return z
      .object({
        warehouseId: z.string(),
        warehouses: z.array(warehouseSchema),
        products: z.array(productSchema),
      })
      .parse(
        await this.request(config.baseUrl, config.apiToken, {
          action: "products",
          warehouseId: input.warehouseId || config.defaultWarehouseId || "",
          q: input.query ?? "",
          ...(input.productIds?.length
            ? {
                productIds: input.productIds.join(","),
                limit: String(
                  Math.max(input.limit ?? 50, input.productIds.length),
                ),
              }
            : { limit: String(Math.min(50, Math.max(1, input.limit ?? 50))) }),
        }),
      )
  }
  async fetchCustomerOrdersFromSsm(
    workspaceId: string,
    query: string | { phone?: string; orderIds?: string[] },
  ) {
    const input = typeof query === "string" ? { phone: query } : query
    const config = await this.credentials(workspaceId)
    return z
      .object({
        customer: z
          .object({
            id: z.string(),
            name: z.string(),
            phone: z.string().nullable(),
            address: z.string().nullable(),
          })
          .nullable(),
        orders: z.array(remoteOrderSchema),
      })
      .parse(
        await this.request(config.baseUrl, config.apiToken, {
          action: "customer-orders",
          ...(input.orderIds?.length
            ? { orderIds: input.orderIds.join(",") }
            : { phone: input.phone ?? "" }),
        }),
      )
  }
}
export const integrationSmartSalesService = new IntegrationSmartSalesService()
