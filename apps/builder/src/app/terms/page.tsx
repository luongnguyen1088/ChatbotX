import { getTranslations } from "next-intl/server"
import { LegalPage, LegalSection } from "@/components/legal-page"

export async function generateMetadata() {
  const t = await getTranslations("legalPages.terms")
  return { title: t("title") }
}

export default async function Page() {
  const t = await getTranslations("legalPages.terms")
  return (
    <LegalPage intro={t("intro")} title={t("title")}>
      <LegalSection title={t("serviceTitle")}>
        <p>{t("service")}</p>
      </LegalSection>
      <LegalSection title={t("useTitle")}>
        <p>{t("use")}</p>
      </LegalSection>
      <LegalSection title={t("dataTitle")}>
        <p>{t("data")}</p>
      </LegalSection>
      <LegalSection title={t("availabilityTitle")}>
        <p>{t("availability")}</p>
      </LegalSection>
      <LegalSection title={t("contactTitle")}>
        <p>{t("contact")}</p>
      </LegalSection>
    </LegalPage>
  )
}
