"use server"

import { cookies } from "next/headers"
import { defaultLocale, isSupportedLocale, type Locale } from "@/i18n/config"

// In this example the locale is read from a cookie. You could alternatively
// also read it from a database, backend service, or any other source.
const COOKIE_NAME = "NEXT_LOCALE"

export async function getUserLocale() {
  const locale = (await cookies()).get(COOKIE_NAME)?.value
  return isSupportedLocale(locale) ? locale : defaultLocale
}

export async function setUserLocale(locale: Locale) {
  if (!isSupportedLocale(locale)) {
    return
  }
  ;(await cookies()).set(COOKIE_NAME, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  })
}
