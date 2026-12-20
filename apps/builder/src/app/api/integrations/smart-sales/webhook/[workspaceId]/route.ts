import {
  integrationSmartSalesService,
  smartSalesPingSchema,
  smartSalesWebhookEnvelopeSchema,
  smartSalesWebhookService,
  verifySmartSalesSignature,
} from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { NextResponse } from "next/server"

export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> },
) {
  const parsed = zodBigintAsString().safeParse(
    (await context.params).workspaceId,
  )
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  const workspaceId = parsed.data
  let secret: string | null
  try {
    secret = await integrationSmartSalesService.webhookSecret(workspaceId)
  } catch {
    secret = null
  }
  if (!secret) {
    return NextResponse.json({ ok: false }, { status: 503 })
  }
  const rawBody = await request.text()
  if (
    !verifySmartSalesSignature(
      secret,
      request.headers.get("X-ChatbotX-Timestamp"),
      request.headers.get("X-ChatbotX-Signature"),
      rawBody,
    )
  ) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }
  let json: unknown
  try {
    json = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  const result = smartSalesWebhookEnvelopeSchema.safeParse(json)
  if (
    !result.success ||
    result.data.eventId !== request.headers.get("X-ChatbotX-Event-Id") ||
    result.data.event !== request.headers.get("X-ChatbotX-Event")
  ) {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  if (result.data.event === "sync.ping") {
    if (!smartSalesPingSchema.safeParse(result.data.data).success) {
      return NextResponse.json({ ok: false }, { status: 400 })
    }
    return NextResponse.json({ ok: true, pong: true })
  }
  try {
    return NextResponse.json(
      await smartSalesWebhookService.receive(workspaceId, result.data),
    )
  } catch (error) {
    const pgError = error as { code?: string; cause?: { code?: string } }
    const code = pgError?.code ?? pgError?.cause?.code
    console.error("Smart Sales webhook processing failed", {
      workspaceId,
      eventId: result.data.eventId,
      event: result.data.event,
      code,
    })
    return NextResponse.json(
      { ok: false, error: "Smart Sales webhook processing failed" },
      { status: 500 },
    )
  }
}
