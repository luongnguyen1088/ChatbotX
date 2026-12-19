import { savedReplyService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceTokenAuthAPI } from "@/orpc"
import { listSavedReplies } from "../queries"
import {
  createSavedReplyRequest,
  editSavedReplyRequest,
  listSavedReplyResponse,
} from "../schema/mutation"
import { savedReplyResource } from "../schema/resource"

export const savedReplyWorkspaceTokenAPIs = {
  createSavedReplyWorkspaceTokenAPI: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/saved-replies",
      summary: "Create saved reply",
      tags: ["Saved Replies"],
    })
    .input(createSavedReplyRequest)
    .output(savedReplyResource)
    .handler(async ({ input, context }) =>
      savedReplyService.create(context.workspace.id, input),
    ),
  editSavedReplyWorkspaceTokenAPI: workspaceTokenAuthAPI
    .route({
      method: "PATCH",
      path: "/v1/saved-replies/{id}",
      summary: "Edit saved reply",
      tags: ["Saved Replies"],
    })
    .input(editSavedReplyRequest.extend({ id: zodBigintAsString() }))
    .output(savedReplyResource)
    .handler(async ({ input, context }) =>
      savedReplyService.update(context.workspace.id, input.id, input),
    ),

  listSavedRepliesWorkspaceTokenAPI: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/saved-replies",
      summary: "List saved replies",
      tags: ["Saved Replies"],
    })
    .input(z.object({}))
    .output(listSavedReplyResponse)
    .handler(
      async ({ context }) =>
        await listSavedReplies({ workspaceId: context.workspace.id }),
    ),
}

export default savedReplyWorkspaceTokenAPIs
