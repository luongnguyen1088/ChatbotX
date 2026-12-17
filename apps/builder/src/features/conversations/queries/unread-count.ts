/** Bounded by the existing last-message lookup (10); no extra per-row queries. */
export function getUnreadCount(
  conversation: {
    agentLastReadAt: Date | string | null
    contactRepliedAt: Date | string | null
  },
  messages: { messageType: string; createdAt: Date | string }[],
) {
  const readAt = conversation.agentLastReadAt
    ? new Date(conversation.agentLastReadAt).getTime()
    : 0
  const count = messages.filter(
    (message) =>
      message.messageType === "incoming" &&
      new Date(message.createdAt).getTime() > readAt,
  ).length
  const hasIncoming =
    conversation.contactRepliedAt &&
    new Date(conversation.contactRepliedAt).getTime() > readAt
  return Math.min(10, Math.max(count, hasIncoming ? 1 : 0))
}
