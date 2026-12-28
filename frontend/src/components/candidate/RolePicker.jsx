import Select from "@/components/shared/pick/Select";
import { ROLE_CATEGORIES } from "@/data/rolesData";

const ROLES = ROLE_CATEGORIES.flatMap((c) => c.roles.map((role) => ({ value: role, label: role, group: c.category })));

/** One role of the shared catalogue, by group, with a search. */
export default function RolePicker({ value, onChange, placeholder = "Search or select a role", invalid = false, id, label }) {
  return <Select id={id} label={label} value={value} onChange={onChange} options={ROLES} placeholder={placeholder} searchLabel="Search roles" invalid={invalid} />;
}
