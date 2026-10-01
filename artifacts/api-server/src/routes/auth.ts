import crypto from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { db, emailAuthCodesTable, rateLimitEvents, usersTable } from "@workspace/db";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { Router, type Request, type Response } from "express";
import * as oidc from "openid-client";
import {
  clearSession,
  createSession,
  deleteSession,
  getGoogleOidcConfig,
  getOidcConfig,
  getSession,
  getSessionId,
  ISSUER_URL,
  SESSION_COOKIE,
  SESSION_TTL,
  type AuthUser,
  type SessionData,
} from "../lib/auth";

const router = Router();
const OIDC_COOKIE_TTL = 10 * 60 * 1000;
const EMAIL_CODE_TTL_MS = 15 * 60 * 1000;
const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000;
const EMAIL_RATE_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_RATE_LIMIT = 3;
const IP_RATE_LIMIT = 10;
const connectors = new ReplitConnectors();

function getOrigin(req: Request) {
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  return `${proto}://${host}`;
}

function setSessionCookie(res: Response, sid: string) {
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

function setOidcCookie(res: Response, name: string, value: string) {
  res.cookie(name, value, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: OIDC_COOKIE_TTL,
  });
}

function safeReturnTo(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\u0000-\u0020\u007f\\]/u.test(value)
  ) {
    return "/";
  }

  // URL parsers strip controls and normalize dot segments. Validate the parsed
  // destination, not only its prefix, before using it in either redirect flow.
  const localOrigin = "https://return-path.invalid";
  try {
    const destination = new URL(value, localOrigin);
    if (destination.origin !== localOrigin || destination.pathname.startsWith("//")) {
      return "/";
    }
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/";
  }
}

async function upsertUser(claims: Record<string, unknown>) {
  const subject = typeof claims.sub === "string" ? claims.sub : "";
  const email =
    typeof claims.email === "string" ? claims.email.trim().toLowerCase() : null;
  if (!subject) throw new Error("The identity provider did not return a subject.");
  const [existingByEmail] = email
    ? await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1)
    : [];
  const userData = {
    id: existingByEmail?.id ?? subject,
    email,
    firstName: typeof claims.first_name === "string" ? claims.first_name : null,
    lastName: typeof claims.last_name === "string" ? claims.last_name : null,
    profileImageUrl:
      typeof claims.profile_image_url === "string"
        ? claims.profile_image_url
        : typeof claims.picture === "string"
          ? claims.picture
          : null,
  };
  const [user] = await db
    .insert(usersTable)
    .values(userData)
    .onConflictDoUpdate({ target: usersTable.id, set: { ...userData, updatedAt: new Date() } })
    .returning();
  return user;
}

function authUser(user: typeof usersTable.$inferSelect): AuthUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    profileImageUrl: user.profileImageUrl,
  };
}

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function compareSecrets(actual: string, expected: string) {
  const actualDigest = crypto.createHash("sha256").update(actual).digest();
  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(actualDigest, expectedDigest);
}

async function hashEmailCode(code: string, salt: string) {
  return new Promise<string>((resolve, reject) => {
    crypto.scrypt(code, salt, 32, (error, key) => {
      if (error) reject(error);
      else resolve(key.toString("hex"));
    });
  });
}

async function createEmailUser(email: string, name?: string) {
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  const [user] = await db
    .insert(usersTable)
    .values({
      id: existing?.id ?? crypto.randomUUID(),
      email,
      firstName: name?.trim() || existing?.firstName || null,
      lastName: existing?.lastName ?? null,
      profileImageUrl: existing?.profileImageUrl ?? null,
    })
    .onConflictDoUpdate({
      target: usersTable.email,
      set: {
        firstName: name?.trim() || existing?.firstName || null,
        updatedAt: new Date(),
      },
    })
    .returning();
  return user;
}

router.post("/email-auth/request", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 120) : undefined;
  if (!isValidEmail(email)) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }

  try {
    const now = new Date();
    const windowStart = new Date(now.getTime() - EMAIL_RATE_WINDOW_MS);
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const limited = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ip}))`);
      const [existing] = await tx.select().from(emailAuthCodesTable)
        .where(eq(emailAuthCodesTable.email, email)).limit(1);
      if (existing && now.getTime() - existing.lastRequestedAt.getTime() < EMAIL_RESEND_COOLDOWN_MS) {
        return "cooldown";
      }

      const [emailEvents] = await tx.select({ count: sql<number>`count(*)` }).from(rateLimitEvents)
        .where(and(eq(rateLimitEvents.identifier, email), eq(rateLimitEvents.action, "email-auth-request"), gte(rateLimitEvents.createdAt, windowStart)));
      const [ipEvents] = await tx.select({ count: sql<number>`count(*)` }).from(rateLimitEvents)
        .where(and(eq(rateLimitEvents.identifier, ip), eq(rateLimitEvents.action, "email-auth-ip"), gte(rateLimitEvents.createdAt, windowStart)));
      const [recentEmailEvents] = await tx.select({ count: sql<number>`count(*)` }).from(rateLimitEvents)
        .where(and(
          eq(rateLimitEvents.identifier, email),
          eq(rateLimitEvents.action, "email-auth-request"),
          gte(rateLimitEvents.createdAt, new Date(now.getTime() - EMAIL_RESEND_COOLDOWN_MS)),
        ));
      if (Number(recentEmailEvents?.count ?? 0) > 0) return "cooldown";
      if (Number(emailEvents?.count ?? 0) >= EMAIL_RATE_LIMIT || Number(ipEvents?.count ?? 0) >= IP_RATE_LIMIT) {
        return "rate";
      }
      await tx.insert(rateLimitEvents).values([
        { identifier: email, action: "email-auth-request" },
        { identifier: ip, action: "email-auth-ip" },
      ]);
      return null;
    });
    if (limited === "cooldown") {
      res.status(429).json({ error: "Please wait before requesting another sign-in code." });
      return;
    }
    if (limited === "rate") {
      res.status(429).json({ error: "Too many sign-in code requests. Please try again later." });
      return;
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
    const salt = crypto.randomBytes(16).toString("hex");
    const codeHash = await hashEmailCode(code, salt);
    const text = `Your Headroom sign-in code is ${code}. It expires in 15 minutes. If you did not request this code, you can ignore this email.`;

    // Store the challenge before sending so an accepted message never contains
    // a code that cannot be redeemed because the database write failed.
    await db.insert(emailAuthCodesTable).values({
      email,
      codeHash,
      hashSalt: salt,
      firstName: name || null,
      expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_MS),
      attempts: 0,
      lastRequestedAt: now,
      requestIp: ip,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: emailAuthCodesTable.email,
      set: {
        codeHash,
        hashSalt: salt,
        firstName: name || null,
        expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_MS),
        attempts: 0,
        lastRequestedAt: now,
        requestIp: ip,
        updatedAt: now,
      },
    });

    let accepted = false;
    try {
      const providerResponse = await connectors.proxy("resend", "/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "Headroom <no-reply@headroomapp.co>",
          to: [email],
          subject: "Your Headroom sign-in code",
          text,
        }),
      });
      if (providerResponse.ok) {
        const responseData: unknown = await providerResponse.json();
        accepted = Boolean(
          responseData &&
          typeof responseData === "object" &&
          "id" in responseData &&
          typeof responseData.id === "string" &&
          responseData.id.length > 0,
        );
      }
    } catch {
      accepted = false;
    }

    if (!accepted) {
      await db.delete(emailAuthCodesTable).where(and(
        eq(emailAuthCodesTable.email, email),
        eq(emailAuthCodesTable.codeHash, codeHash),
      ));
      res.status(503).json({ error: "We couldn't deliver your sign-in email. Please try again later." });
      return;
    }
    res.json({ sent: true });
  } catch {
    res.status(503).json({ error: "We couldn't deliver your sign-in email. Please try again later." });
  }
});

router.post("/email-auth/verify", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const code = typeof req.body?.code === "string" ? req.body.code : "";
  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: "Enter the email address and six-digit code." });
    return;
  }
  try {
    const [challenge] = await db.select().from(emailAuthCodesTable)
      .where(eq(emailAuthCodesTable.email, email)).limit(1);
    const now = new Date();
    if (!challenge || challenge.expiresAt <= now || challenge.attempts >= 5) {
      res.status(401).json({ error: "That sign-in code is invalid or expired. Request a new code." });
      return;
    }

    const suppliedHash = await hashEmailCode(code, challenge.hashSalt);
    if (!compareSecrets(suppliedHash, challenge.codeHash)) {
      await db.update(emailAuthCodesTable)
        .set({ attempts: sql`${emailAuthCodesTable.attempts} + 1`, updatedAt: now })
        .where(and(
          eq(emailAuthCodesTable.email, email),
          lt(emailAuthCodesTable.attempts, 5),
          gte(emailAuthCodesTable.expiresAt, now),
        ));
      res.status(401).json({ error: "That sign-in code is invalid or expired. Request a new code." });
      return;
    }

    const [consumed] = await db.delete(emailAuthCodesTable)
      .where(and(
        eq(emailAuthCodesTable.email, email),
        eq(emailAuthCodesTable.codeHash, challenge.codeHash),
        lt(emailAuthCodesTable.attempts, 5),
        gte(emailAuthCodesTable.expiresAt, now),
      ))
      .returning({ email: emailAuthCodesTable.email });
    if (!consumed) {
      res.status(401).json({ error: "That sign-in code is invalid or expired. Request a new code." });
      return;
    }

    const user = await createEmailUser(email, challenge.firstName ?? undefined);
    const sid = await createSession({ user: authUser(user), provider: "email" });
    setSessionCookie(res, sid);
    res.json({ user: authUser(user) });
  } catch {
    res.status(503).json({ error: "Email verification is temporarily unavailable." });
  }
});

router.post("/reviewer/session", async (req, res) => {
  const expectedCode = process.env.HEADROOM_REVIEW_CODE;
  const submittedCode = typeof req.body?.code === "string" ? req.body.code : "";
  if (!expectedCode) {
    res.status(503).json({ error: "Reviewer access is not configured." });
    return;
  }
  try {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const limited = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ip}))`);
      const [attempts] = await tx.select({ count: sql<number>`count(*)` }).from(rateLimitEvents)
        .where(and(
          eq(rateLimitEvents.identifier, ip),
          eq(rateLimitEvents.action, "reviewer-session-ip"),
          gte(rateLimitEvents.createdAt, new Date(Date.now() - EMAIL_RATE_WINDOW_MS)),
        ));
      if (Number(attempts?.count ?? 0) >= IP_RATE_LIMIT) return true;
      await tx.insert(rateLimitEvents).values({ identifier: ip, action: "reviewer-session-ip" });
      return false;
    });
    if (limited) {
      res.status(429).json({ error: "Too many reviewer sign-in attempts. Please try again later." });
      return;
    }
    if (!submittedCode || submittedCode.length > 512 || !compareSecrets(submittedCode, expectedCode)) {
      res.status(401).json({ error: "Reviewer code is invalid." });
      return;
    }
    // Never share a reviewer account: calendar events and coach history are
    // scoped by email, so each code exchange needs its own isolated identity.
    const user = await createEmailUser(`reviewer-${crypto.randomUUID()}@headroomapp.co`, "Headroom Reviewer");
    const sid = await createSession({ user: authUser(user), provider: "reviewer" });
    setSessionCookie(res, sid);
    res.json({ user: authUser(user) });
  } catch {
    res.status(503).json({ error: "Reviewer session could not be created." });
  }
});

router.get("/auth/user", (req, res) => {
  res.json({ user: req.isAuthenticated() ? req.user : null });
});

router.get("/login", async (req, res) => {
  if (!process.env.REPL_ID) {
    res.status(503).send("Authentication is not configured: REPL_ID is missing.");
    return;
  }
  const config = await getOidcConfig();
  const callbackUrl = `${getOrigin(req)}/api/callback`;
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
  const redirectTo = oidc.buildAuthorizationUrl(config, {
    redirect_uri: callbackUrl,
    scope: "openid email profile offline_access",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "login consent",
    state,
    nonce,
  });
  setOidcCookie(res, "code_verifier", codeVerifier);
  setOidcCookie(res, "nonce", nonce);
  setOidcCookie(res, "state", state);
  setOidcCookie(res, "return_to", safeReturnTo(req.query.returnTo));
  res.redirect(redirectTo.href);
});

router.get("/google/login", async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    res.status(503).send("Google authentication is not configured.");
    return;
  }
  const config = await getGoogleOidcConfig();
  const callbackUrl = `${getOrigin(req)}/api/google/callback`;
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
  const redirectTo = oidc.buildAuthorizationUrl(config, {
    redirect_uri: callbackUrl,
    scope: "openid email profile",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    state,
    nonce,
  });
  setOidcCookie(res, "google_code_verifier", codeVerifier);
  setOidcCookie(res, "google_nonce", nonce);
  setOidcCookie(res, "google_state", state);
  setOidcCookie(res, "google_return_to", safeReturnTo(req.query.returnTo));
  res.redirect(redirectTo.href);
});

router.get("/callback", async (req, res) => {
  const config = await getOidcConfig();
  const callbackUrl = `${getOrigin(req)}/api/callback`;
  const codeVerifier = req.cookies?.code_verifier;
  const nonce = req.cookies?.nonce;
  const expectedState = req.cookies?.state;
  if (!codeVerifier || !expectedState) {
    res.redirect("/api/login");
    return;
  }
  const currentUrl = new URL(`${callbackUrl}?${new URL(req.url, `http://${req.headers.host}`).searchParams}`);
  let tokens;
  try {
    tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
      pkceCodeVerifier: codeVerifier,
      expectedNonce: nonce,
      expectedState,
      idTokenExpected: true,
    });
  } catch {
    res.redirect("/api/login");
    return;
  }
  const returnTo = safeReturnTo(req.cookies?.return_to);
  for (const name of ["code_verifier", "nonce", "state", "return_to"]) {
    res.clearCookie(name, { path: "/" });
  }
  const claims = tokens.claims();
  if (!claims) {
    res.redirect("/api/login");
    return;
  }
  const user = await upsertUser(claims as unknown as Record<string, unknown>);
  const now = Math.floor(Date.now() / 1000);
  const session: SessionData = {
    user: authUser(user),
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: tokens.expiresIn() ? now + tokens.expiresIn()! : claims.exp,
    provider: "replit",
  };
  setSessionCookie(res, await createSession(session));
  res.redirect(returnTo);
});

router.get("/google/callback", async (req, res) => {
  const callbackUrl = `${getOrigin(req)}/api/google/callback`;
  const codeVerifier = req.cookies?.google_code_verifier;
  const nonce = req.cookies?.google_nonce;
  const expectedState = req.cookies?.google_state;
  const returnTo = safeReturnTo(req.cookies?.google_return_to);
  const clearGoogleCookies = () => {
    for (const name of [
      "google_code_verifier",
      "google_nonce",
      "google_state",
      "google_return_to",
    ]) {
      res.clearCookie(name, { path: "/" });
    }
  };

  if (!codeVerifier || !nonce || !expectedState) {
    clearGoogleCookies();
    res.status(400).send("Google sign-in session expired. Please try again.");
    return;
  }

  let tokens: Awaited<ReturnType<typeof oidc.authorizationCodeGrant>>;
  try {
    const config = await getGoogleOidcConfig();
    const currentUrl = new URL(
      `${callbackUrl}?${new URL(req.url, `http://${req.headers.host}`).searchParams}`,
    );
    tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
      pkceCodeVerifier: codeVerifier,
      expectedNonce: nonce,
      expectedState,
      idTokenExpected: true,
    });
  } catch {
    clearGoogleCookies();
    res.status(400).send("Google sign-in was not completed. Please try again.");
    return;
  }

  const claims = tokens.claims() as
    | (Record<string, unknown> & { sub?: unknown; email?: unknown })
    | undefined;
  if (
    !claims ||
    typeof claims.sub !== "string" ||
    typeof claims.email !== "string" ||
    claims.email_verified !== true
  ) {
    clearGoogleCookies();
    res.status(400).send("Google did not provide a verified email address.");
    return;
  }

  try {
    const user = await upsertUser({
      ...claims,
      first_name: claims.given_name,
      last_name: claims.family_name,
      profile_image_url: claims.picture,
    });
    const now = Math.floor(Date.now() / 1000);
    const session: SessionData = {
      user: authUser(user),
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: tokens.expiresIn() ? now + tokens.expiresIn()! : claims.exp as number | undefined,
      provider: "google",
    };
    clearGoogleCookies();
    setSessionCookie(res, await createSession(session));
    res.redirect(returnTo);
  } catch {
    clearGoogleCookies();
    res.status(500).send("Google sign-in could not create your session.");
  }
});

router.get("/logout", async (req, res) => {
  const sid = getSessionId(req);
  const session = sid ? await getSession(sid) : null;
  await clearSession(res, sid);
  if (!session || session.provider !== "replit" || !process.env.REPL_ID) {
    res.redirect(safeReturnTo(req.query.returnTo));
    return;
  }
  const endSessionUrl = oidc.buildEndSessionUrl(await getOidcConfig(), {
    client_id: process.env.REPL_ID,
    post_logout_redirect_uri: new URL(
      safeReturnTo(req.query.returnTo),
      `${getOrigin(req)}/`,
    ).href,
  });
  res.redirect(endSessionUrl.href);
});

router.post("/mobile-auth/logout", async (req, res) => {
  const sid = getSessionId(req);
  if (sid) await deleteSession(sid);
  res.json({ success: true });
});

export default router;