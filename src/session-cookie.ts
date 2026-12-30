import { parseCookie, stringifySetCookie } from "cookie";
import type { FastifyReply, FastifyRequest } from "fastify";
import { SESSION_LIFETIME_SECONDS } from "./sessions.ts";

const COOKIE_NAME = "session";

export function readSessionCookie(request: FastifyRequest): string | undefined {
  return parseCookie(request.headers.cookie ?? "")[COOKIE_NAME];
}

export function setSessionCookie(
  reply: FastifyReply,
  token: string,
  { secure }: { secure: boolean },
): void {
  const cookie = stringifySetCookie({
    name: COOKIE_NAME,
    value: token,
    path: "/",
    maxAge: SESSION_LIFETIME_SECONDS,
    httpOnly: true,
    sameSite: "strict",
    secure,
  });
  reply.header("set-cookie", cookie);
}
