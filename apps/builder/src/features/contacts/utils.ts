import { useTenantSettings } from "@/features/tenant"
import type { ContactResource } from "./schemas/resource"

export function useAvatarUrl(
  contact?: ContactResource | null,
): string | undefined {
  const { storageUrl } = useTenantSettings()
  if (!contact) {
    return
  }

  return contact.avatar
    ? new URL(contact.avatar, storageUrl).toString()
    : undefined
}

const nameWhitespace = /\s+/g

export function getContactInitials(
  contact?:
    | {
        firstName?: string | null
        lastName?: string | null
        fullName?: string | null
      }
    | string
    | null,
): string {
  const name = (
    typeof contact === "string"
      ? contact
      : contact?.fullName?.trim() ||
        [contact?.firstName, contact?.lastName].filter(Boolean).join(" ")
  ).trim()
  if (!name) {
    return "?"
  }
  const words = name.split(nameWhitespace)
  return (
    words.length > 1
      ? `${Array.from(words[0] ?? "")[0] ?? ""}${Array.from(words.at(-1) ?? "")[0] ?? ""}`
      : Array.from(name).slice(0, 2).join("")
  ).toUpperCase()
}

const avatarColors = [
  "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
] as const

export function getContactAvatarColor(seed?: string | null): string {
  const normalized = seed
    ?.normalize("NFC")
    .trim()
    .replace(nameWhitespace, " ")
    .toLowerCase()
  if (!normalized) {
    return "bg-muted text-muted-foreground"
  }
  let hash = 0
  for (const character of normalized) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 4_294_967_296
  }
  return (
    avatarColors[hash % avatarColors.length] ?? "bg-muted text-muted-foreground"
  )
}
