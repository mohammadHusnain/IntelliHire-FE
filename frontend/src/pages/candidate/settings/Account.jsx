import { Link } from "react-router-dom";
import { FactList } from "@/components/app/primitives";
import { useLogout } from "@/hooks/useLogout";
import { formatDate } from "@/lib/candidateStats";
import { useCandidateRecord } from "@/store/candidateStore";
import { Panel } from "@/components/app/SettingsLayout";

export default function Account() {
  const { profile } = useCandidateRecord();
  const logout = useLogout();
  return (
    <Panel title="Account" hint="Your sign-in details. Name, headline, skills, links and CV live on your profile.">
      <FactList items={[
        ["Name", profile.fullName],
        ["Email", profile.email],
        ["Account type", "Candidate"],
        ["Member since", formatDate(profile.joinedAt, { day: "numeric", month: "long", year: "numeric" })],
      ]} />
      <div className="mt-6 flex flex-wrap gap-2">
        <Link to="/candidate/profile" className="btn-secondary">Edit your profile</Link>
        <button type="button" onClick={logout} className="btn-secondary">Log out</button>
      </div>
    </Panel>
  );
}
