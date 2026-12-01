import { getTranslations } from "next-intl/server";
import { Badge } from "./ui";

export async function SampleBadge({ show = true }: { show?: boolean | null }) {
  if (!show) return null;
  const t = await getTranslations("common");
  return <Badge tone="sample" className="uppercase">{t("sample")}</Badge>;
}
