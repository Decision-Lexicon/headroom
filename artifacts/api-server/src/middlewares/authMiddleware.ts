import { NextFunction, Request, Response } from "express";
import * as oidc from "openid-client";
import {
  clearSession,
  getGoogleOidcConfig,
  getOidcConfig,
  getSession,
  getSessionId,
  updateSession,
  type AuthUser,
  type SessionData,
} from "../lib/auth";

declare global {
  namespace Express {
    interface User extends AuthUser {}
    interface Request {
      isAuthenticated(): this is AuthedRequest;
      user?: User;
      authProvider?: SessionData["provider"];
    }
    interface AuthedRequest {
      user: User;
    }
  }
}

async function refreshIfExpired(sid: string, session: SessionData) {
  if (session.provider === "email" || session.provider === "reviewer") return session;
  const now = Math.floor(Date.now() / 1000);
  if (!session.expires_at || now <= session.expires_at) return session;
  // Headroom sessions live in the signed cookie / sessions table for SESSION_TTL.
  // Google sign-in does not request offline access, so an expired provider token
  // is not a reason to sign the user out of Headroom.
  if (!session.refresh_token) return session;
  try {
    const config =
      session.provider === "google"
        ? await getGoogleOidcConfig()
        : await getOidcConfig();
    const tokens = await oidc.refreshTokenGrant(config, session.refresh_token);
    session.access_token = tokens.access_token;
    session.refresh_token = tokens.refresh_token ?? session.refresh_token;
    session.expires_at = tokens.expiresIn() ? now + tokens.expiresIn()! : session.expires_at;
    await updateSession(sid, session);
    return session;
  } catch {
    return session;
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request["isAuthenticated"];

  const sid = getSessionId(req);
  if (!sid) return next();
  const session = await getSession(sid);
  if (!session?.user?.id) {
    await clearSession(res, sid);
    return next();
  }
  const refreshed = await refreshIfExpired(sid, session);
  if (!refreshed) {
    await clearSession(res, sid);
    return next();
  }
  req.user = refreshed.user;
  req.authProvider = refreshed.provider ?? "replit";
  return next();
}