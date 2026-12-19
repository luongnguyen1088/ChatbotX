import { lookup } from "node:dns/promises"
import http from "node:http"
import https from "node:https"
import { isIP } from "node:net"
import {
  getImageDimensions,
  uploadMultipleFiles,
} from "@chatbotx.io/filesystem"

const MAX_IMAGE_SIZE = 5_000_000
const PRIVATE_DOMAIN_PATTERN =
  /(?:^|\.)(?:localhost|local|internal|test|invalid|home|lan)$/
const GLOBAL_IPV6_PATTERN = /^[23][0-9a-f]{3}:/i
const TRANSITION_IPV6_PATTERN = /^200[12]:/i
const DOCUMENTATION_IPV6_PATTERN = /^2001:db8:/i

export function isPublicImageUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port
    ) {
      return false
    }
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase()
    if (isIP(host)) {
      return isPublicAddress(host)
    }
    return host.includes(".") && !PRIVATE_DOMAIN_PATTERN.test(host)
  } catch {
    return false
  }
}

function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number)
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && [0, 168].includes(b)) ||
      (a === 198 && [18, 19, 51].includes(b)) ||
      (a === 203 && b === 0)
    )
  }
  // Only global unicast IPv6; exclude mapped, local, multicast and transition ranges.
  return (
    GLOBAL_IPV6_PATTERN.test(address) &&
    !TRANSITION_IPV6_PATTERN.test(address) &&
    !DOCUMENTATION_IPV6_PATTERN.test(address)
  )
}

async function downloadImage(
  url: URL,
): Promise<{ bytes: Buffer; mimeType: string }> {
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const addresses = await lookup(host, { all: true })
  if (
    !addresses.length ||
    addresses.some(({ address }) => !isPublicAddress(address))
  ) {
    throw new Error("Image host must resolve to public addresses")
  }
  const pinned = addresses[0]
  return new Promise((resolve, reject) => {
    // Pin the validated DNS result to avoid a second lookup / DNS rebinding.
    const request = (url.protocol === "https:" ? https : http).get(
      url,
      {
        lookup: (_hostname, options, callback) => {
          if (options.all) {
            callback(null, [pinned])
          } else {
            callback(null, pinned.address, pinned.family)
          }
        },
        agent: false,
      },
      (response) => {
        const mimeType = (response.headers["content-type"] ?? "")
          .split(";")[0]
          .trim()
          .toLowerCase()
        if (
          response.statusCode !== 200 ||
          !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(
            mimeType,
          ) ||
          Number(response.headers["content-length"] ?? 0) > MAX_IMAGE_SIZE
        ) {
          response.destroy()
          reject(
            new Error(
              "Expected a public image of at most 5MB; redirects are rejected",
            ),
          )
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        response.on("data", (chunk: Buffer) => {
          size += chunk.length
          if (size > MAX_IMAGE_SIZE) {
            response.destroy(new Error("Image exceeds 5MB"))
            return
          }
          chunks.push(chunk)
        })
        response.on("error", reject)
        response.on("end", () =>
          resolve({ bytes: Buffer.concat(chunks), mimeType }),
        )
      },
    )
    request.on("error", reject)
    const deadline = setTimeout(
      () => request.destroy(new Error("Image download timed out")),
      15_000,
    )
    request.on("close", () => clearTimeout(deadline))
  })
}

export async function uploadExternalInboxImages(
  attachments: { url: string; name?: string }[],
  prefix: string,
) {
  const files: File[] = []
  for (const attachment of attachments) {
    if (!isPublicImageUrl(attachment.url)) {
      throw new Error("Invalid external image URL")
    }
    const { bytes, mimeType } = await downloadImage(new URL(attachment.url))
    const dimensions = await getImageDimensions(mimeType, bytes)
    if (dimensions.fileType !== "image") {
      throw new Error("Invalid image bytes")
    }
    files.push(
      new File([new Uint8Array(bytes)], attachment.name ?? "image", {
        type: mimeType,
      }),
    )
  }
  return uploadMultipleFiles(files, prefix)
}
