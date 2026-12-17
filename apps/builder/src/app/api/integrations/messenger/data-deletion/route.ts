import { createHash } from "node:crypto"
import {
  customDomainService,
  platformCredentialService,
  tenantService,
} from "@chatbotx.io/business"
import { parseAndVerifySignedRequest } from "@chatbotx.io/integration-messenger"
import { env, isCloud } from "@/env"
import { logger } from "@/lib/log"

export const runtime = "nodejs"

async function resolveCredential(req: Request) {
  if (!isCloud()) {
    return platformCredentialService.findDecryptedPlatform({
      type: "messenger",
    })
  }
  const domain = req.headers.get("x-domain") ?? new URL(req.url).hostname
  if (domain === new URL(env.NEXT_PUBLIC_BUILDER_URL).hostname) {
    return platformCredentialService.findDecryptedPlatform({
      type: "messenger",
    })
  }
  const customDomain = await customDomainService.findActiveByDomain(domain)
  if (!customDomain) {
    return
  }
  const tenant = await tenantService.findById(customDomain.tenantId)
  if (!tenant?.ownerId || tenant.status !== "active") {
    return
  }
  return platformCredentialService.findDecryptedForUser({
    userId: tenant.ownerId,
    type: "messenger",
  })
}

export async function POST(req: Request) {
  let signedRequest: unknown
  try {
    const contentType = req.headers
      .get("content-type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase()
    if (contentType === "application/json") {
      const body: unknown = await req.json()
      signedRequest =
        body && typeof body === "object" && "signed_request" in body
          ? body.signed_request
          : undefined
    } else if (
      contentType === "application/x-www-form-urlencoded" ||
      contentType === "multipart/form-data"
    ) {
      signedRequest = (await req.formData()).get("signed_request")
    }
  } catch {
    return Response.json({ error: "Malformed request body" }, { status: 400 })
  }
  if (typeof signedRequest !== "string" || !signedRequest) {
    return Response.json({ error: "Missing signed_request" }, { status: 400 })
  }
  let credential: Awaited<ReturnType<typeof resolveCredential>>
  try {
    credential = await resolveCredential(req)
  } catch {
    logger.error("Messenger deletion credential resolution failed")
    return Response.json(
      { error: "Messenger is not configured" },
      { status: 500 },
    )
  }
  const appSecret = credential?.config.clientSecret
  if (!appSecret) {
    return Response.json(
      { error: "Messenger app secret is not configured" },
      { status: 500 },
    )
  }
  let payload: ReturnType<typeof parseAndVerifySignedRequest>
  try {
    payload = parseAndVerifySignedRequest(signedRequest, appSecret)
  } catch {
    return Response.json({ error: "Invalid signed_request" }, { status: 400 })
  }
  const confirmationCode = `claro-del-${createHash("sha256").update(signedRequest).digest("hex").slice(0, 24)}`
  const url = new URL("/data-deletion", env.NEXT_PUBLIC_BUILDER_URL)
  url.searchParams.set("code", confirmationCode)
  logger.info(
    { confirmationCode, userId: payload.user_id, issuedAt: payload.issued_at },
    "Messenger data deletion request received; pending support processing",
  )
  return Response.json(
    { url: url.toString(), confirmation_code: confirmationCode },
    { status: 200 },
  )
}
