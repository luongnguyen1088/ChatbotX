import { getRequestConfig } from "next-intl/server"
import { getUserLocale } from "@/lib/locale"
import enMessages from "../../messages/en.json"
import viMessages from "../../messages/vi.json"

const messagesByLocale = { en: enMessages, vi: viMessages }

export default getRequestConfig(async () => {
  const locale = await getUserLocale()

  return {
    locale,
    messages: messagesByLocale[locale],
  }
})
