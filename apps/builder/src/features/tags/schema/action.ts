import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { tagResource } from "./resource"

const tagColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullish()

export const createTagRequest = z.object({
  name: z.string().trim().min(1).max(255),
  color: tagColor,
  folderId: zodBigintAsString().nullish(),
})
export type CreateTagRequest = z.input<typeof createTagRequest>

export const createTagResponse = z.object({
  data: tagResource,
})
export type CreateTagResponse = z.infer<typeof createTagResponse>

export const updateTagSchema = z.object({
  name: z.string().trim().min(1).max(255),
  color: tagColor,
})
export type UpdateTagSchema = z.input<typeof updateTagSchema>
