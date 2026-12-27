import { Loader2 } from "lucide-react";
import { Notice } from "@/components/app/primitives";
import InterviewDetail from "@/components/company/InterviewDetail";
import { interviewsApi } from "@/api/interviewsApi";
import { useRemote } from "@/hooks/useRemote";

/** One interview, asked from the server when it is opened. `status` is the one in the list: when it changes, the interview is read again. */
export default function InterviewSession({ id, status }) {
  const remote = useRemote((o) => interviewsApi.get(id, o), [id, status]);
  if (remote.status === "error") return <Notice tone="danger" onRetry={remote.reload}>{remote.error.message}</Notice>;
  if (remote.data) return <InterviewDetail value={remote.data} />;
  return <p role="status" className="flex items-center gap-2 text-[14px] text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Loading the interview</p>;
}
