"use client"

import { createContext, type ReactNode, useContext } from "react"

export type MemberPermissions = {
  fullAccess: boolean
  allowedInboxIds: string[] | null
  onlyAssignedContacts: boolean
}
export const MemberPermissionsContext = createContext<MemberPermissions | null>(
  null,
)
export const useMemberPermissions = () => useContext(MemberPermissionsContext)

export function MemberPermissionsProvider({
  value,
  children,
}: {
  value: MemberPermissions
  children: ReactNode
}) {
  return (
    <MemberPermissionsContext value={value}>
      {children}
    </MemberPermissionsContext>
  )
}
