// The company profile as a form: the choices and limits its two screens (Settings and the first set-up) share.
import { USE_MOCK_API } from "@/config/env";
import { COMPANY_SIZES, DESCRIPTION_MAX } from "@/lib/companyMap";

export const INDUSTRIES = ["Technology", "Finance", "Healthcare", "Education", "Retail", "Manufacturing", "Consulting", "Media", "Real Estate", "Non-profit", "Other"];
export const SIZES = USE_MOCK_API ? ["1–10 employees", "11–50 employees", "51–200 employees", "201–500 employees", "500+ employees"].map((v) => ({ value: v, label: v })) : COMPANY_SIZES;
export const ABOUT_MAX = USE_MOCK_API ? 500 : DESCRIPTION_MAX;
export const isWebsite = (value) => /^https?:\/\/\S+\.\S+/.test(value);
