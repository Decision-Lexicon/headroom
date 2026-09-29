import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@/lib/router-compat";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2, Send, Sparkles } from "lucide-react";
import { headroomApi } from "@/lib/headroom-api";
import { withTimezone } from "@/lib/reviewAccess";
import { useCoachChat, type CoachMessage as Msg } from "@/hooks/useCoachChat";
import { parseToolCalls, ReportCard } from "@/components/dashboard/CoachReportCard";
import { toast } from "sonner";
import ProfileBadge from "@/components/auth/ProfileBadge";
import coachAvatar from "@/assets/coach-avatar.jpg";

interface Suggestion { event_id: string; action: string; title: string; rationale: string }

export default function CoachPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [needsProfile, setNeedsProfile] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [archetypeName, setArchetypeName] = useState("");
  const { messages, loadHistory, input, setInput, sending, pending, retryError, send, retry } = useCoachChat(email);
  const [loading, setLoading] = useState(true);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await headroomApi.auth.getSession();
      const e = session?.user?.email ?? null;
      if (!e) { navigate("/login", { replace: true }); return; }
      setEmail(e);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!email) return;
    let active = true;
    (async () => {
      const { data, error } = await headroomApi.functions.invoke("get-coach-data", { body: withTimezone({ email }) });
      if (!active) return;
      if (error) {
        if ((error as { context?: { status?: number } }).context?.status === 402) {
          toast.error("Subscription required.");
          navigate("/dashboard");
          return;
        }
        setLoadError(true);
        setLoading(false);
        return;
      }
      if (!data?.profile?.archetype_name) {
        setNeedsProfile(true);
        setLoading(false);
        return;
      }
      loadHistory(data?.messages ?? []);
      setFirstName((data?.profile?.name ?? "").split(" ")[0] || "Your");
      setCalendarConnected((data?.connections?.length ?? 0) > 0);
      setArchetypeName(data?.profile?.archetype_name ?? "");
      setLoading(false);
      setTimeout(() => taRef.current?.focus(), 50);
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  if (loading) return <div className="h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  if (loadError) return (
    <div role="alert" className="min-h-screen bg-background flex items-center justify-center p-6 text-sm">
      Couldn't load Heady's profile context. Refresh the page to try again.
    </div>
  );
  if (needsProfile) return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="rounded-2xl border border-primary/20 bg-card p-6 text-center space-y-3">
        <h1 className="text-xl font-bold">Complete your Headroom profile to meet Heady</h1>
        <p className="text-sm text-muted-foreground">Your coach will use your assessment, and your calendar if you connect one.</p>
        <Link to="/" className="inline-block rounded-xl bg-primary px-4 py-2 text-primary-foreground">Take the assessment</Link>
      </div>
    </div>
  );

  const title = `Heady · ${firstName}'s Personalized AI Productivity Coach`;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <ProfileBadge />
      <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 pt-3 pb-4 flex flex-col flex-1">
        <div className="flex items-center justify-between mb-3">
          <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Dashboard
          </Link>
        </div>

        <header className="flex items-center gap-3 pb-4 border-b border-border">
          <img src={coachAvatar} alt="" className="w-12 h-12 rounded-full object-cover ring-2 ring-primary/40" />
          <div>
            <p className="text-[11px] uppercase tracking-widest text-primary font-semibold">Heady · AI Productivity Coach</p>
            <h1 className="text-lg sm:text-xl font-bold">{title}</h1>
            <p className="text-xs text-muted-foreground">{calendarConnected ? "Using your profile and connected calendar" : "Using your profile · Connect a calendar for schedule-aware advice"}</p>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto py-5 space-y-4">
          {messages.length === 0 && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
              Hi {firstName}, I'm Heady — I can help with your {archetypeName} profile{calendarConnected ? " and your connected calendar" : ""}. Ask me about your energy{calendarConnected ? ", your week, or a specific meeting" : " or how to make room for focused work"}.
            </div>
          )}
          {messages.map((m) => <MessageBubble key={m.id} msg={m} />)}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-3 h-3 animate-spin" /> Thinking…
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="pt-3 pb-12 border-t border-border">
          {retryError && pending && (
            <div role="alert" className="mb-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
              <p>{retryError}</p>
              <button type="button" onClick={retry} disabled={sending}
                className="mt-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                Retry message
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={taRef} value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              disabled={!!pending}
              rows={2}
              placeholder="Ask about today's load, a meeting, or how to protect deep work…"
              className="flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
            />
            <button onClick={send} disabled={sending || !!pending || !input.trim()}
              className="h-10 w-10 flex items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ msg }: { msg: Msg }) {
  const isUser = msg.role === "user";
  const { suggestions, reports } = parseToolCalls(msg.parts);

  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
      className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] space-y-2 ${isUser ? "" : "w-full"}`}>
        {msg.content && (
          <div className={`text-sm leading-relaxed whitespace-pre-wrap ${
            isUser
              ? "bg-primary text-primary-foreground rounded-2xl rounded-br-md px-4 py-2.5"
              : "text-foreground"
          }`}>
            {msg.content}
          </div>
        )}
        {suggestions.map((s, i) => <SuggestionCard key={i} s={s} />)}
        {reports.map((r, i) => <ReportCard key={`r${i}`} report={r} />)}
      </div>
    </motion.div>
  );
}

function SuggestionCard({ s }: { s: Suggestion }) {
  const [accepted, setAccepted] = useState<null | boolean>(null);
  return (
    <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 via-accent/5 to-transparent p-3 space-y-2">
      <div className="flex items-start gap-2">
        <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-primary font-bold">Suggested change · {s.action.replace(/_/g, " ")}</p>
          <p className="text-sm font-semibold text-foreground">{s.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{s.rationale}</p>
        </div>
      </div>
      {accepted === null ? (
        <div className="flex gap-2">
          <button onClick={() => { setAccepted(true); toast.success("Saved — apply it in your calendar."); }}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground">Accept</button>
          <button onClick={() => setAccepted(false)} className="text-xs px-3 py-1.5 rounded-lg border border-border">Dismiss</button>
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground italic">{accepted ? "Accepted." : "Dismissed."}</p>
      )}
    </div>
  );
}
