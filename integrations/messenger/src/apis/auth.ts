import { createHmac, timingSafeEqual } from "node:crypto"
import { DEFAULT_API_VERSION } from "../constants"
import { rescue } from "../exception"
import { facebookGraphClient } from "../lib/http-client"
import type { FacebookPage } from "../schema"

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

const FACEBOOK_OAUTH_BASE = "https://www.facebook.com"

const MESSENGER_SCOPES = [
  "public_profile",
  "email",
  "pages_messaging",
  "pages_manage_metadata",
  "pages_show_list",
  "pages_read_engagement",
]

export interface MetaSignedRequest {
  algorithm: string
  issued_at?: number
  user_id?: string
  [key: string]: unknown
}

export function parseAndVerifySignedRequest(
  signedRequest: string,
  appSecret: string,
): MetaSignedRequest {
  const parts = signedRequest.split(".")
  const [signature, payload] = parts
  if (
    !appSecret ||
    parts.length !== 2 ||
    !signature ||
    !payload ||
    !BASE64URL_PATTERN.test(signature) ||
    !BASE64URL_PATTERN.test(payload)
  ) {
    throw new Error("Malformed signed request")
  }
  const actual = Buffer.from(signature, "base64url")
  const expected = createHmac("sha256", appSecret).update(payload).digest()
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error("Invalid signed request signature")
  }
  const data: unknown = JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  )
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    !("algorithm" in data) ||
    data.algorithm !== "HMAC-SHA256" ||
    ("user_id" in data && typeof data.user_id !== "string") ||
    ("issued_at" in data &&
      (typeof data.issued_at !== "number" || !Number.isFinite(data.issued_at)))
  ) {
    throw new Error("Invalid signed request payload or algorithm")
  }
  return data as MetaSignedRequest
}

export function generateAuthUrl({
  clientId,
  version = DEFAULT_API_VERSION,
  redirectUrl,
  stateParams,
}: {
  clientId: string
  version?: string
  redirectUrl: string
  stateParams?: Record<string, unknown>
}): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUrl,
    scope: MESSENGER_SCOPES.join(","),
    response_type: "code",
    state: Buffer.from(JSON.stringify(stateParams ?? {})).toString("base64"),
  })
  return `${FACEBOOK_OAUTH_BASE}/${version}/dialog/oauth?${params.toString()}`
}

export function exchangeCodeForToken(
  settings: { clientId: string; clientSecret: string; version?: string },
  code: string,
  redirectUrl: string,
): Promise<string> {
  const { version = DEFAULT_API_VERSION } = settings
  const endpoint = `${version}/oauth/access_token`

  return rescue(endpoint, async () => {
    const res: { access_token: string } = await facebookGraphClient.get(
      endpoint,
      {
        searchParams: {
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: redirectUrl,
          code,
        },
      },
    )
    return res.access_token
  })
}

export function getUserPages(
  userAccessToken: string,
  version: string = DEFAULT_API_VERSION,
): Promise<FacebookPage[]> {
  const endpoint = `${version}/me/accounts`

  return rescue(endpoint, async () => {
    const res: { data: FacebookPage[] } = await facebookGraphClient.get(
      endpoint,
      {
        searchParams: {
          fields: "id,name,access_token,category,tasks",
          access_token: userAccessToken,
        },
      },
    )
    return res.data
  })
}
