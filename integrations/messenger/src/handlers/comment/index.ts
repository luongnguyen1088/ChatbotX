import {
  type IncomingSourceAttribution,
  safeAttributionUrl,
} from "@chatbotx.io/sdk"
import { getPostAttributionUrl } from "../source-attribution"
import { deleteComment, editComment, hideComment, likeComment } from "./actions"
import { sendComment } from "./outgoing-comment"

export const commentHandlers = {
  sendComment,
  editComment,
  deleteComment,
  likeComment,
  hideComment,
}

export function getCommentSourceAttribution(comment: {
  postId: string
  permalinkUrl?: string
  postUrl?: string
}): IncomingSourceAttribution {
  return {
    channel: "messenger",
    source: "COMMENT",
    type: "POST_COMMENT",
    postId: comment.postId,
    postUrl: getPostAttributionUrl(
      comment.postId,
      safeAttributionUrl(comment.permalinkUrl) ?? comment.postUrl,
    ),
    capturedAt: new Date().toISOString(),
  }
}
