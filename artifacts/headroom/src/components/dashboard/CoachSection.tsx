import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/router-compat";
import { motion } from "framer-motion";
import { Loader2, Send, Sparkles } from "lucide-react";
import { headroomApi } from "@/lib/headroom-api";
import { withTimezone } from "@/lib/reviewAccess";
import { useCoachChat, type CoachMessage as Msg } from "@/hooks/useCoachChat";
import { parseToolCalls, ReportCard } from "@/components/dashboard/CoachReportCard";
import { toast } from "sonner";
import coachAvatar from "@/assets/coach-avatar.jpg";

interface Suggestion { event_id: string; action: string; title: string; rationale: string }


export default function CoachSection({ email, firstName }: { email: string; firstName: string }) {
  const { messages, loadHistory, input, setInput, sending, pending, retryError, send, retry } = useCoachChat(email);
  const [loading, setLoading] = useState(true);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [archetypeName, setArchetypeName] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNeedsProfile(false);
    setLoadError(false);
    (async () => {
      const { data, error } = await headroomApi.functions.invoke("get-coach-data", { body: withTimezone({ email }) });
      if (active) {
        if (!error) {
          setNeedsProfile(!data?.profile?.archetype_name);
          setCalendarConnected((data?.connections?.length ?? 0) > 0);
          setArchetypeName(data?.profile?.archetype_name ?? "");
          loadHistory(data?.messages ?? []);
        } else setLoadError(true);
        setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [email]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages]);

  if (loadError) {
    return <section role="alert" className="rounded-2xl border border-destructive/30 bg-card/40 p-4 text-sm">Couldn't load Heady's profile context. Refresh the page to try again.</section>;
  }

  if (needsProfile) {
    return (
      <section className="rounded-2xl border border-primary/20 bg-card/40 p-4 sm:p-6 text-sm">
        <p className="font-semibold">Complete your Headroom profile to meet Heady.</p>
        <Link to="/" className="mt-2 inline-block text-primary underline underline-offset-4">Take the assessment</Link>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-primary/20 bg-card/40 p-4 sm:p-6 space-y-4">
      <header className="flex items-center gap-3 pb-3 border-b border-border">
        <img src={coachAvatar} alt="" className="w-10 h-10 rounded-full object-cover ring-2 ring-primary/40" />
        <div>
          <p className="text-[11px] uppercase tracking-widest text-primary font-semibold">Heady · AI Productivity Coach</p>
          <h2 className="text-lg sm:text-xl font-bold">{firstName}'s Personalized Coach</h2>
          {!loading && <p className="text-xs text-muted-foreground">{calendarConnected ? "Using your profile and connected calendar" : "Using your profile · Connect a calendar for schedule-aware advice"}</p>}
        </div>
      </header>

      <div className="max-h-[420px] overflow-y-auto space-y-3 pr-1">
        {loading ? (
          <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Loading coach…</div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
            Hi {firstName}, I'm Heady — I can help with your {archetypeName} profile{calendarConnected ? " and your connected calendar" : ""}. Ask me about your energy{calendarConnected ? ", your week, or a specific meeting" : " or how to make room for focused work"}.
          </div>
        ) : (
          messages.map((m) => <MessageBubble key={m.id} msg={m} />)
        )}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-3 h-3 animate-spin" /> Thinking…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="pt-3 border-t border-border">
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
            value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            disabled={loading || !!pending}
            rows={2}
            placeholder="Ask about today's load, a meeting, or how to protect deep work…"
            className="flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
          />
          <button onClick={send} disabled={loading || sending || !!pending || !input.trim()}
            className="h-10 w-10 flex items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </section>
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
