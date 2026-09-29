import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { Calendar, CheckCircle2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { headroomApi } from "@/lib/headroom-api";

export default function Reviewer() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const url = new URL(window.location.href);
    const queryCode = url.searchParams.get("code");
    if (url.searchParams.has("code") || url.searchParams.has("review")) {
      url.searchParams.delete("code");
      url.searchParams.delete("review");
      window.history.replaceState({}, "", url.toString());
    }
    if (queryCode) setCode(queryCode);
  }, []);

  const enter = async () => {
    if (busy) return;
    const value = code.trim();
    if (!value) {
      setError("Enter the reviewer access code.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: sessionError } = await headroomApi.emailAuth.reviewerSession(value);
      if (sessionError) throw sessionError;
      const { data: { session }, error: authError } = await headroomApi.auth.getSession();
      if (authError || !session?.user) throw authError ?? new Error("The reviewer session could not be confirmed.");
      setCode("");
      navigate("/dashboard/calendar", { replace: true });
    } catch (sessionError) {
      setError(sessionError instanceof Error ? sessionError.message : "Reviewer access was rejected.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-lg space-y-6">
        <div className="space-y-2 text-center">
          <p className="text-xs uppercase tracking-widest text-primary font-semibold">App review access</p>
          <h1 className="text-2xl font-bold text-foreground">Headroom — reviewer entry</h1>
          <p className="text-sm text-muted-foreground">
            Exchange the reviewer access code for a secure session to explore the calendar experience.
          </p>
        </div>
        <ol className="space-y-3 text-sm text-foreground">
          {[
            "Enter the reviewer access code below.",
            "On the calendar screen, click Connect Google Calendar.",
            "Sign in with any Google account and approve the read-only calendar consent screen.",
            "You return to Headroom; your events are scored for cognitive load and burnout risk.",
          ].map((step, index) => (
            <li key={index} className="flex gap-3 rounded-xl border border-border bg-card/40 p-3">
              <span className="w-6 h-6 shrink-0 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="space-y-3">
          <Input
            value={code}
            onChange={(event) => { setCode(event.target.value); setError(""); }}
            onKeyDown={(event) => { if (event.key === "Enter") void enter(); }}
            type="password"
            autoComplete="off"
            aria-label="Reviewer access code"
            placeholder="Reviewer access code"
            className="h-12 text-center rounded-xl"
          />
          {error && <p role="alert" className="text-sm text-destructive text-center">{error}</p>}
          <button
            onClick={() => void enter()}
            disabled={busy}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
            {busy ? "Checking access…" : "Enter review mode"}
          </button>
        </div>
        <p className="text-xs text-muted-foreground flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
          Headroom requests <strong>calendar.readonly</strong> only. Event data is used solely to compute your cognitive load scores and is never used to train AI models.
        </p>
      </div>
    </div>
  );
}