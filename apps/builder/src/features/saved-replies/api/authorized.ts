import { savedReplyService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceAuthorizedMidddleware } from "@/middlewares/auth"
import { authorizedAPI } from "@/orpc"
import { listSavedReplies } from "../queries"
import {
  createSavedReplyRequest,
  editSavedReplyRequest,
  listSavedRepliesRequest,
  listSavedReplyResponse,
} from "../schema/mutation"
import { savedReplyResource } from "../schema/resource"

export const savedRepliesAuthorizedAPI = {
  createSavedReplyAuthorizedAPI: authorizedAPI
    .route({
      method: "POST",
      path: "/workspaces/{workspaceId}/saved-replies",
      summary: "Create saved reply",
      tags: ["Saved Replies"],
    })
    .input(createSavedReplyRequest.extend({ workspaceId: zodBigintAsString() }))
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(savedReplyResource)
    .handler(async ({ input }) =>
      savedReplyService.create(input.workspaceId, input),
    ),
  editSavedReplyAuthorizedAPI: authorizedAPI
    .route({
      method: "PATCH",
      path: "/workspaces/{workspaceId}/saved-replies/{id}",
      summary: "Edit saved reply",
      tags: ["Saved Replies"],
    })
    .input(
      editSavedReplyRequest.extend({
        workspaceId: zodBigintAsString(),
        id: zodBigintAsString(),
      }),
    )
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(savedReplyResource)
    .handler(async ({ input }) =>
      savedReplyService.update(input.workspaceId, input.id, input),
    ),

  listSavedRepliesAuthorizedAPI: authorizedAPI
    .route({
      method: "GET",
      path: "/workspaces/{workspaceId}/saved-replies",
      summary: "List saved replies",
      tags: ["Saved Replies"],
    })
    .input(listSavedRepliesRequest)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .output(listSavedReplyResponse)
    .handler(
      async ({ input }) =>
        await listSavedReplies({ workspaceId: input.workspaceId }),
    ),
}
