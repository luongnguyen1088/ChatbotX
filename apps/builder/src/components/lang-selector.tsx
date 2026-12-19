"use client"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import type React from "react"
import { useTransition } from "react"
import { isSupportedLocale } from "@/i18n/config"
import { setUserLocale } from "@/lib/locale"

export const LangSelector: React.FC = () => {
  const locale = useLocale()
  const router = useRouter()
  const [, startTransition] = useTransition()
  const t = useTranslations()

  function onChangeLocale(value: string) {
    if (!isSupportedLocale(value)) {
      return
    }
    startTransition(async () => {
      await setUserLocale(value)
      router.refresh()
    })
  }

  return (
    <Select onValueChange={onChangeLocale} value={locale}>
      <SelectTrigger className="w-[180px]">
        <SelectValue placeholder={t("fields.language.placeholder")} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="vi">{t("fields.language.vietnamese")}</SelectItem>
        <SelectItem value="en">{t("fields.language.english")}</SelectItem>
      </SelectContent>
    </Select>
  )
}
