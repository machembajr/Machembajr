import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

export const LOCALES = ["sw", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export default getRequestConfig(async () => {
  const store = await cookies();
  const locale: Locale = store.get("locale")?.value === "en" ? "en" : "sw";
  return {
    locale,
    timeZone: "Africa/Dar_es_Salaam",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
