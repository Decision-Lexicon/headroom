import crypto from "node:crypto";
import type { Server } from "node:http";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as oidc from "openid-client";
import {
  assessmentCompletions,
  calendarConnections,
  calendarEvents,
  cltAnalyses,
  coachMessages,
  dashboardCheckins,
  db,
  emailAuthCodesTable,
  interventions,
  pool,
  rateLimitEvents,
  sessionsTable,
  usersTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { createSession } from "../lib/auth";

const { createCompletion } = vi.hoisted(() => ({
  createCompletion: vi.fn<(...args: any[]) => Promise<any>>(),
}));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: createCompletion } };
  },
}));

// Keep the real HTTP routes and session storage, but never discover or call an
// external identity provider in this regression suite.
vi.mock("openid-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("openid-client")>();
  return {
    ...actual,
    discovery: vi.fn(),
    authorizationCodeGrant: vi.fn(),
    buildAuthorizationUrl: vi.fn(),
    buildEndSessionUrl: vi.fn(),
  };
});

// These are database-backed API tests, not email delivery tests. Run only against
// the development/test database; all inserted records have a unique run prefix.
if (!process.env.DATABASE_URL || process.env.REPLIT_DEPLOYMENT || process.env.NODE_ENV === "production") {
  throw new Error("API regression tests require a development/test DATABASE_URL.");
}

const run = crypto.randomUUID();
const email = (name: string) => `api-test-${run}-${name}@example.test`;
const owner = email("owner");
const other = email("other");
const singleUse = email("single-use");
const loggingOut = email("logout");
const expired = email("expired");
const locked = email("locked");
const rateEmail = email("rate");
const cooldownEmail = email("cooldown");
const ipEmail = email("ip");
const googleEmail = email("google");
const unverifiedGoogleEmail = email("unverified-google");
const coachEmail = email("coach-retry");
const coachConcurrentEmail = email("coach-concurrent");
const coachOtherEmail = email("coach-other");
const coachMixedEmail = email("coach-mixed");
const actionsEmail = email("actions");
const ip = `test-${run}`;
const code = "482713";
const reviewerCode = `review-${run}`;
const createdEmails = new Set([owner, other, singleUse, loggingOut, expired, locked, rateEmail, cooldownEmail, ipEmail, googleEmail, unverifiedGoogleEmail, coachEmail, coachConcurrentEmail, coachOtherEmail, coachMixedEmail, actionsEmail]);
const sessionIds = new Set<string>();
let server: Server;
let base: string;

type ApiResponse = { status: number; body: any; cookie: string | null; location: string | null };

async function request(path: string, body?: Record<string, unknown>, cookie?: string, testIp?: string): Promise<ApiResponse> {
  const response = await fetch(`${base}/api${path}`, {
    method: body === undefined ? "GET" : "POST",
    redirect: "manual",
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(cookie ? { cookie } : {}),
      ...(testIp ? { "x-forwarded-for": testIp } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text && response.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : text,
    cookie: response.headers.get("set-cookie"),
    location: response.headers.get("location"),
  };
}

function rememberCookie(response: ApiResponse) {
  const sid = response.cookie?.match(/(?:^|,\s*)sid=([^;]+)/)?.[1];
  expect(sid).toBeTruthy();
  sessionIds.add(sid!);
  return `sid=${sid}`;
}

function cookieValue(response: ApiResponse, name: string) {
  const match = response.cookie?.match(new RegExp(`(?:^|,\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

const googleCookies = (returnTo = "/dashboard") =>
  `google_code_verifier=verifier; google_nonce=nonce; google_state=expected-state; google_return_to=${encodeURIComponent(returnTo)}`;

const unsafeReturnPaths = [
  "//evil.example/path",
  "/\\evil.example/path",
  "/dashboard\\evil.example",
  "\\\\evil.example",
  "https://evil.example/path",
  "/\t/evil.example/path",
  "/\n/evil.example/path",
  "/\r/evil.example/path",
  "/ /evil.example/path",
  "/\u0000/evil.example/path",
  "/\u007f/evil.example/path",
  "/safe/..//evil.example/path",
  "/%2e%2e//evil.example/path",
];

function mockGoogleClaims(claims: Record<string, unknown>) {
  vi.mocked(oidc.authorizationCodeGrant).mockResolvedValue({
    claims: () => claims,
    access_token: "mock-google-access-token",
    refresh_token: "mock-google-refresh-token",
    expiresIn: () => 3600,
  } as unknown as Awaited<ReturnType<typeof oidc.authorizationCodeGrant>>);
}

async function challenge(address: string, options: { expired?: boolean; attempts?: number; recent?: boolean } = {}) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = await promisify(crypto.scrypt)(code, salt, 32) as Buffer;
  await db.insert(emailAuthCodesTable).values({
    email: address,
    codeHash: hash.toString("hex"),
    hashSalt: salt,
    firstName: "Test",
    expiresAt: new Date(Date.now() + (options.expired ? -1000 : 15 * 60_000)),
    lastRequestedAt: new Date(Date.now() - (options.recent ? 0 : 61_000)),
    attempts: options.attempts ?? 0,
    requestIp: ip,
  });
}

async function signIn(address: string) {
  await challenge(address);
  const result = await request("/email-auth/verify", { email: address, code });
  expect(result.status).toBe(200);
  return rememberCookie(result);
}

async function saveCoachProfile(address: string) {
  await db.insert(assessmentCompletions).values({
    email: address,
    name: "Test",
    role: "individual",
    archetypeId: "conductor",
    archetypeName: "The Conductor",
    resultData: {
      burnoutRisk: { label: "Moderate" },
      dimensionScores: [{ code: "E", score: 18 }],
      recommendations: ["Protect a focus block"],
    },
  });
}

beforeAll(async () => {
  process.env.HEADROOM_REVIEW_CODE = reviewerCode;
  process.env.GOOGLE_CLIENT_ID ||= "test-google-client";
  process.env.GOOGLE_CLIENT_SECRET ||= "test-google-secret";
  const { default: app } = await import("../app");
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind a port.");
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  const emails = [...createdEmails];
  // Only remove records from this run. Never truncate shared development tables.
  await db.delete(calendarEvents).where(inArray(calendarEvents.email, emails));
  await db.delete(calendarConnections).where(inArray(calendarConnections.email, emails));
  await db.delete(cltAnalyses).where(inArray(cltAnalyses.email, emails));
  await db.delete(interventions).where(inArray(interventions.email, emails));
  await db.delete(coachMessages).where(inArray(coachMessages.email, emails));
  await db.delete(dashboardCheckins).where(inArray(dashboardCheckins.email, emails));
  await db.delete(assessmentCompletions).where(inArray(assessmentCompletions.email, emails));
  await db.delete(emailAuthCodesTable).where(inArray(emailAuthCodesTable.email, emails));
  await db.delete(usersTable).where(inArray(usersTable.email, emails));
  await db.delete(rateLimitEvents).where(inArray(rateLimitEvents.identifier, [...emails, ip, `${ip}-reviewer`]));
  if (sessionIds.size) await db.delete(sessionsTable).where(inArray(sessionsTable.sid, [...sessionIds]));
  delete process.env.HEADROOM_REVIEW_CODE;
  await pool.end();
});

describe("Google sign-in start regressions", () => {
  function mockAuthorizationStart() {
    vi.mocked(oidc.discovery).mockResolvedValue({} as oidc.Configuration);
    vi.mocked(oidc.buildAuthorizationUrl).mockReset();
    vi.mocked(oidc.buildAuthorizationUrl).mockReturnValue(
      new URL("https://mock-google.example/authorize"),
    );
  }

  it("sends a PKCE challenge, state, nonce, and the correct callback URI to Google", async () => {
    mockAuthorizationStart();
    const result = await request("/google/login?returnTo=%2Fdashboard%3Ftab%3Dcalendar");
    expect(result.status).toBe(302);
    expect(result.location).toBe("https://mock-google.example/authorize");
    const verifier = cookieValue(result, "google_code_verifier");
    const state = cookieValue(result, "google_state");
    const nonce = cookieValue(result, "google_nonce");
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,}$/);
    expect(state).toBeTruthy();
    expect(nonce).toBeTruthy();
    expect(cookieValue(result, "google_return_to")).toBe("/dashboard?tab=calendar");
    expect(result.cookie).toMatch(/google_code_verifier=[^;]+; Max-Age=600; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax/);
    expect(oidc.buildAuthorizationUrl).toHaveBeenCalledTimes(1);
    expect(oidc.buildAuthorizationUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        redirect_uri: `https://${new URL(base).host}/api/google/callback`,
        scope: "openid email profile",
        code_challenge_method: "S256",
        code_challenge: crypto.createHash("sha256").update(verifier!).digest("base64url"),
        state,
        nonce,
        prompt: "select_account",
      }),
    );
    expect(oidc.authorizationCodeGrant).not.toHaveBeenCalled();
  });

  it.each(unsafeReturnPaths)("replaces an unsafe returnTo with the local root: %s", async (returnTo) => {
    mockAuthorizationStart();
    const result = await request(`/google/login?returnTo=${encodeURIComponent(returnTo)}`);
    expect(result.status).toBe(302);
    expect(cookieValue(result, "google_return_to")).toBe("/");
    expect(oidc.buildAuthorizationUrl).toHaveBeenCalledTimes(1);
  });

  it("does not start Google sign-in or set cookies when configuration is missing", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    vi.mocked(oidc.discovery).mockClear();
    vi.mocked(oidc.buildAuthorizationUrl).mockClear();
    try {
      const result = await request("/google/login?returnTo=%2Fdashboard");
      expect(result.status).toBe(503);
      expect(result.body).toMatch(/not configured/i);
      expect(result.cookie).toBeNull();
      expect(result.location).toBeNull();
      expect(oidc.discovery).not.toHaveBeenCalled();
      expect(oidc.buildAuthorizationUrl).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("Google callback and logout regressions", () => {
  it("rejects expired state cookies before contacting the provider", async () => {
    vi.mocked(oidc.authorizationCodeGrant).mockClear();
    const result = await request(
      "/google/callback?code=mock-code&state=expected-state",
      undefined,
      "google_code_verifier=verifier; google_nonce=nonce; google_return_to=%2Fdashboard",
    );
    expect(result.status).toBe(400);
    expect(result.body).toMatch(/session expired/i);
    expect(result.cookie).toContain("google_code_verifier=;");
    expect(result.cookie).toContain("google_return_to=;");
    expect(result.cookie).not.toMatch(/(?:^|,\s*)sid=/);
    expect(oidc.authorizationCodeGrant).not.toHaveBeenCalled();
  });

  it("rejects a mismatched state without creating a user or session", async () => {
    vi.mocked(oidc.discovery).mockResolvedValue({} as oidc.Configuration);
    vi.mocked(oidc.authorizationCodeGrant).mockImplementation(async (_config, url, checks) => {
      const callback = url instanceof URL ? url : new URL(url.url);
      if (callback.searchParams.get("state") !== checks?.expectedState) throw new Error("state mismatch");
      return {
        claims: () => ({ sub: `google-${run}`, email: googleEmail, email_verified: true }),
        expiresIn: () => 3600,
      } as unknown as Awaited<ReturnType<typeof oidc.authorizationCodeGrant>>;
    });
    const result = await request("/google/callback?code=mock-code&state=wrong-state", undefined, googleCookies());
    expect(result.status).toBe(400);
    expect(result.body).toMatch(/not completed/i);
    expect(result.cookie).toContain("google_state=;");
    expect(result.cookie).not.toMatch(/(?:^|,\s*)sid=/);
    expect(oidc.authorizationCodeGrant).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ searchParams: expect.any(URLSearchParams) }),
      expect.objectContaining({
        pkceCodeVerifier: "verifier",
        expectedNonce: "nonce",
        expectedState: "expected-state",
        idTokenExpected: true,
      }),
    );
    expect(await db.select().from(usersTable).where(eq(usersTable.email, googleEmail))).toHaveLength(0);
  });

  it("rejects an unverified Google email without saving a user or session", async () => {
    mockGoogleClaims({ sub: `google-${run}-unverified`, email: unverifiedGoogleEmail, email_verified: false });
    const result = await request("/google/callback?code=mock-code&state=expected-state", undefined, googleCookies());
    expect(result.status).toBe(400);
    expect(result.body).toMatch(/verified email/i);
    expect(result.cookie).toContain("google_return_to=;");
    expect(result.cookie).not.toMatch(/(?:^|,\s*)sid=/);
    expect(await db.select().from(usersTable).where(eq(usersTable.email, unverifiedGoogleEmail))).toHaveLength(0);
  });

  it("creates a Google session and redirects to the saved local path", async () => {
    mockGoogleClaims({
      sub: `google-${run}`,
      email: googleEmail.toUpperCase(),
      email_verified: true,
      given_name: "Google",
      family_name: "Tester",
      picture: "https://example.test/avatar.png",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const result = await request("/google/callback?code=mock-code&state=expected-state", undefined, googleCookies("/dashboard?tab=calendar"));
    expect(result.status).toBe(302);
    expect(result.location).toBe("/dashboard?tab=calendar");
    expect(result.cookie).toContain("google_state=;");
    const cookie = rememberCookie(result);
    const [row] = await db.select().from(sessionsTable).where(eq(sessionsTable.sid, cookie.slice(4)));
    expect(row.sess).toMatchObject({
      provider: "google",
      user: { email: googleEmail, firstName: "Google", lastName: "Tester", profileImageUrl: "https://example.test/avatar.png" },
      access_token: "mock-google-access-token",
      refresh_token: "mock-google-refresh-token",
    });
    expect((await request("/auth/user", undefined, cookie)).body.user.email).toBe(googleEmail);

    vi.mocked(oidc.buildEndSessionUrl).mockClear();
    const logout = await request("/logout?returnTo=https%3A%2F%2Fevil.example%2F", undefined, cookie);
    expect(logout.status).toBe(302);
    expect(logout.location).toBe("/");
    expect(logout.cookie).toMatch(/sid=;/);
    expect(await db.select().from(sessionsTable).where(eq(sessionsTable.sid, cookie.slice(4)))).toHaveLength(0);
    expect(oidc.buildEndSessionUrl).not.toHaveBeenCalled();
  });

  it.each(unsafeReturnPaths)("keeps the Google callback on this site for an unsafe return path: %s", async (returnTo) => {
    const address = email("unsafe-google-return");
    createdEmails.add(address);
    mockGoogleClaims({
      sub: `google-${run}-unsafe-return`,
      email: address,
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const result = await request(
      "/google/callback?code=mock-code&state=expected-state",
      undefined,
      googleCookies(returnTo),
    );
    expect(result.status).toBe(302);
    expect(result.location).toBe("/");
    expect(result.location).not.toMatch(/^https?:\/\//i);
    expect(result.cookie).toContain("google_return_to=;");
  });

  it("keeps anonymous and protocol-relative logout redirects on this site", async () => {
    for (const returnTo of unsafeReturnPaths) {
      const result = await request(`/logout?returnTo=${encodeURIComponent(returnTo)}`);
      expect(result.status).toBe(302);
      expect(result.location).toBe("/");
    }
  });

  it("keeps the Replit end-session return URL local after URL normalization", async () => {
    vi.stubEnv("REPL_ID", "security-test-client");
    vi.mocked(oidc.discovery).mockResolvedValue({} as oidc.Configuration);
    vi.mocked(oidc.buildEndSessionUrl).mockReturnValue(new URL("https://mock-replit.example/logout"));
    try {
      for (const returnTo of [...unsafeReturnPaths, "/dashboard?tab=calendar#actions"]) {
        const sid = await createSession({
          user: { id: `redirect-${run}`, email: null, firstName: null, lastName: null, profileImageUrl: null },
          provider: "replit",
        });
        sessionIds.add(sid);
        vi.mocked(oidc.buildEndSessionUrl).mockClear();
        const response = await request(`/logout?returnTo=${encodeURIComponent(returnTo)}`, undefined, `sid=${sid}`);
        expect(response.status).toBe(302);
        expect(response.location).toBe("https://mock-replit.example/logout");
        expect(oidc.buildEndSessionUrl).toHaveBeenCalledTimes(1);
        const options = vi.mocked(oidc.buildEndSessionUrl).mock.calls[0][1];
        const returnUri = options instanceof URLSearchParams
          ? options.get("post_logout_redirect_uri")
          : options?.post_logout_redirect_uri;
        const destination = new URL(String(returnUri));
        expect(destination.origin).toBe(`https://${new URL(base).host}`);
        expect(destination.pathname).toBe(returnTo.startsWith("/dashboard?") ? "/dashboard" : "/");
        if (returnTo.startsWith("/dashboard?")) {
          expect(destination.search).toBe("?tab=calendar");
          expect(destination.hash).toBe("#actions");
        }
        expect(await db.select().from(sessionsTable).where(eq(sessionsTable.sid, sid))).toHaveLength(0);
      }
    } finally {
      vi.unstubAllEnvs();
      vi.mocked(oidc.buildEndSessionUrl).mockReset();
    }
  });
});

describe("email code and session regressions", () => {
  it("leaves no coach message after provider failure and saves one complete exchange on retry", async () => {
    const cookie = await signIn(coachEmail);
    await saveCoachProfile(coachEmail);
    const [connection] = await db.insert(calendarConnections).values({ email: coachEmail, provider: "ics" }).returning();
    await db.insert(calendarEvents).values({
      email: coachEmail, connectionId: connection.id, source: "ics", title: "Focus planning meeting",
      startsAt: new Date(Date.now() + 86400000), endsAt: new Date(Date.now() + 90000000),
    });
    const coachData = await request("/headroom/functions/get-coach-data", {}, cookie);
    expect(coachData.body.profile.archetype_name).toBe("The Conductor");
    expect(coachData.body.connections).toHaveLength(1);
    const path = "/headroom/functions/coach-chat";
    const payload = { message: "How can I focus today?", requestId: crypto.randomUUID() };
    expect((await request(path, { message: payload.message }, cookie)).status).toBe(400);
    createCompletion.mockRejectedValueOnce(new Error("private provider failure detail"));

    const failed = await request(path, payload, cookie);
    expect(failed.status).toBe(503);
    expect(failed.body.error).toMatch(/temporarily unavailable.*retry/i);
    expect(failed.body.error).not.toContain("private provider failure detail");
    expect(await db.select().from(coachMessages).where(eq(coachMessages.email, coachEmail))).toHaveLength(0);
    expect((await request("/headroom/functions/get-coach-data", {}, cookie)).body.messages).toHaveLength(0);

    createCompletion.mockResolvedValueOnce({ choices: [{ message: { content: "Protect one focus block." } }] });
    const retried = await request(path, payload, cookie);
    expect(retried.status).toBe(200);
    expect(retried.body.reply).toBe("Protect one focus block.");
    const messages = await db.select().from(coachMessages).where(eq(coachMessages.email, coachEmail)).orderBy(coachMessages.createdAt);
    expect(messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: "user", content: payload.message },
      { role: "assistant", content: retried.body.reply },
    ]);
    expect(retried.body.saved_message_id).toBe(messages[0].id);
    expect(createCompletion).toHaveBeenCalledTimes(2);
    expect(createCompletion.mock.calls[1][0].messages).toEqual(expect.arrayContaining([
      { role: "user", content: payload.message },
    ]));
    expect(createCompletion.mock.calls[1][0].messages.filter((item: { role: string; content: string }) => item.role === "user")).toHaveLength(1);
    const system = createCompletion.mock.calls[1][0].messages[0].content as string;
    expect(system).toContain('"archetype_name":"The Conductor"');
    expect(system).toContain("Focus planning meeting");
    expect(system).toContain('"connected":true');

    // A response can be lost after commit. The same request ID returns the original
    // saved turn without contacting the provider or writing another exchange.
    const replayed = await request(path, payload, cookie);
    expect(replayed.status).toBe(200);
    expect(replayed.body).toEqual(retried.body);
    expect(createCompletion).toHaveBeenCalledTimes(2);
    expect(await db.select().from(coachMessages).where(eq(coachMessages.email, coachEmail))).toHaveLength(2);
    expect((await request(path, { ...payload, message: "different message" }, cookie)).status).toBe(409);

    createCompletion.mockResolvedValueOnce({ choices: [{ message: { content: "Another focus block." } }] });
    const newTurn = await request(path, { ...payload, requestId: crypto.randomUUID() }, cookie);
    expect(newTurn.status).toBe(200);
    expect(newTurn.body.saved_message_id).not.toBe(retried.body.saved_message_id);
    expect(await db.select().from(coachMessages).where(eq(coachMessages.email, coachEmail))).toHaveLength(4);

    const otherCookie = await signIn(coachOtherEmail);
    await saveCoachProfile(coachOtherEmail);
    await db.insert(calendarEvents).values({
      email: coachOtherEmail, connectionId: crypto.randomUUID(), source: "ics", title: "Disconnected old meeting",
      startsAt: new Date(Date.now() + 86400000), endsAt: new Date(Date.now() + 90000000),
    });
    createCompletion.mockResolvedValueOnce({ choices: [{ message: { content: "Another account's reply." } }] });
    const otherTurn = await request(path, payload, otherCookie);
    expect(otherTurn.status).toBe(200);
    expect(otherTurn.body.saved_message_id).not.toBe(retried.body.saved_message_id);
    const otherSystem = createCompletion.mock.calls.at(-1)?.[0].messages[0].content as string;
    expect(otherSystem).toContain('"connected":false');
    expect(otherSystem).not.toContain("Focus planning meeting");
    expect(otherSystem).not.toContain("Disconnected old meeting");
  });

  it("commits only one coach exchange for concurrent retries with the same request ID", async () => {
    const cookie = await signIn(coachConcurrentEmail);
    await saveCoachProfile(coachConcurrentEmail);
    const payload = { message: "What should I do first?", requestId: crypto.randomUUID() };
    createCompletion.mockResolvedValue({ choices: [{ message: { content: "Start with one task." } }] });
    const [first, second] = await Promise.all([
      request("/headroom/functions/coach-chat", payload, cookie),
      request("/headroom/functions/coach-chat", payload, cookie),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.saved_message_id).toBe(first.body.saved_message_id);
    expect(second.body.reply).toBe(first.body.reply);
    const saved = await db.select().from(coachMessages).where(eq(coachMessages.email, coachConcurrentEmail));
    expect(saved.map((row) => row.role).sort()).toEqual(["assistant", "user"]);
    expect(saved.find((row) => row.role === "assistant")?.replyToId).toBe(first.body.saved_message_id);
    createCompletion.mockReset();
  });

  it("does not claim a concurrent coach turn was unsaved when one provider request fails", async () => {
    const cookie = await signIn(coachMixedEmail);
    const payload = { message: "Can you help me plan?", requestId: crypto.randomUUID() };
    createCompletion.mockClear();
    const blocked = await request("/headroom/functions/coach-chat", payload, cookie);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatch(/complete your Headroom assessment/i);
    expect(createCompletion).not.toHaveBeenCalled();
    await saveCoachProfile(coachMixedEmail);
    let started = 0;
    let release!: () => void;
    const bothStarted = new Promise<void>((resolve) => { release = resolve; });
    createCompletion.mockImplementation(async () => {
      const attempt = ++started;
      if (attempt === 2) release();
      await bothStarted;
      if (attempt === 1) throw new Error("provider request failed");
      return { choices: [{ message: { content: "Plan one step at a time." } }] };
    });
    const results = await Promise.all([
      request("/headroom/functions/coach-chat", payload, cookie),
      request("/headroom/functions/coach-chat", payload, cookie),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 503]);
    const failed = results.find((result) => result.status === 503)!;
    const succeeded = results.find((result) => result.status === 200)!;
    expect(failed.body.error).not.toMatch(/not saved/i);
    const replay = await request("/headroom/functions/coach-chat", payload, cookie);
    expect(replay.body).toEqual(succeeded.body);
    expect(started).toBe(2);
    expect(await db.select().from(coachMessages).where(eq(coachMessages.email, coachMixedEmail))).toHaveLength(2);
    createCompletion.mockReset();
  });

  it("rejects an expired code without creating a session", async () => {
    await challenge(expired, { expired: true });
    const result = await request("/email-auth/verify", { email: expired, code });
    expect(result.status).toBe(401);
    expect(result.cookie).toBeNull();
    expect(await db.select().from(usersTable).where(eq(usersTable.email, expired))).toHaveLength(0);
  });

  it("counts wrong attempts and locks the challenge after five, including the correct code", async () => {
    await challenge(locked);
    for (let n = 1; n <= 5; n++) {
      expect((await request("/email-auth/verify", { email: locked, code: "000000" })).status).toBe(401);
      const [row] = await db.select().from(emailAuthCodesTable).where(eq(emailAuthCodesTable.email, locked));
      expect(row.attempts).toBe(n);
    }
    expect((await request("/email-auth/verify", { email: locked, code })).status).toBe(401);
    expect(await db.select().from(usersTable).where(eq(usersTable.email, locked))).toHaveLength(0);
  });

  it("consumes a code once and gives the verified account its own session", async () => {
    await challenge(singleUse);
    const verified = await request("/email-auth/verify", { email: singleUse.toUpperCase(), code });
    expect(verified.status).toBe(200);
    expect(verified.body.user.email).toBe(singleUse);
    const cookie = rememberCookie(verified);
    expect((await request("/auth/user", undefined, cookie)).body.user.email).toBe(singleUse);
    expect((await request("/email-auth/verify", { email: singleUse, code })).status).toBe(401);
    expect(await db.select().from(emailAuthCodesTable).where(eq(emailAuthCodesTable.email, singleUse))).toHaveLength(0);
  });

  it("enforces resend cooldown, per-email and per-IP request limits before email delivery", async () => {
    await challenge(cooldownEmail, { recent: true });
    const cooldown = await request("/email-auth/request", { email: cooldownEmail }, undefined, ip);
    expect(cooldown.status).toBe(429);
    expect(cooldown.body.error).toMatch(/wait/i);
    await db.insert(rateLimitEvents).values(
      Array.from({ length: 3 }, () => ({
        identifier: rateEmail, action: "email-auth-request",
        createdAt: new Date(Date.now() - 61_000),
      })),
    );
    const emailLimited = await request("/email-auth/request", { email: rateEmail }, undefined, ip);
    expect(emailLimited.status).toBe(429);
    expect(emailLimited.body.error).toMatch(/too many/i);
    await db.insert(rateLimitEvents).values(
      Array.from({ length: 10 }, () => ({ identifier: ip, action: "email-auth-ip" })),
    );
    const ipLimited = await request("/email-auth/request", { email: ipEmail }, undefined, ip);
    expect(ipLimited.status).toBe(429);
    expect(ipLimited.body.error).toMatch(/too many/i);
    expect(await db.select().from(emailAuthCodesTable).where(eq(emailAuthCodesTable.email, ipEmail))).toHaveLength(0);
  });

  it("isolates dashboard, calendar, and coach reads and writes by session", async () => {
    const ownerCookie = await signIn(owner);
    const otherCookie = await signIn(other);

    const write = (path: string, body: Record<string, unknown>, cookie?: string) => request(path, body, cookie);
    const dashboard = "/headroom/table/dashboard_checkins";
    const assessment = "/headroom/functions/log-assessment";
    const calendar = "/headroom/functions/ingest-ics";
    const coach = "/headroom/functions/coach-chat";
    const foreign = { email: other };
    for (const path of [dashboard, assessment, calendar, coach]) {
      expect((await write(path, foreign)).status).toBe(401);
      expect((await write(path, foreign, ownerCookie)).status).toBe(403);
    }
    expect((await write(dashboard, { email: owner }, ownerCookie)).status).toBe(200);
    expect((await write(assessment, { role: "tester", archetype_id: "a", archetype_name: "A", email: owner }, ownerCookie)).status).toBe(200);
    expect((await write(dashboard, { email: other }, otherCookie)).status).toBe(200);
    const ownerDashboard = await write("/headroom/functions/get-user-dashboard", { email: owner }, ownerCookie);
    const otherDashboard = await write("/headroom/functions/get-user-dashboard", { email: other }, otherCookie);
    expect(ownerDashboard.body.checkins).toHaveLength(1);
    expect(ownerDashboard.body.completions).toHaveLength(1);
    expect(otherDashboard.body.checkins).toHaveLength(1);
    expect(otherDashboard.body.completions).toHaveLength(0);
    expect((await write("/headroom/functions/get-user-dashboard", foreign, ownerCookie)).status).toBe(403);

    await db.insert(calendarConnections).values({ email: other, provider: "ics" });
    await db.insert(coachMessages).values({ email: other, role: "user", content: "private coach history" });
    const [otherIntervention] = await db.insert(interventions).values({
      email: other, kind: "focus", title: "Private suggestion",
    }).returning();
    const ownerCoach = await write("/headroom/functions/get-coach-data", { email: owner }, ownerCookie);
    const otherCoach = await write("/headroom/functions/get-coach-data", foreign, otherCookie);
    expect(ownerCoach.body.connections).toHaveLength(0);
    expect(ownerCoach.body.messages).toHaveLength(0);
    expect(otherCoach.body.connections).toHaveLength(1);
    expect(otherCoach.body.messages).toHaveLength(1);
    expect((await write("/headroom/functions/get-coach-data", foreign, ownerCookie)).status).toBe(403);
    expect((await write("/headroom/functions/disconnect-calendar", foreign, ownerCookie)).status).toBe(403);
    expect((await write(`/headroom/interventions/${otherIntervention.id}`, { status: "done" }, ownerCookie)).status).toBe(404);
    expect((await write(`/headroom/interventions/${otherIntervention.id}`, { status: "done" }, otherCookie)).status).toBe(200);
    expect((await write("/headroom/functions/disconnect-calendar", { email: owner }, ownerCookie)).status).toBe(200);
    expect(await db.select().from(calendarConnections).where(eq(calendarConnections.email, other))).toHaveLength(1);
    expect(await db.select().from(coachMessages).where(eq(coachMessages.email, other))).toHaveLength(1);
    expect(await db.select().from(dashboardCheckins).where(eq(dashboardCheckins.email, other))).toHaveLength(1);
  });

  it("persists Action Center resolutions through reloads and calendar re-scoring", async () => {
    const cookie = await signIn(actionsEmail);
    const [connection] = await db.insert(calendarConnections).values({ email: actionsEmail, provider: "ics" }).returning();
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 1);
    start.setUTCHours(10, 0, 0, 0);
    const secondStart = new Date(start.getTime() + 3600000);
    const makeEvents = () => db.insert(calendarEvents).values([
      { email: actionsEmail, connectionId: connection.id, source: "ics", title: "Planning meeting", startsAt: start, endsAt: secondStart },
      { email: actionsEmail, connectionId: connection.id, source: "ics", title: "Review meeting", startsAt: secondStart, endsAt: new Date(secondStart.getTime() + 3600000) },
    ]);
    await makeEvents();

    const sync = () => request("/headroom/functions/sync-calendar", { email: actionsEmail, timeZone: "UTC" }, cookie);
    const load = () => request("/headroom/functions/get-coach-data", { email: actionsEmail, timeZone: "UTC" }, cookie);
    expect((await sync()).status).toBe(200);
    const initial = await load();
    expect(initial.status).toBe(200);
    expect(initial.body.interventions.length).toBeGreaterThan(0);
    const selected = initial.body.interventions[0];
    expect((await request(`/headroom/interventions/${selected.id}`, { status: "done" }, cookie)).status).toBe(200);
    const savedDone = (await db.select().from(interventions).where(eq(interventions.email, actionsEmail))).find((item) => item.id === selected.id);
    expect(savedDone?.status).toBe("done");
    expect(savedDone?.resolvedAt).not.toBeNull();
    expect((await load()).body.interventions.some((item: { id: string }) => item.id === selected.id)).toBe(false);

    // A provider refresh may replace event database IDs even when its meetings are unchanged.
    await db.delete(calendarEvents).where(eq(calendarEvents.email, actionsEmail));
    await makeEvents();
    expect((await sync()).status).toBe(200);
    const rescored = await load();
    expect(rescored.body.interventions.some((item: { kind: string; title: string; target_date: string; action_label: string }) =>
      item.kind === selected.kind && item.title === selected.title &&
      item.target_date === selected.target_date && item.action_label === selected.action_label,
    )).toBe(false);

    const targetDate = start.toISOString().slice(0, 10);
    for (const status of ["dismissed", "snoozed"] as const) {
      const [item] = await db.insert(interventions).values({ email: actionsEmail, kind: "pattern", title: `Test ${status}`, targetDate }).returning();
      expect((await request(`/headroom/interventions/${item.id}`, { status }, cookie)).status).toBe(200);
      const saved = (await db.select().from(interventions).where(eq(interventions.id, item.id)))[0];
      expect(saved.status).toBe(status);
      expect(saved.resolvedAt).not.toBeNull();
      expect(status === "snoozed" ? saved.snoozedUntil : saved.snoozedUntil === null).toBeTruthy();
      expect((await load()).body.interventions.some((action: { id: string }) => action.id === item.id)).toBe(false);
      if (status === "snoozed") {
        await db.update(interventions).set({ snoozedUntil: new Date(Date.now() - 1000) }).where(eq(interventions.id, item.id));
        const afterSnooze = await load();
        expect(afterSnooze.body.interventions.find((action: { id: string }) => action.id === item.id)?.status).toBe("open");
      }
    }
    expect((await load()).body.resolvedCount).toBe(2);
  });

  it("gives each reviewer a separate identity and rejects reviewer attempts above the IP limit", async () => {
    const reviewerIp = `${ip}-reviewer`;
    expect((await request("/reviewer/session", { code: "wrong" }, undefined, reviewerIp)).status).toBe(401);
    const first = await request("/reviewer/session", { code: reviewerCode }, undefined, reviewerIp);
    const second = await request("/reviewer/session", { code: reviewerCode }, undefined, reviewerIp);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    createdEmails.add(first.body.user.email);
    createdEmails.add(second.body.user.email);
    expect(first.body.user.id).not.toBe(second.body.user.id);
    const firstCookie = rememberCookie(first);
    const secondCookie = rememberCookie(second);
    await db.insert(calendarConnections).values({ email: first.body.user.email, provider: "ics" });
    await db.insert(coachMessages).values({ email: first.body.user.email, role: "user", content: "reviewer one only" });
    expect((await request("/headroom/table/dashboard_checkins", {}, firstCookie)).status).toBe(200);
    expect((await request("/headroom/table/dashboard_checkins", {}, secondCookie)).status).toBe(200);
    const firstDashboard = await request("/headroom/functions/get-user-dashboard", {}, firstCookie);
    const secondDashboard = await request("/headroom/functions/get-user-dashboard", {}, secondCookie);
    expect(firstDashboard.body.checkins).toHaveLength(1);
    expect(secondDashboard.body.checkins).toHaveLength(1);
    expect((await request("/headroom/functions/get-user-dashboard", { email: second.body.user.email }, firstCookie)).status).toBe(403);
    const secondCoach = await request("/headroom/functions/get-coach-data", {}, secondCookie);
    expect(secondCoach.body.connections).toHaveLength(0);
    expect(secondCoach.body.messages).toHaveLength(0);
    expect((await request("/headroom/functions/get-coach-data", { email: first.body.user.email }, secondCookie)).status).toBe(403);
    await db.insert(rateLimitEvents).values(Array.from({ length: 7 }, () => ({
      identifier: reviewerIp, action: "reviewer-session-ip",
    })));
    expect((await request("/reviewer/session", { code: reviewerCode }, undefined, reviewerIp)).status).toBe(429);
  });

  it("keeps a Headroom session after the Google provider token expires", async () => {
    const address = email("google-session-ttl");
    createdEmails.add(address);
    const [user] = await db.insert(usersTable).values({
      email: address,
      firstName: "Google",
      lastName: "Session",
    }).returning();
    const sid = await createSession({
      user: {
        id: user.id,
        email: address,
        firstName: "Google",
        lastName: "Session",
        profileImageUrl: null,
      },
      provider: "google",
      access_token: "expired-google-access-token",
      expires_at: Math.floor(Date.now() / 1000) - 60,
    });
    sessionIds.add(sid);
    const result = await request("/auth/user", undefined, `sid=${sid}`);
    expect(result.status).toBe(200);
    expect(result.body.user.email).toBe(address);
    expect(await db.select().from(sessionsTable).where(eq(sessionsTable.sid, sid))).toHaveLength(1);
  });

  it("retries page 1 of Google Calendar sync after a 401 token refresh and fetches all pages", async () => {
    const address = email("google-cal-401");
    createdEmails.add(address);
    const cookie = await signIn(address);
    await db.insert(calendarConnections).values({
      email: address,
      provider: "google",
      googleAccessToken: "stale-token",
      googleRefreshToken: "valid-refresh-token",
      googleTokenExpiresAt: new Date(Date.now() + 3600_000),
    });

    const realFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ access_token: "fresh-token", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://www.googleapis.com/calendar/v3/calendars/primary/events")) {
        const authHeader = new Headers(init?.headers).get("Authorization");
        if (authHeader === "Bearer stale-token") {
          return new Response(JSON.stringify({ error: { code: 401 } }), { status: 401 });
        }
        const parsed = new URL(url);
        if (!parsed.searchParams.get("pageToken")) {
          return new Response(JSON.stringify({
            items: [{
              id: "evt-page-1",
              summary: "Page 1 Standup",
              start: { dateTime: "2026-12-23T09:00:00Z" },
              end: { dateTime: "2026-12-23T09:30:00Z" },
            }],
            nextPageToken: "page-2",
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({
          items: [{
            id: "evt-page-2",
            summary: "Page 2 Review",
            start: { dateTime: "2026-12-23T11:00:00Z" },
            end: { dateTime: "2026-12-23T11:30:00Z" },
          }],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return realFetch(input, init);
    });

    try {
      const synced = await request("/headroom/functions/sync-calendar", { email: address, timeZone: "UTC" }, cookie);
      expect(synced.status).toBe(200);
      expect(synced.body.synced).toBe(2);
      const stored = await db.select().from(calendarEvents).where(eq(calendarEvents.email, address));
      expect(stored.map((row) => row.externalId).sort()).toEqual(["evt-page-1", "evt-page-2"]);
      const [conn] = await db.select().from(calendarConnections).where(eq(calendarConnections.email, address));
      expect(conn?.googleAccessToken).toBe("fresh-token");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("invalidates a logged-out session and its cookie", async () => {
    const cookie = await signIn(loggingOut);
    const sid = cookie.slice(4);
    const logout = await request("/logout?returnTo=%2Fdashboard", undefined, cookie);
    expect(logout.status).toBe(302);
    expect(logout.location).toBe("/dashboard");
    expect(logout.cookie).toMatch(/sid=;/);
    expect(await db.select().from(sessionsTable).where(eq(sessionsTable.sid, sid))).toHaveLength(0);
    expect((await request("/auth/user", undefined, cookie)).body.user).toBeNull();
    expect((await request("/headroom/table/dashboard_checkins", {}, cookie)).status).toBe(401);
  });
});