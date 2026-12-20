"use server"

import { resolveTenantSettings } from "@chatbotx.io/business"
import { getPublicFileUrl } from "@chatbotx.io/business/utils"
import { uploadMultipleFiles } from "@chatbotx.io/filesystem"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { getCurrentMemberInboxScope } from "@/features/conversations/queries/member-inbox-scope"
import { workspaceActionClient } from "@/lib/safe-action"

export const uploadMediaImageAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(
    z.object({
      file: z
        .file()
        .max(5 * 1024 * 1024)
        .refine((file) => file.type.startsWith("image/")),
    }),
  )
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await getCurrentMemberInboxScope(workspaceId)
    const { storageUrl } = await resolveTenantSettings({ workspaceId })
    const [file] = await uploadMultipleFiles(
      [parsedInput.file],
      `public/space/${workspaceId}/media-library`,
    )
    return { url: getPublicFileUrl(file.originPath, storageUrl) }
  })
