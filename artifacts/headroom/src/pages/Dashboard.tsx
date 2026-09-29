import { useEffect, useState } from "react";
import { Link, useNavigate } from "@/lib/router-compat";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Download, LogOut, RefreshCw, Shield, Sparkles } from "lucide-react";
import { headroomApi } from "@/lib/headroom-api";
import { toast } from "sonner";
import ShareButtons from "@/components/dashboard/ShareButtons";
import CalendarSection from "@/components/dashboard/CalendarSection";
import CoachSection from "@/components/dashboard/CoachSection";
import DashboardLoading from "@/components/dashboard/DashboardLoading";

import { burnoutLevelStyles, getArchetypeMeta } from "@/lib/archetypeProfile";
import { buildResultFromMeta } from "@/lib/buildResultFromMeta";
import { generateResultsPDF } from "@/lib/generatePDF";

import type { ScoringResult } from "@/lib/scoring";

interface Completion {
  id: string;
  role: string;
  archetype_id: string;
  archetype_name: string;
  created_at: string;
  name: string | null;
  email: string | null;
  result_data?: unknown;
}

// Best-effort runtime check that a JSON blob matches the ScoringResult shape
// the PDF generator expects. Older completions may not have result_data, and
// stored shapes can drift over time, so we guard before passing to the PDF.
function isScoringResult(value: unknown): value is ScoringResult {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    !!v["archetype"] &&
    !!v["burnoutRisk"] &&
    Array.isArray(v["dimensionScores"]) &&
    Array.isArray(v["recommendations"]) &&
    !!v["mirror"] &&
    !!v["shadowArchetype"]
  );
}

interface Checkin {
  id: string;
  created_at: string;
}

const MIN_LONGITUDINAL_CHECKINS = 5;

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ id: string; email?: string | undefined } | null>(null);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [showCheckoutSuccess, setShowCheckoutSuccess] = useState(false);
  // Paywall temporarily removed — everyone gets calendar insights + Heady.
  const [isSubscribed, setIsSubscribed] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const isIndia = (() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return tz === "Asia/Kolkata" || tz === "Asia/Calcutta";
    } catch {
      return false;
    }
  })();

  const handleUpgrade = async () => {
    setCheckoutLoading(true);
    try {
      const { data, error } = await headroomApi.functions.invoke("create-checkout", {
        body: user?.email ? { email: user.email } : {},
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (e) {
      console.error("checkout failed", e);
      toast.error("Could not start checkout. Please try again.");
      setCheckoutLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    const cleanUrl = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("checkout");
      window.history.replaceState({}, "", url.toString());
    };

    if (checkout === "success") {
      setShowCheckoutSuccess(true);
      cleanUrl();
      const t = setTimeout(() => setShowCheckoutSuccess(false), 5000);
      return () => clearTimeout(t);
    }
    if (checkout === "cancelled") {
      toast.info("Checkout canceled.");
      cleanUrl();
    }
    return undefined;
  }, []);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      const { data: { session } } = await headroomApi.auth.getSession();
      if (!isMounted) return;
      if (!session?.user) {
        setLoading(false);
        navigate("/login", { replace: true });
        return;
      }
      const identityEmail = session.user.email ?? null;
      setUser({ id: session.user.id, email: session.user.email ?? undefined });

      // Daily checkin marker (avoid duplicate inserts per browser per day)
      const markerId = session.user.id;
      const marker = `dashboard_checkin:${markerId}:${new Date().toDateString()}`;
      const alreadyChecked = !!sessionStorage.getItem(marker);
      if (!alreadyChecked) sessionStorage.setItem(marker, "1");

      {
        if (!alreadyChecked) {
          headroomApi.from("dashboard_checkins").insert({
            user_id: session.user.id,
            email: session.user.email ?? null,
          }).then(({ error }: { error: Error | null }) => {
            if (error) console.error("checkin insert failed", error);
          });
        }

        const [completionsRes, checkinsRes] = await Promise.all([
          headroomApi
            .from("assessment_completions")
            .select("id, role, archetype_id, archetype_name, created_at, name, email, result_data")
            .order("created_at", { ascending: false })
            .limit(50),
          headroomApi
            .from("dashboard_checkins")
            .select("id, created_at")
            .order("created_at", { ascending: false })
            .limit(50),
        ]);

        if (!isMounted) return;
        let loadedCompletions = (completionsRes.data ?? []) as Completion[];
        let loadedCheckins = (checkinsRes.data ?? []) as Checkin[];
        let subscribed = false;

        // Older assessments were taken anonymously (no user_id), so RLS hides
        // them from the signed-in query. Fall back to the email-based lookup.
        if (loadedCompletions.length === 0 && identityEmail) {
          const { data: fallback } = await headroomApi.functions.invoke("get-user-dashboard", {
            body: { email: identityEmail },
          });
          if (!isMounted) return;
          if (fallback) {
            if (Array.isArray(fallback.completions)) loadedCompletions = fallback.completions as Completion[];
            if (Array.isArray(fallback.checkins) && loadedCheckins.length === 0) {
              loadedCheckins = fallback.checkins as Checkin[];
            }
            if (fallback.subscribed) subscribed = true;
          }
        }

        setCompletions(loadedCompletions);
        setCheckins(loadedCheckins);

        // Subscription status (drives the upgrade CTA visibility).
        const { data: subRow } = await headroomApi
          .from("subscribers")
          .select("status, current_period_end")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (
          subRow &&
          ["active", "trialing"].includes(subRow.status as string) &&
          (!subRow.current_period_end || new Date(subRow.current_period_end as string) > new Date())
        ) {
          subscribed = true;
        }
        if (subscribed) setIsSubscribed(true);
      }

      setLoading(false);
    };

    load();
    return () => { isMounted = false; };
  }, []);

  if (loading) {
    return (
      <DashboardLoading />
    );
  }

  if (!user) {
    return <NoAssessmentGate />;
  }


  const latest = completions[0];
  const archetypeProfile = latest ? getArchetypeMeta(latest.archetype_id, latest.archetype_name) : null;
  const totalCheckins = checkins.length;
  const progressPct = Math.min(100, (completions.length / MIN_LONGITUDINAL_CHECKINS) * 100);

  const latestResult = latest && archetypeProfile
    ? (isScoringResult(latest.result_data) ? latest.result_data : buildResultFromMeta(archetypeProfile))
    : null;
  const burnoutStyle = latestResult ? burnoutLevelStyles[latestResult.burnoutRisk.level] : null;

  const firstName = (latest?.name?.split(" ")[0]) || "Your";

  const handleSignOut = async () => {
    try { await headroomApi.auth.signOut(); } catch { /**/ }
    toast.success("Signed out");
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">

      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-6 flex flex-col gap-4">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Headroom Dashboard</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground leading-tight">
            Welcome{latest?.name ? `, ${firstName}` : ""}
          </h1>
        </motion.div>


        {/* HERO ROW — Archetype + Burnout Risk (the highlight) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Archetype Profile */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/15 via-primary/5 to-accent/5 p-5 sm:p-6 flex flex-col gap-4"
          >
            {archetypeProfile && latest ? (
              <>
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] uppercase tracking-widest text-primary font-semibold">Your Archetype</p>
                    <h2 className="text-2xl sm:text-3xl font-bold text-foreground leading-tight">{archetypeProfile.name}</h2>
                    <p className="text-sm sm:text-base text-transparent bg-clip-text bg-gradient-to-r from-primary via-accent to-warm-red font-semibold italic mt-1 leading-snug">
                      {archetypeProfile.headline}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-card/60 border border-border/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-primary font-bold mb-1">At your best</p>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-5">{archetypeProfile.atYourBest}</p>
                  </div>
                  <div className="rounded-xl bg-card/60 border border-border/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-accent font-bold mb-1">Working against you</p>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-5">{archetypeProfile.workingAgainstYou}</p>
                  </div>
                  <div className="rounded-xl bg-card/60 border border-border/40 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-warm-red font-bold mb-1">Pattern unnoticed</p>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-5">{archetypeProfile.patternNotNoticed}</p>
                  </div>
                </div>
                <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-primary font-bold">Your unlock</p>
                    <p className="text-xs sm:text-sm text-foreground leading-relaxed">{archetypeProfile.unlock}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-start justify-center gap-3">
                <p className="text-sm text-muted-foreground">No assessment on file yet.</p>
                <button onClick={() => navigate("/")} className="text-sm font-semibold text-primary underline underline-offset-4">
                  Take the assessment →
                </button>
              </div>
            )}
          </motion.div>

          {/* Burnout Risk — detailed */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className={`rounded-2xl border p-5 sm:p-6 flex flex-col gap-4 bg-gradient-to-br ${burnoutStyle?.bg ?? "from-muted/20 to-muted/5"} ${burnoutStyle?.border ?? "border-border"}`}
          >
            {archetypeProfile ? (
              <>
                <div className="flex items-start gap-3">
                  <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center bg-background/40 border ${burnoutStyle?.border}`}>
                    <AlertTriangle className={`w-6 h-6 sm:w-7 sm:h-7 ${burnoutStyle?.text}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[11px] uppercase tracking-widest font-semibold ${burnoutStyle?.text}`}>Detailed Burnout Risk</p>
                    <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-tight">{latestResult?.burnoutRisk.label}</h2>
                    <p className="text-xs sm:text-sm text-muted-foreground italic mt-1">{latestResult?.burnoutRisk.signal}</p>
                  </div>
                </div>

                <div className="rounded-xl bg-card/60 border border-border/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-foreground font-bold mb-1">What's happening</p>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-6">{latestResult?.burnoutRisk.description}</p>
                </div>

                <div className={`rounded-xl border p-3 flex items-start gap-2 ${burnoutStyle?.tile}`}>
                  <Shield className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold">Early intervention</p>
                    <p className="text-xs sm:text-sm text-foreground leading-relaxed">{latestResult?.burnoutRisk.earlyIntervention}</p>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground italic">
                  Shadow archetype under stress: <span className="text-foreground font-medium">{archetypeProfile.shadowName}</span>
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Complete the assessment to see your detailed burnout read.</p>
            )}
          </motion.div>
        </div>

        {/* UPGRADE CTA */}
        {!isSubscribed && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.15 }}
            className="rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/15 via-accent/10 to-warm-red/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-widest text-primary font-semibold">Go deeper</p>
              <p className="text-sm sm:text-base text-foreground leading-snug">
                Unlock real-time cognitive load tracking from your work schedule, plus Heady — your personalized AI Productivity Coach.
              </p>
            </div>
            <motion.button
              onClick={handleUpgrade}
              disabled={checkoutLoading}
              whileHover={{ scale: 1.03, y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="group relative inline-flex flex-col items-center justify-center text-center py-4 px-8 sm:px-10 rounded-[2rem] bg-gradient-to-br from-primary via-accent to-warm-red text-primary-foreground font-semibold shadow-[0_20px_50px_-12px_rgba(var(--primary),0.45)] hover:shadow-[0_30px_70px_-10px_rgba(var(--warm-red),0.55)] disabled:opacity-60 transition-shadow duration-500"
            >
              {/* Main CTA */}
              <span className="text-base sm:text-[17px] tracking-tight leading-tight">
                {checkoutLoading
                  ? "Redirecting…"
                  : `Track real-time schedule for ${isIndia ? "₹300" : "$9"}`}
              </span>
              {/* Subtext */}
              {!checkoutLoading && (
                <span className="flex items-center gap-2 mt-1">
                  <span className="h-px w-3 bg-white/25" />
                  <span className="text-[10px] font-bold tracking-[0.12em] uppercase text-white/75 group-hover:text-white/90 transition-colors">
                    Heady AI Coach Included
                  </span>
                  <span className="h-px w-3 bg-white/25" />
                </span>
              )}
              {/* Ambient glow */}
              <div className="absolute inset-0 rounded-[2rem] bg-gradient-to-tr from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
              {/* Inner border */}
              <div className="absolute inset-0 rounded-[2rem] border border-black/5 pointer-events-none" />
            </motion.button>
          </motion.div>
        )}

        {/* CALENDAR + COACH (available while the paywall is disabled) */}
        {user?.email && (
          <>
            <CalendarSection email={user.email} />
            {archetypeProfile && <CoachSection email={user.email} firstName={firstName} />}
          </>
        )}

        {/* SHARE + ACTION ROW — exactly 3 buttons besides social share */}
        {archetypeProfile && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.25 }}
            className="rounded-2xl border border-border/50 bg-card/60 p-4 sm:p-5 flex flex-col gap-4"
          >
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold">Share your result</p>
              <ShareButtons archetypeName={archetypeProfile.name} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <motion.button
                onClick={() => {
                  try { sessionStorage.setItem("headroom_retake", "1"); } catch { /**/ }
                  navigate("/?retake=1");
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-primary/40 bg-primary/10 text-primary font-semibold text-sm hover:bg-primary/15 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Retake Assessment for Free
              </motion.button>
              <motion.button
                onClick={() => generateResultsPDF(
                  isScoringResult(latest?.result_data) ? latest!.result_data : buildResultFromMeta(archetypeProfile),
                  latest?.role ?? "—",
                )}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-primary to-accent text-primary-foreground font-semibold text-sm shadow-lg shadow-primary/20"
              >
                <Download className="w-4 h-4" />
                Download Profile
              </motion.button>
              <motion.button
                onClick={handleSignOut}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-border bg-background text-foreground font-semibold text-sm hover:bg-secondary transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </motion.button>
            </div>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {showCheckoutSuccess && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm px-4"
            onClick={() => setShowCheckoutSuccess(false)}
          >
            <motion.div
              initial={{ scale: 0.92, y: 12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 240, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-primary/30 bg-card p-6 text-center shadow-2xl shadow-primary/20"
            >
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent">
                <CheckCircle2 className="h-7 w-7 text-primary-foreground" />
              </div>
              <h2 className="text-lg font-bold text-foreground">Payment successful</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Your subscription is active. A confirmation email is on its way.
              </p>
              <p className="mt-4 text-[11px] uppercase tracking-widest text-muted-foreground/70">
                Closing automatically…
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboard;

function NoAssessmentGate() {
  return (
    <div className="min-h-screen flex flex-col">
      
      <div className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="max-w-md w-full space-y-5 bg-card/60 border border-border/50 rounded-2xl p-7 text-center">
          <div className="flex justify-center">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-foreground">No assessment yet</h1>
            <p className="text-xs text-muted-foreground">
              Take the assessment first — your dashboard unlocks as soon as you finish.
            </p>
          </div>
          <Link
            to="/"
            className="block w-full py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent text-primary-foreground font-semibold text-sm"
          >
            Take the assessment
          </Link>
        </div>
      </div>
    </div>
  );
}


