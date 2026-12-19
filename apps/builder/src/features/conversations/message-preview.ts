type PreviewMessage = {
  text?: string | null
  type?: string
  contentType?: string
  contentAttributes?: unknown
  attachments?: unknown
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {}
}
export function isInternalNote(message?: {
  contentAttributes?: unknown
}): boolean {
  return !!record(message?.contentAttributes).internalNote
}
export function messagePreview(
  message: PreviewMessage | undefined,
  t: (key: string) => string,
): string {
  if (message?.text?.trim()) {
    return message.text.trim()
  }
  if (isInternalNote(message)) {
    return t("previewNote")
  }
  if (message?.type === "comment") {
    return t("previewComment")
  }
  const attributes = record(message?.contentAttributes)
  const attachments = message?.attachments ?? attributes.attachments
  const attachment = Array.isArray(attachments) ? record(attachments[0]) : {}
  const type = String(
    attachment.fileType ?? attachment.mimeType ?? message?.contentType ?? "",
  )
  if (type.startsWith("image")) {
    return t("previewImage")
  }
  if (type.startsWith("video")) {
    return t("previewVideo")
  }
  if (type.startsWith("audio")) {
    return t("previewAudio")
  }
  return type === "file" ||
    (Array.isArray(attachments) && attachments.length > 0)
    ? t("previewFile")
    : ""
}
