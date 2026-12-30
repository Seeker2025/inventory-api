import { parseCookie, stringifySetCookie } from "cookie";
import type { FastifyReply, FastifyRequest } from "fastify";
import { SESSION_LIFETIME_SECONDS } from "./sessions.ts";

const COOKIE_NAME = "session";

export function readSessionCookie(request: FastifyRequest): string | undefined {
  return parseCookie(request.headers.cookie ?? "")[COOKIE_NAME];
}

interface CookieOptions {
  secure: boolean;
}

export function setSessionCookie(reply: FastifyReply, token: string, options: CookieOptions): void {
  writeCookie(reply, token, SESSION_LIFETIME_SECONDS, options);
}

/** Tells the browser to delete the cookie. */
export function clearSessionCookie(reply: FastifyReply, options: CookieOptions): void {
  writeCookie(reply, "", 0, options);
}

function writeCookie(
  reply: FastifyReply,
  value: string,
  maxAge: number,
  { secure }: CookieOptions,
): void {
  const cookie = stringifySetCookie({
    name: COOKIE_NAME,
    value,
    path: "/",
    maxAge,
    httpOnly: true,
    sameSite: "strict",
    secure,
  });
  reply.header("set-cookie", cookie);
}
