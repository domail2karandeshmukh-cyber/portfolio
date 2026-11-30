// Checks that a webhook delivery comes from the Brindlemark sandbox and is recent. The build of the site runs this
// function against a delivery recorded from the sandbox, so the code on the Webhooks page is code that works.
import { createHmac, timingSafeEqual } from "node:crypto";

/** How far, in seconds, a delivery's timestamp may be from your clock. */
export const TOLERANCE_SECONDS = 300;

/**
 * rawBody    the request body exactly as it arrived (a Buffer or a string), before any JSON parsing
 * timestamp  the Brindlemark-Timestamp header: seconds since 1970-01-01T00:00:00Z
 * signature  the Brindlemark-Signature header: v1= and 64 hexadecimal digits
 * secret     your webhook signing secret
 * now        your clock, in milliseconds
 * Returns { ok: true }, or { ok: false, reason }.
 */
export function verifyWebhook({ rawBody, timestamp, signature, secret, now = Date.now(), toleranceSeconds = TOLERANCE_SECONDS }) {
  if (!/^\d{1,12}$/.test(String(timestamp ?? ""))) return { ok: false, reason: "The timestamp header is missing or isn't a number." };
  const sent = /^v1=([0-9a-f]{64})$/.exec(String(signature ?? ""));
  if (!sent) return { ok: false, reason: "The signature header is missing or malformed." };
  // Sign what the sandbox signed: the timestamp, a dot and the raw body.
  const expected = createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest();
  // Compare in constant time, so the time taken says nothing about how much of the signature matched.
  if (!timingSafeEqual(expected, Buffer.from(sent[1], "hex"))) return { ok: false, reason: "The signature doesn't match." };
  // A signed but old delivery may be a replay: refuse it outside the tolerance window.
  if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return { ok: false, reason: "The timestamp is outside the tolerance window." };
  return { ok: true };
}
