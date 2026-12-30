import { createHash } from "node:crypto";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

interface Counter {
  attempts: number;
  expiresAt: number;
}

/** Limits password guessing. Counts attempts per username and IP address, in memory only. */
export class LoginAttempts {
  readonly #counters = new Map<string, Counter>();

  /**
   * Counts an attempt, which must happen before its password is checked: otherwise parallel requests
   * could all get through. Returns how many seconds to wait if the attempt must be refused.
   */
  tryAttempt(username: string, ip: string): number | undefined {
    const now = Date.now();
    const key = counterKey(username, ip);
    this.#removeExpired(now);
    let counter = this.#counters.get(key);
    // Checked here too, because a system clock that was set back can hide it from the cleanup.
    if (!counter || counter.expiresAt <= now) {
      counter = { attempts: 0, expiresAt: now + WINDOW_MS };
      this.#counters.delete(key);
      this.#counters.set(key, counter);
    }
    if (counter.attempts >= MAX_ATTEMPTS) return Math.ceil((counter.expiresAt - now) / 1000);
    counter.attempts++;
    return undefined;
  }

  /** Forgets the attempts counted so far. Call it after a successful login. */
  reset(username: string, ip: string): void {
    this.#counters.delete(counterKey(username, ip));
  }

  /** A Map keeps insertion order and all counters last equally long, so the oldest come first. */
  #removeExpired(now: number): void {
    for (const [key, { expiresAt }] of this.#counters) {
      if (expiresAt > now) break;
      this.#counters.delete(key);
    }
  }
}

/** A hash, so that very long usernames don't take up memory. */
function counterKey(username: string, ip: string): string {
  return createHash("sha256")
    .update(JSON.stringify([username.toLowerCase(), ip]))
    .digest("base64");
}
