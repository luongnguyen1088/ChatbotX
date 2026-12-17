"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { useTranslations } from "next-intl"
import { useFormContext } from "react-hook-form"
import { TAG_COLOR_PRESETS } from "../utils/tag-colors"

export function TagColorField() {
  const t = useTranslations("inboxUpgrade")
  const { watch, setValue, register, formState } = useFormContext<{
    color?: string | null
  }>()
  const color = watch("color")
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm">{t("tagColor")}</legend>
      <div className="flex flex-wrap gap-2">
        {TAG_COLOR_PRESETS.map((preset) => (
          <button
            aria-label={t("chooseColor", { color: preset })}
            aria-pressed={color === preset}
            className="size-7 rounded-full border border-black/20 aria-pressed:ring-2 aria-pressed:ring-primary"
            key={preset}
            onClick={() =>
              setValue("color", preset, {
                shouldValidate: true,
                shouldDirty: true,
              })
            }
            style={{ backgroundColor: preset }}
            type="button"
          />
        ))}
        <Button
          onClick={() =>
            setValue("color", null, { shouldValidate: true, shouldDirty: true })
          }
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("automaticColor")}
        </Button>
      </div>
      <Input
        aria-label={t("tagColor")}
        placeholder="#DBEAFE"
        {...register("color", { setValueAs: (value: string) => value || null })}
        value={color ?? ""}
      />
      {formState.errors.color && (
        <p className="text-destructive text-sm">{t("invalidColor")}</p>
      )}
    </fieldset>
  )
}
