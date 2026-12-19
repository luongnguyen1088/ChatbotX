"use server"

import { resolveTenantSettings } from "@chatbotx.io/business"
import { getPublicFileUrl } from "@chatbotx.io/business/utils"
import { uploadMultipleFiles } from "@chatbotx.io/filesystem"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceActionClient } from "@/lib/safe-action"

export const uploadSavedReplyAttachmentsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      files: z
        .array(
          z
            .file()
            .max(5_000_000)
            .mime(["image/png", "image/jpeg", "image/gif", "image/webp"]),
        )
        .min(1)
        .max(6),
    }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    const { storageUrl } = await resolveTenantSettings({ workspaceId })
    const files = await uploadMultipleFiles(
      parsedInput.files,
      `public/space/${workspaceId}/saved-replies`,
    )
    return files.map((file) => ({
      path: file.originPath,
      url: getPublicFileUrl(file.originPath, storageUrl),
      mimeType: file.mimeType,
      name: file.name,
    }))
  })
