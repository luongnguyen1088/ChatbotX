import { getTranslations } from "next-intl/server"
import { LegalPage, LegalSection } from "@/components/legal-page"

export async function generateMetadata() {
  const t = await getTranslations("legalPages.privacy")
  return { title: t("title") }
}

export default async function Page() {
  const t = await getTranslations("legalPages.privacy")
  return (
    <LegalPage intro={t("intro")} title={t("title")}>
      <LegalSection title={t("collectionTitle")}>
        <p>{t("collection")}</p>
      </LegalSection>
      <LegalSection title={t("permissionsTitle")}>
        <p>{t("permissions")}</p>
      </LegalSection>
      <LegalSection title={t("securityTitle")}>
        <p>{t("security")}</p>
      </LegalSection>
      <LegalSection title={t("rightsTitle")}>
        <p>{t("rights")}</p>
      </LegalSection>
    </LegalPage>
  )
}
