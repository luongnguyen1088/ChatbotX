import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const money = z.number().int().min(0).max(2_147_483_647)
export const createInboxOrderSchema = z
  .object({
    sellerUserId: zodBigintAsString().optional(),
    warehouseId: z.string().min(1),
    customerName: z.string().trim().min(1).max(200),
    customerPhone: z.string().trim().min(1).max(40),
    customerAddress: z.string().trim().max(2000).optional(),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          productName: z.string().min(1),
          quantity: z.number().int().min(1).max(1_000_000),
          price: money,
        }),
      )
      .min(1)
      .max(100),
    shippingFee: money.default(0),
    discount: money.default(0),
    prepaid: money.default(0),
    note: z.string().trim().max(4000).optional(),
  })
  .superRefine((v, ctx) => {
    const subtotal = v.items.reduce(
      (sum, item) => sum + item.quantity * item.price,
      0,
    )
    const total = subtotal + v.shippingFee - v.discount
    if (total < 0 || total > 2_147_483_647 || v.prepaid > total) {
      ctx.addIssue({
        code: "custom",
        message: "Invalid order totals",
        path: ["discount"],
      })
    }
    if (new Set(v.items.map((i) => i.productId)).size !== v.items.length) {
      ctx.addIssue({
        code: "custom",
        message: "Duplicate products",
        path: ["items"],
      })
    }
  })
export type CreateInboxOrderInput = z.input<typeof createInboxOrderSchema>
