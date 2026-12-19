import {
  type IncomingSourceAttribution,
  safeAttributionUrl,
} from "@chatbotx.io/sdk"
import type { MessengerReferral } from "../schema"

const SAFE_POST_ID = /^[A-Za-z0-9_]+$/

export function getPostAttributionUrl(postId?: string, url?: string) {
  return (
    safeAttributionUrl(url) ??
    (postId && SAFE_POST_ID.test(postId)
      ? `https://www.facebook.com/${postId}`
      : undefined)
  )
}

export function getReferralAttribution(
  referral?: MessengerReferral,
): IncomingSourceAttribution | undefined {
  if (!referral) {
    return
  }
  const ads = referral.ads_context_data
  const postId = ads?.post_id ?? referral.post_id
  return {
    channel: "messenger",
    source: referral.source,
    type: referral.type,
    ref: referral.ref,
    adId: referral.ad_id,
    adTitle: ads?.ad_title,
    sourceId: referral.source_id,
    ctwaClid: referral.ctwa_clid,
    productId: ads?.product_id,
    postId,
    postUrl: getPostAttributionUrl(postId, ads?.post_url ?? referral.post_url),
    photoUrl: safeAttributionUrl(ads?.photo_url),
    videoUrl: safeAttributionUrl(ads?.video_url),
    capturedAt: new Date().toISOString(),
  }
}
