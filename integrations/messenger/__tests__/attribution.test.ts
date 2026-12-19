import { type Context, safeAttributionUrl } from "@chatbotx.io/sdk"
import { describe, expect, test } from "vitest"
import { getCommentSourceAttribution } from "../src/handlers/comment"
import { receiveMessage } from "../src/handlers/message/incomming-message"
import { getReferralAttribution } from "../src/handlers/source-attribution"
import { type MessengerAuthValue, messengerReferralSchema } from "../src/schema"

const ctx = {
  auth: { metadata: { pageId: "page" } },
} as Context<MessengerAuthValue>
const referral = {
  source: "ADS",
  type: "OPEN_THREAD",
  ref: "campaign",
  ad_id: "ad1",
  source_id: "src",
  ctwa_clid: "click",
  ads_context_data: {
    ad_title: "Sale",
    post_id: "page_123",
    product_id: "sku",
    photo_url: "https://example.com/p.jpg",
    video_url: "http://example.com/v.mp4",
    future_field: true,
  },
}

describe("Messenger attribution", () => {
  test.each([
    false,
    true,
  ])("maps referral and ads context (postback=%s)", async (postback) => {
    const result = await receiveMessage({
      ctx,
      data: {
        integrationType: "messenger",
        integrationIdentifier: "page",
        payload: {
          object: "page",
          entry: [
            {
              id: "page",
              time: 1,
              messaging: [
                {
                  sender: { id: "customer" },
                  recipient: { id: "page" },
                  ...(postback
                    ? { postback: { payload: "start", referral } }
                    : { message: { mid: "msg", text: "Hi" }, referral }),
                },
              ],
            },
          ],
        },
      },
    })
    expect(result?.sourceAttribution).toMatchObject({
      channel: "messenger",
      source: "ADS",
      type: "OPEN_THREAD",
      ref: "campaign",
      adId: "ad1",
      adTitle: "Sale",
      postId: "page_123",
      productId: "sku",
      postUrl: "https://www.facebook.com/page_123",
      sourceId: "src",
      ctwaClid: "click",
      photoUrl: "https://example.com/p.jpg",
      videoUrl: "http://example.com/v.mp4",
    })
    expect(result?.ref).toBe("campaign")
  })
  test("accepts future optional Meta fields and missing attribution", () => {
    expect(
      messengerReferralSchema.parse({ ...referral, future: true }),
    ).toHaveProperty("future", true)
    expect(getReferralAttribution()).toBeUndefined()
  })
  test.each([
    "javascript:alert(1)",
    "data:text/html,test",
    "ftp://example.com",
    "https://user:pass@example.com",
    "/relative",
  ])("rejects unsafe URL %s", (url) => {
    expect(safeAttributionUrl(url)).toBeUndefined()
    const result = getReferralAttribution({
      post_id: "unsafe/id",
      post_url: url,
      ads_context_data: { photo_url: url, video_url: url },
    })
    expect(result?.postUrl).toBeUndefined()
    expect(result?.photoUrl).toBeUndefined()
    expect(result?.videoUrl).toBeUndefined()
  })
  test("extracts comment post ID and safe permalink or fallback URL", () => {
    expect(
      getCommentSourceAttribution({
        postId: "page_1",
        permalinkUrl: "https://facebook.com/post/1",
      }),
    ).toMatchObject({
      channel: "messenger",
      source: "COMMENT",
      type: "POST_COMMENT",
      postId: "page_1",
      postUrl: "https://facebook.com/post/1",
    })
    expect(
      getCommentSourceAttribution({
        postId: "page_1",
        postUrl: "javascript:alert(1)",
      }).postUrl,
    ).toBe("https://www.facebook.com/page_1")
    expect(
      getCommentSourceAttribution({ postId: "../bad" }).postUrl,
    ).toBeUndefined()
  })
})
