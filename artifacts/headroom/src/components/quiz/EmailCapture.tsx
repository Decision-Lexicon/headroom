import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/router-compat";
import { Input } from "@/components/ui/input";
import { headroomApi } from "@/lib/headroom-api";

interface EmailCaptureProps {
  initialName?: string;
  initialEmail?: string;
  onVerificationStart: (data: { name: string; email: string }) => void;
  onSubmit: (data: { name: string; email: string }) => void | Promise<void>;
  onGoogleSignIn: () => Promise<void>;
}

const SENT_CODE_KEY = "headroom_email_code_sent";
function pendingCode(email: string): number | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(SENT_CODE_KEY) ?? "null") as { email?: string; at?: number } | null;
    if (value?.email === email.trim().toLowerCase() && typeof value.at === "number" &&
      Date.now() - value.at < 15 * 60 * 1000) return value.at;
  } catch {
    // Browsers without session storage simply require another code request.
  }
  return null;
}

const GoogleIcon = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden>
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
    <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.61z"/>
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/>
  </svg>
);

const EmailCapture = ({
  initialName = "",
  initialEmail = "",
  onVerificationStart,
  onSubmit,
  onGoogleSignIn,
}: EmailCaptureProps) => {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(() => pendingCode(initialEmail) !== null);
  const [verified, setVerified] = useState(false);
  const savingRef = useRef(false);
  const resumeChecked = useRef(false);
  const [error, setError] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(() => {
    const at = pendingCode(initialEmail);
    return at ? Math.max(0, 60 - Math.floor((Date.now() - at) / 1000)) : 0;
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const saveVerifiedResult = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ name: name.trim(), email: email.trim().toLowerCase() });
    } catch {
      setError("Your email is verified, but we couldn't save your assessment. Please try again.");
    } finally {
      savingRef.current = false;
      setSubmitting(false);
    }
  };

  // A successful verification is still valid after a refresh or a failed
  // assessment write. Resume the save instead of requiring another code.
  useEffect(() => {
    if (resumeChecked.current || !initialEmail) return;
    resumeChecked.current = true;
    let active = true;
    void headroomApi.auth.getSession().then(({ data }) => {
      if (!active || data.session?.user.email?.toLowerCase() !== initialEmail.trim().toLowerCase()) return;
      setVerified(true);
      try { sessionStorage.removeItem(SENT_CODE_KEY); } catch {}
      void saveVerifiedResult();
    });
    return () => { active = false; resumeChecked.current = false; };
  }, [initialEmail]);

  const validatedData = () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedName) throw new Error("Please enter your name");
    if (trimmedName.length > 80) throw new Error("Name is too long");
    if (!trimmedEmail) throw new Error("Please enter your email");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new Error("Please enter a valid email");
    }
    return { name: trimmedName, email: trimmedEmail };
  };

  const requestCode = async (resend = false) => {
    if (submitting || (resend && cooldown > 0)) return;
    setError("");
    let data: { name: string; email: string };
    try {
      data = validatedData();
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : "Check your details.");
      return;
    }
    setSubmitting(true);
    try {
      onVerificationStart(data);
      const { error: requestError } = await headroomApi.emailAuth.request(data.email, data.name);
      if (requestError) throw requestError;
      setEmail(data.email);
      setName(data.name);
      setCodeSent(true);
      setCode("");
      setCooldown(60);
      try { sessionStorage.setItem(SENT_CODE_KEY, JSON.stringify({ email: data.email, at: Date.now() })); } catch {}
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `We couldn't deliver your verification email: ${requestError.message}`
        : "We couldn't deliver your verification email. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = async () => {
    if (submitting) return;
    setError("");
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6 digit code from your email.");
      return;
    }
    setSubmitting(true);
    try {
      const { error: verifyError } = await headroomApi.emailAuth.verify(email.trim().toLowerCase(), code.trim());
      if (verifyError) throw verifyError;
      setVerified(true);
      try { sessionStorage.removeItem(SENT_CODE_KEY); } catch {}
      setSubmitting(false);
      await saveVerifiedResult();
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Verification failed. Check the code and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      await onGoogleSignIn();
    } catch {
      setError("Google sign-in could not be started. Please try again.");
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-md text-center space-y-6">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground leading-tight">
          Discover your Pattern
        </h1>
        <p className="text-sm text-muted-foreground -mt-2">
          Verify your email to securely save and see your results
        </p>
        <p className="text-xs text-muted-foreground italic leading-relaxed px-2">
          No data or response is shared with any company or employer. For the best unrestricted experience, continue with your personal email address or sign in via your Google account.
        </p>

        {!codeSent && !verified && (
          <>
            <button
              onClick={handleGoogle}
              disabled={googleLoading}
              className="w-full h-12 flex items-center justify-center gap-3 rounded-xl bg-card border border-border hover:border-primary/40 hover:bg-primary/5 transition-all text-sm font-medium text-foreground disabled:opacity-60"
            >
              <GoogleIcon />
              {googleLoading ? "Redirecting…" : "Continue with Google"}
            </button>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-border" />
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">or</span>
              <div className="flex-1 h-px bg-border" />
            </div>
          </>
        )}

        <div className="space-y-3">
          {!codeSent && !verified && (
            <>
              <Input
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(event) => { setName(event.target.value); setError(""); }}
                className="h-12 text-base text-center rounded-xl border-muted-foreground/20 focus:border-primary"
                maxLength={80}
              />
              <Input
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(event) => { setEmail(event.target.value); setError(""); }}
                onKeyDown={(event) => { if (event.key === "Enter") void requestCode(); }}
                className="h-12 text-base text-center rounded-xl border-muted-foreground/20 focus:border-primary"
              />
            </>
          )}
          {codeSent && !verified && (
            <>
              <p className="text-sm text-muted-foreground">
                Enter the 6 digit code sent to <span className="font-medium text-foreground">{email}</span>
              </p>
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6 digit code"
                aria-label="6 digit verification code"
                value={code}
                onChange={(event) => { setCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
                onKeyDown={(event) => { if (event.key === "Enter") void verifyCode(); }}
                className="h-12 text-xl tracking-[0.4em] text-center rounded-xl border-muted-foreground/20 focus:border-primary"
                maxLength={6}
              />
              <div className="flex items-center justify-between text-xs">
                <button type="button" onClick={() => {
                  setCodeSent(false);
                  setError("");
                  try { sessionStorage.removeItem(SENT_CODE_KEY); } catch {}
                }} className="text-muted-foreground underline underline-offset-2">
                  Change email
                </button>
                <button type="button" disabled={submitting || cooldown > 0} onClick={() => void requestCode(true)} className="text-primary underline underline-offset-2 disabled:text-muted-foreground disabled:no-underline">
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                </button>
              </div>
            </>
          )}
          {verified && <p className="text-sm text-muted-foreground">Email verified. Your results are ready to save.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>

        <button
          onClick={() => void (verified ? saveVerifiedResult() : codeSent ? verifyCode() : requestCode())}
          disabled={submitting || googleLoading}
          className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold text-base hover:bg-primary/90 transition-colors disabled:opacity-60"
        >
          {submitting ? (verified ? "Saving results…" : codeSent ? "Verifying…" : "Sending code…") : verified ? "Save and see results" : codeSent ? "Verify and see results" : "Email me a verification code"}
        </button>
        <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
          By continuing, you agree to our{" "}
          <Link to="/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy Policy</Link>
          . We only use your name and email to deliver your results.
        </p>
      </div>
    </div>
  );
};

export default EmailCapture;