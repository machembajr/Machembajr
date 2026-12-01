export const KIND_ORDER = [
  "key_date", "bid_security", "crb_registration", "eligibility", "experience", "turnover", "credit",
  "staff", "equipment", "document", "other",
] as const;

export const APPROVED_STATUSES = ["approved", "edited", "added_by_expert"] as const;

export type TenderRow = {
  id: string; ref_no: string | null; title: string; sector: string | null; region: string | null;
  works_category: string | null; crb_category_required: string | null; crb_class_required: number | null;
  estimated_value_tzs: number | null; closing_at: string | null; status: string; is_sample: boolean;
  jv_allowed: string; bid_security_type: string; bid_security_amount_tzs: number | null;
  site_visit_at: string | null; site_visit_mandatory: string; clarification_deadline: string | null;
  reserved_for_special_groups: string; procurement_method: string | null; source: string; source_url: string | null;
  bid_validity_days: number | null; published_on_source_at: string | null; requirements_changed_at: string | null;
  buyers: { id: string; name: string; type: string } | null;
};

export const TENDER_COLUMNS =
  "id,ref_no,title,sector,region,works_category,crb_category_required,crb_class_required,estimated_value_tzs,closing_at,status,is_sample,jv_allowed,bid_security_type,bid_security_amount_tzs,site_visit_at,site_visit_mandatory,clarification_deadline,reserved_for_special_groups,procurement_method,source,source_url,bid_validity_days,published_on_source_at,requirements_changed_at,buyers(id,name,type)";
