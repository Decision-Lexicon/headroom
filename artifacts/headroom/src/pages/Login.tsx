import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { ChevronLeft } from "lucide-react";
import { headroomApi, login } from "@/lib/headroom-api";
import { Input } from "@/components/ui/input";

const PENDING_LOGIN_KEY = "headroom_login_code_sent";
function pendingLogin(): { email: string; at: number } | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(PENDING_LOGIN_KEY) ?? "null") as { email?: string; at?: number } | null;
    if (value?.email && typeof value.at === "number" && Date.now() - value.at < 15 * 60 * 1000) {
      return { email: value.email, at: value.at };
    }
  } catch {
    // Session storage is optional.
  }
  return null;
}

const Login = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState(() => pendingLogin()?.email ?? "");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(() => pendingLogin() !== null);
  const [cooldown, setCooldown] = useState(() => {
    const pending = pendingLogin();
    return pending ? Math.max(0, 60 - Math.floor((Date.now() - pending.at) / 1000)) : 0;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    headroomApi.auth.getSession().then(({ data }) => {
      if (data.session) navigate("/dashboard", { replace: true });
    });
    const { data: sub } = headroomApi.auth.onAuthStateChange((_event, session) => {
      if (session) navigate("/dashboard", { replace: true });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleGoogle = async () => {
    try {
      await login("/dashboard");
    } catch {
      setError("Google sign-in could not be started. Please try again.");
    }
  };

  const sendCode = async (resend = false) => {
    if (busy || (resend && cooldown > 0)) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: requestError } = await headroomApi.emailAuth.request(normalizedEmail);
      if (requestError) throw requestError;
      setEmail(normalizedEmail);
      setCodeSent(true);
      setCode("");
      setCooldown(60);
      try { sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify({ email: normalizedEmail, at: Date.now() })); } catch {}
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `We couldn't deliver your verification email: ${requestError.message}`
        : "We couldn't deliver your verification email. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    if (busy) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6 digit code from your email.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: verifyError } = await headroomApi.emailAuth.verify(email.trim().toLowerCase(), code.trim());
      if (verifyError) throw verifyError;
      const { data: { session }, error: sessionError } = await headroomApi.auth.getSession();
      if (sessionError || !session?.user) throw sessionError ?? new Error("Your session could not be confirmed. Please try again.");
      try { sessionStorage.removeItem(PENDING_LOGIN_KEY); } catch {}
      navigate("/dashboard", { replace: true });
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Verification failed. Check the code and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden flex flex-col items-center justify-center px-6">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[50%] translate-x-[-50%] w-[140%] h-[60%] rounded-full bg-gradient-to-b from-primary/15 via-accent/10 to-transparent blur-3xl" />
      </div>
      <button
        onClick={() => navigate("/")}
        aria-label="Back to home"
        className="absolute top-6 left-6 w-10 h-10 rounded-full bg-card/60 backdrop-blur-sm border border-border/60 flex items-center justify-center text-foreground hover:bg-card/80 transition-all"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      <div className="relative w-full max-w-sm flex flex-col items-center gap-3 text-center">
        <img src="/headroom-logo.png" alt="Headroom" className="w-44 mb-6" />
        <h1 className="text-2xl font-bold text-foreground">Welcome back</h1>
        <p className="text-sm text-muted-foreground mb-4">
          Verify your email to securely return to your saved assessment results.
        </p>
        <button
          onClick={handleGoogle}
          className="w-full h-14 rounded-xl bg-gradient-to-r from-primary to-accent text-primary-foreground font-semibold text-base shadow-lg shadow-primary/25 transition-all hover:shadow-xl hover:shadow-primary/30 hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden>
            <path fill="#fff" d="M21.35 11.1H12v3.8h5.35c-.23 1.5-1.72 4.4-5.35 4.4-3.22 0-5.85-2.66-5.85-5.95s2.63-5.95 5.85-5.95c1.83 0 3.06.78 3.76 1.45l2.57-2.48C16.66 4.9 14.53 4 12 4 6.98 4 3 7.98 3 13s3.98 9 9 9c5.19 0 8.62-3.65 8.62-8.79 0-.59-.06-1.04-.15-1.51z" />
          </svg>
          Sign in with Google
        </button>
        <div className="w-full flex items-center gap-3 py-1">
          <div className="h-px flex-1 bg-border" />
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">or email</span>
          <div className="h-px flex-1 bg-border" />
        </div>
        <Input
          type="email"
          value={email}
          disabled={codeSent}
          onChange={(event) => { setEmail(event.target.value); setError(""); }}
          onKeyDown={(event) => { if (event.key === "Enter" && !codeSent) void sendCode(); }}
          placeholder="your@email.com"
          className="h-12 text-base text-center rounded-xl"
        />
        {codeSent && (
          <>
            <p className="text-sm text-muted-foreground">Enter the 6 digit code sent to {email}</p>
            <Input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="6 digit verification code"
              placeholder="6 digit code"
              value={code}
              onChange={(event) => { setCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
              onKeyDown={(event) => { if (event.key === "Enter") void verifyCode(); }}
              maxLength={6}
              className="h-12 text-xl tracking-[0.4em] text-center rounded-xl"
            />
            <div className="w-full flex justify-between text-xs">
               <button onClick={() => {
                 setCodeSent(false); setCode(""); setError("");
                 try { sessionStorage.removeItem(PENDING_LOGIN_KEY); } catch {}
               }} className="text-muted-foreground underline underline-offset-2">Change email</button>
              <button onClick={() => void sendCode(true)} disabled={busy || cooldown > 0} className="text-primary underline underline-offset-2 disabled:text-muted-foreground disabled:no-underline">
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>
          </>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button
          onClick={() => void (codeSent ? verifyCode() : sendCode())}
          disabled={busy}
          className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-60"
        >
          {busy ? (codeSent ? "Verifying…" : "Sending code…") : codeSent ? "Verify and continue" : "Email me a verification code"}
        </button>
        <button onClick={() => navigate("/")} className="mt-3 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
          New here? Take the free assessment
        </button>
      </div>
    </div>
  );
};

export default Login;