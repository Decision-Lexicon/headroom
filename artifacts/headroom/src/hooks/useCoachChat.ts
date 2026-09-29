import { useEffect, useRef, useState } from "react";
import { headroomApi } from "@/lib/headroom-api";
import { withTimezone } from "@/lib/reviewAccess";
import type { CoachReport } from "@/lib/generateCoachPDF";

export interface CoachMessage {
  id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string | null;
  parts: { tool_calls?: { function: { arguments: string; name: string } }[] } | null;
  created_at: string;
  request_id?: string | null;
  reply_to_id?: string | null;
}

interface PendingTurn {
  requestId: string;
  optimisticId: string;
  text: string;
  createdAt: string;
}

interface Suggestion { event_id: string; action: string; title: string; rationale: string }

const UNAVAILABLE = "The coach is temporarily unavailable. Please retry your message safely.";
const UNCONFIRMED = "We couldn't confirm the coach's response. Retry safely without sending your message twice.";
const storageKey = (email: string) => `headroom:coach-pending:${email.toLowerCase()}`;

function readPending(email: string): PendingTurn | null {
  try {
    const raw = sessionStorage.getItem(storageKey(email));
    if (!raw) return null;
    const turn: PendingTurn = JSON.parse(raw);
    return typeof turn.text === "string" && turn.text.length > 0
      && typeof turn.requestId === "string" && /^[0-9a-f-]{36}$/i.test(turn.requestId)
      && typeof turn.optimisticId === "string" && typeof turn.createdAt === "string"
      ? turn : null;
  } catch {
    return null;
  }
}

function writePending(email: string, turn: PendingTurn) {
  try {
    sessionStorage.setItem(storageKey(email), JSON.stringify(turn));
  } catch {
    // In-memory retry still works when browser storage is disabled.
  }
}

function clearPending(email: string, requestId: string) {
  try {
    if (readPending(email)?.requestId === requestId) sessionStorage.removeItem(storageKey(email));
  } catch {
    // Storage may be unavailable in privacy-restricted browsers.
  }
}

function optimisticMessage(turn: PendingTurn): CoachMessage {
  return { id: turn.optimisticId, role: "user", content: turn.text, parts: null, created_at: turn.createdAt };
}

export function useCoachChat(email: string | null) {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<PendingTurn | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const activeEmail = useRef(email);
  activeEmail.current = email;

  useEffect(() => {
    const saved = email ? readPending(email) : null;
    setMessages(saved ? [optimisticMessage(saved)] : []);
    setInput("");
    setPending(saved);
    setRetryError(saved ? UNCONFIRMED : null);
  }, [email]);

  const loadHistory = (history: CoachMessage[]) => {
    if (!email) return;
    const saved = readPending(email);
    if (saved && history.some((m) => m.role === "user" && m.request_id === saved.requestId)) {
      clearPending(email, saved.requestId);
      setPending(null);
      setRetryError(null);
      setMessages(history);
    } else if (saved) {
      setPending(saved);
      setRetryError(UNCONFIRMED);
      setMessages([...history, optimisticMessage(saved)]);
    } else {
      setMessages(history);
    }
  };

  const submit = async (turn: PendingTurn) => {
    if (!email || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setRetryError(null);
    try {
      const { data, error } = await headroomApi.functions.invoke("coach-chat", {
        body: withTimezone({ email, message: turn.text, requestId: turn.requestId }),
      });
      if (error) throw error;
      const reply = typeof data?.reply === "string" ? data.reply.trim() : "";
      const savedId = typeof data?.saved_message_id === "string" ? data.saved_message_id : "";
      if (!reply || !savedId) throw new Error("Coach response was incomplete.");
      if (activeEmail.current !== email) return;
      const calls = [
        ...((data?.suggestions ?? []) as Suggestion[]).map((s) => ({ function: { name: "propose_schedule_edit", arguments: JSON.stringify(s) } })),
        ...((data?.reports ?? []) as CoachReport[]).map((r) => ({ function: { name: "generate_pdf_report", arguments: JSON.stringify(r) } })),
      ];
      setMessages((current) => [
        ...current.filter((m) => m.id !== turn.optimisticId),
        ...(current.some((m) => m.id === savedId) ? [] : [{
          id: savedId, role: "user" as const, content: turn.text, parts: null, created_at: turn.createdAt,
        }]),
        ...(current.some((m) => m.reply_to_id === savedId) ? [] : [{
          id: `reply-${savedId}`, role: "assistant" as const, content: reply,
          parts: calls.length ? { tool_calls: calls } : null, created_at: new Date().toISOString(), reply_to_id: savedId,
        }]),
      ]);
      setPending(null);
    } catch (error) {
      if (activeEmail.current === email) {
        setRetryError(error instanceof Error && error.message === UNAVAILABLE
          ? "Coach is temporarily unavailable. Retry your message safely when you're ready."
          : UNCONFIRMED);
      }
    } finally {
      inFlight.current = false;
      if (activeEmail.current === email) setSending(false);
    }
  };

  const send = () => {
    const text = input.trim();
    if (!text || !email || inFlight.current || pending) return;
    const turn = {
      requestId: crypto.randomUUID(),
      optimisticId: `tmp-${crypto.randomUUID()}`,
      text,
      createdAt: new Date().toISOString(),
    };
    writePending(email, turn);
    setPending(turn);
    setMessages((current) => [...current, optimisticMessage(turn)]);
    setInput("");
    void submit(turn);
  };

  const retry = () => {
    if (pending) void submit(pending);
  };

  return { messages, loadHistory, input, setInput, sending, pending, retryError, send, retry };
}