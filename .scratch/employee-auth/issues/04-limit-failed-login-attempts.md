# 04: Limit failed login attempts

**What to build:** Password guessing is slowed down: after five failed attempts for one username from one IP address within 15 minutes, login is refused, and the response says how long to wait.

Spec: `.scratch/employee-auth/spec.md` (Login attempt limit).

**Blocked by:** 02 (Create an Employee and log in)

**Status:** done

- [x] After five failed attempts, `POST /login` returns `429` with `Retry-After`, even with the correct password
- [x] Parallel requests can't get more than five attempts through
- [x] Login works again once the 15 minutes have passed
- [x] A successful login resets the counter
- [x] Usernames and IP addresses are counted separately, and the username's letter case doesn't create a new counter
- [x] The limit behaves the same for unknown usernames, so it doesn't reveal which ones exist
- [x] `X-Forwarded-For` is used only when the connection comes from a loopback address
- [x] Expired counters are removed from memory
