import { getTranslations } from "next-intl/server"
import { LegalPage, LegalSection } from "@/components/legal-page"

export async function generateMetadata() {
  const t = await getTranslations("legalPages.deletion")
  return { title: t("title") }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>
}) {
  const { code } = await searchParams
  const t = await getTranslations("legalPages.deletion")
  return (
    <LegalPage intro={t("intro")} title={t("title")}>
      {typeof code === "string" && code && (
        <div
          className="break-words rounded-md border border-border bg-background p-5"
          role="status"
        >
          <h2 className="font-semibold">{t("statusTitle")}</h2>
          <p className="mt-2 leading-7">{t("status", { code })}</p>
        </div>
      )}
      <LegalSection title={t("stepsTitle")}>
        <ol className="list-decimal space-y-4 pl-5">
          <li>{t("step1")}</li>
          <li>{t("step2")}</li>
          <li>{t("step3")}</li>
          <li>{t("step4")}</li>
        </ol>
      </LegalSection>
    </LegalPage>
  )
}
