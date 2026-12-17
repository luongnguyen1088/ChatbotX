"use client"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@chatbotx.io/ui/components/ui/alert-dialog"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { assigneeDisplayName, isAssignedToAnotherAgent } from "./utils/assignee"

type Conversation = Parameters<typeof isAssignedToAnotherAgent>[0] & {
  id: string
}
export function useAssignmentCollision(
  conversation: Conversation | null | undefined,
  currentUserId: string | undefined,
  action: "send" | "order",
) {
  const t = useTranslations("inboxUpgrade")
  const confirmed = useRef(new Set<string>())
  const [pending, setPending] = useState<{
    key: string
    run: () => void
  } | null>(null)
  const collision = isAssignedToAnotherAgent(conversation, currentUserId)
  const key = `${conversation?.id}:${conversation?.assignedUserId}`
  function guard(run: () => void) {
    if (collision && !confirmed.current.has(key)) {
      setPending({ key, run })
    } else {
      run()
    }
  }
  const warning = t("assignmentWarning", {
    name: assigneeDisplayName(conversation),
  })
  const banner = (
    <>
      {collision && (
        <p
          className="mx-2 mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-amber-900 text-sm"
          role="status"
        >
          {warning}
        </p>
      )}
      <AlertDialog
        onOpenChange={(open) => {
          if (!open) {
            setPending(null)
          }
        }}
        open={!!pending && pending.key === key}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("collisionTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{warning}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("collisionCancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending?.key === key) {
                  confirmed.current.add(key)
                  pending.run()
                }
                setPending(null)
              }}
            >
              {t(action === "send" ? "sendAnyway" : "createAnyway")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
  return { guard, banner }
}
