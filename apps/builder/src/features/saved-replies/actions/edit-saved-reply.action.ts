"use server"

import { savedReplyService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { editSavedReplyRequest } from "../schema/mutation"

export const editSavedReplyAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .inputSchema(editSavedReplyRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId, id], parsedInput }) =>
    savedReplyService.update(workspaceId, id, parsedInput),
  )
