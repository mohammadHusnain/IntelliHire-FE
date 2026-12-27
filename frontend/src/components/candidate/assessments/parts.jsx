import { Badge } from "@/components/app/primitives";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/assessments";

export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || "neutral"}>{STATUS_LABEL[status] || status}</Badge>;
