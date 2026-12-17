type AssigneeConversation = {
  assignedUserId?: string | null
  assignedUser?: { name?: string | null; email?: string | null } | null
}
export function isAssignedToAnotherAgent(
  conversation: AssigneeConversation | null | undefined,
  currentUserId?: string,
) {
  return !!(
    conversation?.assignedUserId &&
    currentUserId &&
    conversation.assignedUserId !== currentUserId
  )
}
export function assigneeDisplayName(
  conversation: AssigneeConversation | null | undefined,
) {
  return (
    conversation?.assignedUser?.name ||
    conversation?.assignedUser?.email ||
    conversation?.assignedUserId ||
    ""
  )
}
