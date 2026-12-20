"use client"

import { useTranslations } from "next-intl"
import { useContext, useSyncExternalStore } from "react"
import { useFormContext, useWatch } from "react-hook-form"
import { InboxStoreContext } from "@/features/inboxes/provider/inbox-store-context"
import type { InviteWorkspaceMemberRequest } from "../schema/mutation"

const emptyInboxes: { id: string; name: string }[] = []
const noopSubscribe = () => () => undefined
export function InboxPermissionFields() {
  const t = useTranslations("inboxWave3a")
  const { control, setValue } = useFormContext<InviteWorkspaceMemberRequest>()
  const ids = useWatch({ control, name: "permissions.allowedInboxIds" })
  const store = useContext(InboxStoreContext)
  const inboxes = useSyncExternalStore(
    store?.subscribe ?? noopSubscribe,
    () => store?.getState().inboxes ?? emptyInboxes,
    () => emptyInboxes,
  )
  return (
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-slate-200 p-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          aria-checked={ids != null}
          checked={ids != null}
          onChange={(event) =>
            setValue(
              "permissions.allowedInboxIds",
              event.target.checked ? [] : null,
              { shouldValidate: true, shouldDirty: true },
            )
          }
          role="switch"
          type="checkbox"
        />
        {t("restrictInboxes")}
      </label>
      <p className="text-slate-600 text-xs">{t("restrictInboxesHelp")}</p>
      {ids != null && (
        <div className="max-h-40 space-y-2 overflow-y-auto">
          {inboxes.length === 0 && (
            <p className="text-slate-600 text-xs">{t("noInboxes")}</p>
          )}
          {inboxes.map((inbox) => (
            <label
              className="flex min-w-0 items-center gap-2 text-sm"
              key={inbox.id}
            >
              <input
                checked={ids.includes(inbox.id)}
                onChange={(event) =>
                  setValue(
                    "permissions.allowedInboxIds",
                    event.target.checked
                      ? [...ids, inbox.id]
                      : ids.filter((id) => id !== inbox.id),
                    { shouldValidate: true, shouldDirty: true },
                  )
                }
                type="checkbox"
              />
              <span className="truncate">{inbox.name}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  )
}
