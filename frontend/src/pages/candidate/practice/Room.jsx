import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { EmptyState, PageState } from "@/components/app/primitives";
import LiveInterviewRoom from "@/pages/candidate/LiveInterviewRoom";
import { mockInterviewApi as api } from "@/api/mockInterviewApi";
import { useRemote } from "@/hooks/useRemote";
import { OPEN } from "./options";

export default function Room() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const id = params.get("s");
  const remote = useRemote((o) => (id ? api.get(id, o) : Promise.resolve(null)), [id]);
  const session = remote.data;

  useEffect(() => {
    if (session && !OPEN.includes(session.status)) navigate(`/candidate/report/${id}`, { replace: true });
  }, [session, id, navigate]);

  const back = <Link to="/candidate/reports" className="btn-secondary">All sessions</Link>;
  if (!id) return <div className="mx-auto max-w-2xl p-5"><EmptyState title="No practice session" message="Start one first." action={<Link to="/candidate/interview/setup" className="btn-primary">New practice</Link>} /></div>;
  if (remote.status === "error" && !session) {
    return <div className="mx-auto max-w-2xl p-5"><PageState kind="error" message={remote.error.status === 404 ? "This practice session was not found." : remote.error.message} onRetry={remote.reload} action={back} /></div>;
  }
  if (!session || !OPEN.includes(session.status)) return <div className="mx-auto max-w-2xl p-5"><PageState title="Loading your session" /></div>;
  return <LiveInterviewRoom practice={{ session, getToken: () => api.liveToken(id), reportPath: `/candidate/report/${id}` }} />;
}
