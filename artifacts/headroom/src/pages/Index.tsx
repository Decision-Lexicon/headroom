import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "@/lib/router-compat";
import { toast } from "sonner";

import { AnimatePresence, motion } from "framer-motion";
import LandingHero from "@/components/landing/LandingHero";
import ReturningUserHome, { useReturningUserProfile } from "@/components/landing/ReturningUserHome";
import RoleSelector from "@/components/quiz/RoleSelector";
import Disclaimer from "@/components/quiz/Disclaimer";
import QuizQuestion from "@/components/quiz/QuizQuestion";
import SprintCheck from "@/components/quiz/SprintCheck";
import ResultsScreen from "@/components/results/ResultsScreen";
import EmailCapture from "@/components/quiz/EmailCapture";
import PreAssessmentCheck from "@/components/quiz/PreAssessmentCheck";

import { quizQuestions } from "@/data/quizQuestions";
import { calculateResults, type ScoringResult } from "@/lib/scoring";
import { headroomApi, login } from "@/lib/headroom-api";
import { clearAssessmentHandoff, readAssessmentHandoff, saveAssessmentHandoff } from "@/lib/assessment-handoff";

type Screen = "landing" | "preAssessment" | "role" | "disclaimer" | "quiz" | "sprinterCheck" | "email" | "results";

interface QuizState {
  role: string;
  answers: Record<number, string>;
  sprinterAnswer: string | null;
}

const PENDING_KEY = "headroom_pending_quiz";

const Index = () => {
  const navigate = useNavigate();
  // Read retake intent after hydration — window/sessionStorage don't exist on the server,
  // and reading them during render would mismatch the SSR-rendered landing screen.
  const [screen, setScreen] = useState<Screen>("landing");
  const [retakeResolved, setRetakeResolved] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("retake") === "1" || sessionStorage.getItem("headroom_retake") === "1") {
        sessionStorage.removeItem("headroom_retake");
        setScreen("role");
      }
    } catch {
      /* storage unavailable */
    }
    setRetakeResolved(true);
  }, []);

  const returning = useReturningUserProfile();

  // Clean ?retake=1 from the URL once we've consumed it.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("retake")) {
        url.searchParams.delete("retake");
        window.history.replaceState({}, "", url.toString());
      }
    } catch {}
  }, []);

  // Returning signed-in users should land on their dashboard, not the marketing page,
  // unless they're mid-quiz (PENDING_KEY) or actively retaking (screen !== "landing").
  useEffect(() => {
    if (!retakeResolved) return;
    if (returning.loading) return;
    if (!returning.user) return;
    if (screen !== "landing") return;
    const hasPending = (() => {
      try { return !!sessionStorage.getItem(PENDING_KEY) || !!readAssessmentHandoff(); } catch { return false; }
    })();
    if (hasPending) return;
    navigate("/dashboard", { replace: true });
  }, [retakeResolved, returning.loading, returning.user, screen, navigate]);

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [quizState, setQuizState] = useState<QuizState>({
    role: "",
    answers: {},
    sprinterAnswer: null,
  });
  const [scoringResult, setScoringResult] = useState<ScoringResult | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    const handoff = readAssessmentHandoff();
    if (!handoff) return;
    setQuizState((state) => ({ ...state, role: handoff.role }));
    setScoringResult(handoff.result_data);
    setUserEmail(handoff.email);
    setUserName(handoff.name);
    setScreen("email");
  }, []);

  // Restore pending quiz state after OAuth redirect.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const raw = sessionStorage.getItem(PENDING_KEY);
      if (!raw) return;
      const { data: { session } } = await headroomApi.auth.getSession();
      if (cancelled) return;
      if (!session?.user) return;

      try {
        const parsed = JSON.parse(raw) as QuizState;
        sessionStorage.removeItem(PENDING_KEY);
        const email = session.user.email ?? "";
        const meta = session.user.user_metadata as Record<string, unknown> | undefined;
        const name =
          (typeof meta?.["full_name"] === "string" && meta["full_name"]) ||
          (typeof meta?.["name"] === "string" && meta["name"]) ||
          email.split("@")[0] ||
          "";

        const result = calculateResults(parsed.answers, parsed.sprinterAnswer);
        setQuizState(parsed);
        setScoringResult(result);
        setUserEmail(email);
        setUserName(String(name));
        const { error } = await headroomApi.functions.invoke("log-assessment", {
            body: {
              role: parsed.role,
              archetype_id: result.archetype.id,
              archetype_name: result.archetype.name,
              email,
              name: String(name),
              result_data: result,
            },
          });
        if (!error) navigate("/dashboard", { replace: true });
        else setScreen("email");
      } catch {
        sessionStorage.removeItem(PENDING_KEY);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleStart = useCallback(() => setScreen("preAssessment"), []);

  const handlePreBack = useCallback(() => setScreen("landing"), []);

  const handlePreIndividual = useCallback(() => {
    setUserName("");
    setUserEmail("");
    setScreen("role");
  }, []);

  const handlePreCorporate = useCallback(({ name, email }: { name: string; email: string }) => {
    setUserName(name);
    setUserEmail(email);
    setScreen("role");
  }, []);

  const handleBackFromRole = useCallback(() => setScreen("preAssessment"), []);

  const handleRoleSelect = useCallback((roleId: string) => {
    setQuizState((prev) => ({ ...prev, role: roleId }));
    setScreen("disclaimer");
  }, []);

  const handleBackFromDisclaimer = useCallback(() => setScreen("role"), []);

  const handleDisclaimerStart = useCallback(() => {
    setCurrentQuestion(0);
    setScreen("quiz");
  }, []);

  const handleBackFromQuiz = useCallback(() => {
    if (currentQuestion > 0) {
      setCurrentQuestion((prev) => prev - 1);
    } else {
      setScreen("disclaimer");
    }
  }, [currentQuestion]);

  const handleBackFromSprintCheck = useCallback(() => {
    setScreen("quiz");
  }, []);

  const finalizeAssessment = useCallback(
    async (result: ScoringResult) => {
      const { data: { session } } = await headroomApi.auth.getSession();
      if (session?.user?.email) {
        const email = session.user.email;
        const metadata = session.user.user_metadata;
        const name = metadata.full_name || metadata.name || email.split("@")[0] || "";
        const { error } = await headroomApi.functions.invoke("log-assessment", {
          body: {
            role: quizState.role,
            archetype_id: result.archetype.id,
            archetype_name: result.archetype.name,
            email,
            name,
            result_data: result,
          },
        });
        if (!error) navigate("/dashboard", { replace: true });
        else toast.error("We couldn't save your assessment. Please try again.");
        return;
      }
      setScreen("email");
    },
    [quizState.role, navigate]
  );

  const handleAnswer = useCallback(
    (answerId: string) => {
      const question = quizQuestions[currentQuestion];
      if (!question) return;
      const questionId = question.id;
      const updatedAnswers = { ...quizState.answers, [questionId]: answerId };

      setQuizState((prev) => ({ ...prev, answers: updatedAnswers }));

      if (currentQuestion < quizQuestions.length - 1) {
        setCurrentQuestion((prev) => prev + 1);
      } else {
        if (updatedAnswers[4] === "B" && updatedAnswers[6] === "A") {
          setScreen("sprinterCheck");
        } else {
          const result = calculateResults(updatedAnswers, null);
          setScoringResult(result);
          finalizeAssessment(result);
        }
      }
    },
    [currentQuestion, quizState.answers, finalizeAssessment]
  );

  const handleSprinterAnswer = useCallback(
    (answerId: string) => {
      setQuizState((prev) => ({ ...prev, sprinterAnswer: answerId }));
      const result = calculateResults(quizState.answers, answerId);
      setScoringResult(result);
      finalizeAssessment(result);
    },
    [quizState.answers, finalizeAssessment]
  );

  const handleEmailSubmit = useCallback(
    async ({ name, email }: { name: string; email: string }) => {
      setUserName(name);
      setUserEmail(email);
      if (scoringResult) {
        const { error } = await headroomApi.functions.invoke("log-assessment", {
          body: {
            role: quizState.role,
            archetype_id: scoringResult.archetype.id,
            archetype_name: scoringResult.archetype.name,
            email,
            name,
            result_data: scoringResult,
          },
        });
        if (error) throw error;
        clearAssessmentHandoff();
      } else {
        throw new Error("Your assessment result is no longer available. Please retake it.");
      }
      navigate("/dashboard", { replace: true });
    },
    [scoringResult, quizState.role, navigate]
  );

  const handleGoogleSignIn = useCallback(async () => {
    // Persist current quiz state so we can restore after OAuth redirect.
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(quizState));
    } catch {}
    try {
      await login();
    } catch {
      sessionStorage.removeItem(PENDING_KEY);
      toast.error("Sign-in failed. Please try again.");
    }
    // If redirected, browser navigates away.
  }, [quizState]);

  const handleRetake = useCallback(() => {
    setQuizState({ role: "", answers: {}, sprinterAnswer: null });
    setCurrentQuestion(0);
    setScoringResult(null);
    returning.refresh();
    setScreen("landing");
  }, [returning]);

  const pageTransition = {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -20 },
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
  };

  return (
    <div className="flex min-h-screen flex-col relative">
      
      <div className="flex-1">
        <AnimatePresence mode="wait">
          {screen === "landing" && (
            <motion.div key="landing" {...pageTransition}>
              {returning.loading ? (
                <div className="min-h-screen bg-background" aria-hidden />
              ) : returning.user && returning.completion ? (
                <ReturningUserHome
                  user={returning.user}
                  completion={returning.completion}
                  onRetake={handleStart}
                />
              ) : (
                <LandingHero onStart={handleStart} />
              )}
            </motion.div>
          )}
          {screen === "preAssessment" && (
            <motion.div key="preAssessment" {...pageTransition}>
              <PreAssessmentCheck
                onIndividual={handlePreIndividual}
                onCorporateVerified={handlePreCorporate}
                onBack={handlePreBack}
              />
            </motion.div>
          )}
          {screen === "role" && (
            <motion.div key="role" {...pageTransition}>
              <RoleSelector onSelect={handleRoleSelect} onBack={handleBackFromRole} />
            </motion.div>
          )}
          {screen === "disclaimer" && (
            <motion.div key="disclaimer" {...pageTransition}>
              <Disclaimer onStart={handleDisclaimerStart} onBack={handleBackFromDisclaimer} />
            </motion.div>
          )}
          {screen === "quiz" && (
            <motion.div key={`quiz-${currentQuestion}`} {...pageTransition}>
              <QuizQuestion
                question={quizQuestions[currentQuestion]!}
                current={currentQuestion + 1}
                total={quizQuestions.length}
                onAnswer={handleAnswer}
                onBack={handleBackFromQuiz}
              />
            </motion.div>
          )}
          {screen === "sprinterCheck" && (
            <motion.div key="sprinterCheck" {...pageTransition}>
              <SprintCheck onAnswer={handleSprinterAnswer} onBack={handleBackFromSprintCheck} />
            </motion.div>
          )}
          {screen === "email" && (
            <motion.div key="email" {...pageTransition}>
              <EmailCapture
                initialName={userName}
                initialEmail={userEmail}
                onVerificationStart={({ name, email }) => {
                  if (!scoringResult) return;
                  saveAssessmentHandoff({
                    role: quizState.role,
                    archetype_id: scoringResult.archetype.id,
                    archetype_name: scoringResult.archetype.name,
                    email,
                    name,
                    result_data: scoringResult,
                  });
                }}
                onSubmit={handleEmailSubmit}
                onGoogleSignIn={handleGoogleSignIn}
              />
            </motion.div>
          )}
          {screen === "results" && scoringResult && (
            <motion.div key="results" {...pageTransition}>
              <ResultsScreen
                result={scoringResult}
                role={quizState.role}
                email={userEmail}
                name={userName}
                onRetake={handleRetake}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Index;
