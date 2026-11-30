// The Brindlemark sandbox: a GraphQL API for a fictional embedded-banking platform, built for the documentation at
// /work/banking-api. It runs on your own computer, keeps everything in memory and moves no money.
//
//   node content/work/banking/server.mjs
//
// Environment: PORT (4100), SANDBOX_CLIENT_ID and SANDBOX_CLIENT_SECRET (the OAuth client), WEBHOOK_URL (where to send
// events; none by default) and WEBHOOK_SECRET (the key that signs them).
// Only the graphql package and Node's own modules, like the library API beside it (content/work/graphql).
import http from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { buildSchema, graphql, GraphQLError } from "graphql";

const schema = buildSchema(readFileSync(new URL("schema.graphql", import.meta.url), "utf8"));

export const DEFAULTS = { clientId: "sandbox-demo", clientSecret: "sandbox-demo-secret", webhookSecret: "sandbox-webhook-secret", port: 4100 };
export const TOKEN_SECONDS = 3600;
/** Seconds to wait after a failed delivery before the next one: four attempts in all. */
export const RETRY_DELAYS = [10, 60, 300];
export const DELIVERY_TIMEOUT_MS = 5000;
const REALM = "Brindlemark sandbox";
const MAX_BODY = 1 << 20;

/** The IBAN length of each country the sandbox sends transfers to (ISO 13616). */
export const IBAN_LENGTHS = { AT: 20, BE: 16, DE: 22, ES: 24, FI: 18, FR: 27, IE: 22, IT: 27, LU: 20, NL: 18, PT: 25 };

/** The remainder modulo 97 of a string of letters and digits, with A = 10 to Z = 35 (ISO 7064, MOD 97-10). */
function mod97(s) {
  let r = 0;
  for (const ch of s) for (const d of /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch) r = (r * 10 + Number(d)) % 97;
  return r;
}

/** Checks an IBAN the way ISO 13616 does: its form, its country's length, and its check digits. */
export function checkIban(raw) {
  const iban = String(raw).replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/.test(iban)) return { iban, reason: "FORMAT" };
  if (!(iban.slice(0, 2) in IBAN_LENGTHS)) return { iban, reason: "COUNTRY" };
  if (iban.length !== IBAN_LENGTHS[iban.slice(0, 2)]) return { iban, reason: "LENGTH" };
  if (mod97(iban.slice(4) + iban.slice(0, 4)) !== 1) return { iban, reason: "CHECKSUM" };
  return { iban, reason: null };
}

/** A sandbox IBAN: ZZ, which is no country's code, check digits, BRDL and the account's number. It passes the checksum. */
export function sandboxIban(n) {
  const bban = `BRDL${String(n).padStart(12, "0")}`;
  return `ZZ${String(98 - mod97(`${bban}ZZ00`)).padStart(2, "0")}${bban}`;
}

/** An amount in cents, from a decimal string with at most two decimals; null if it isn't one or isn't above zero. */
function cents(value) {
  const m = /^(0|[1-9]\d{0,8})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!m) return null;
  const c = Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0"));
  return c > 0 ? c : null;
}
const money = (c) => ({ value: (c / 100).toFixed(2), currency: "EUR" });
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const sha = (s) => createHash("sha256").update(String(s)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));
const text = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

const realClock = { now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms) };

/**
 * A sandbox with its own memory. Each test makes a new one, so recorded IDs start again at 0001.
 * clock and random are there for tests: a clock they move by hand, and random bytes they can repeat.
 * Returns {handle, settled}: handle answers an HTTP request; settled resolves once no webhook delivery is in flight.
 */
export function createApi(o = {}) {
  const clientId = o.clientId || DEFAULTS.clientId, clientSecret = o.clientSecret || DEFAULTS.clientSecret;
  const webhookSecret = o.webhookSecret || DEFAULTS.webhookSecret, webhookUrl = o.webhookUrl || "";
  const clock = o.clock || realClock, random = o.random || randomBytes, send = o.fetch || fetch;
  const holders = new Map(), accounts = new Map(), payments = new Map(), tokens = new Map(), keys = new Map(), events = [];
  const counters = { ah: 0, acc: 0, pay: 0, evt: 0 };
  const nextId = (prefix) => `${prefix}_${String(++counters[prefix]).padStart(4, "0")}`;
  const inFlight = new Set();
  const track = (p) => { inFlight.add(p); p.finally(() => inFlight.delete(p)); return p; };

  // ---------- webhook events: one for every status change, signed, sent to WEBHOOK_URL when it is set
  function emit(type, resourceId, data) {
    const e = { id: nextId("evt"), type, resourceId, createdAt: clock.now(), deliveries: [], nextRetryAt: null };
    e.payload = JSON.stringify({ id: e.id, type, createdAt: iso(e.createdAt), data });
    events.push(e);
    if (webhookUrl) track(attempt(e, "FIRST"));
  }
  /** Sends an event once. The signature covers the timestamp, a dot and the body: `${timestamp}.${payload}`. */
  async function deliver(e, reason) {
    const sentAt = clock.now(), timestamp = String(Math.floor(sentAt / 1000));
    const signature = `v1=${createHmac("sha256", webhookSecret).update(`${timestamp}.${e.payload}`).digest("hex")}`;
    const headers = [["Content-Type", "application/json"], ["Brindlemark-Event-Id", e.id], ["Brindlemark-Timestamp", timestamp], ["Brindlemark-Signature", signature]];
    const d = { attempt: e.deliveries.length + 1, reason, sentAt, headers, status: null };
    e.deliveries.push(d);
    try {
      const res = await send(webhookUrl, { method: "POST", headers: Object.fromEntries(headers), body: e.payload, signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS) });
      d.status = res.status;
      await res.arrayBuffer();
    } catch { d.status = null; }
    return d.status >= 200 && d.status < 300;
  }
  /** A first delivery or a retry: after a failure, the next one is scheduled until RETRY_DELAYS runs out. */
  async function attempt(e, reason) {
    if (reason === "RETRY" && e.deliveries.some((d) => d.status >= 200 && d.status < 300)) { e.nextRetryAt = null; return; }
    const ok = await deliver(e, reason);
    const tries = e.deliveries.filter((d) => d.reason !== "RESEND").length;
    if (ok || tries > RETRY_DELAYS.length) { e.nextRetryAt = null; return; }
    const wait = RETRY_DELAYS[tries - 1] * 1000;
    e.nextRetryAt = e.deliveries.at(-1).sentAt + wait;
    clock.setTimeout(() => track(attempt(e, "RETRY")), wait);
  }

  // ---------- views: what GraphQL reads
  const holderView = (h) => h && { ...h, createdAt: iso(h.createdAt), accounts: () => h.accountIds.map((id) => accountView(accounts.get(id))) };
  const accountView = (a) => a && { id: a.id, name: a.name, iban: a.iban, currency: "EUR", availableBalance: money(a.available), bookedBalance: money(a.booked), createdAt: iso(a.createdAt), holder: () => holderView(holders.get(a.holderId)) };
  const paymentView = (p) => p && { ...p, amount: money(p.amount), creditor: { ...p.creditor }, statusHistory: p.history.map((x) => ({ status: x.status, at: iso(x.at) })), createdAt: iso(p.createdAt), account: () => accountView(accounts.get(p.accountId)) };
  const eventView = (e) => ({ id: e.id, type: e.type, resourceId: e.resourceId, createdAt: iso(e.createdAt), payload: e.payload, nextRetryAt: e.nextRetryAt == null ? null : iso(e.nextRetryAt),
    deliveries: e.deliveries.map((d) => ({ attempt: d.attempt, reason: d.reason, sentAt: iso(d.sentAt), headers: d.headers.map(([name, value]) => ({ name, value })), responseStatus: d.status })) });

  // ---------- problems
  const invalid = (field, message) => ({ __typename: "InvalidFieldProblem", message, field });
  const noHolder = (id) => ({ __typename: "AccountHolderNotFoundProblem", message: "No account holder has this ID.", accountHolderId: id });
  const noAccount = (id) => ({ __typename: "AccountNotFoundProblem", message: "No account has this ID.", accountId: id });
  const badAmount = (value) => ({ __typename: "InvalidAmountProblem", message: "The amount must be above zero, with at most two decimals: 1250.50.", value: String(value) });
  const badCurrency = (currency) => ({ __typename: "UnsupportedCurrencyProblem", message: "SEPA transfers are in euros. Send the amount in EUR.", currency, supportedCurrencies: ["EUR"] });
  const IBAN_WHY = { FORMAT: "isn't an IBAN: two letters, two digits, then up to 30 letters or digits", COUNTRY: "is from a country the sandbox doesn't send transfers to", LENGTH: "doesn't have the length of an IBAN of its country", CHECKSUM: "has check digits that don't match the rest of it" };

  function changePayment(p, status) {
    const previous = p.status;
    p.status = status;
    p.history.push({ status, at: clock.now() });
    emit("payment.status_changed", p.id, { paymentId: p.id, previousStatus: previous, status, ...(status === "REJECTED" ? { rejectionReason: p.rejectionReason } : {}) });
  }

  const root = {
    accountHolder: ({ id }) => holderView(holders.get(id)) || null,
    account: ({ id }) => accountView(accounts.get(id)) || null,
    payment: ({ id }) => paymentView(payments.get(id)) || null,
    webhookEvents({ resourceId, first }) {
      if (first < 1 || first > 100) throw new GraphQLError("`first` must be between 1 and 100.", { extensions: { code: "BAD_USER_INPUT", argument: "first" } });
      return events.filter((e) => !resourceId || e.resourceId === resourceId).slice(0, first).map(eventView);
    },
    webhookEvent: ({ id }) => { const e = events.find((x) => x.id === id); return e ? eventView(e) : null; },

    onboardCompany({ input }) {
      if (!text(input.legalName, 140)) return invalid("legalName", "legalName must be 1 to 140 characters.");
      if (!text(input.registrationNumber, 40)) return invalid("registrationNumber", "registrationNumber must be 1 to 40 characters.");
      if (!/^[A-Z]{2}$/.test(input.country)) return invalid("country", "country must be a two-letter ISO 3166 code in capitals, such as FR.");
      const h = { id: nextId("ah"), legalName: input.legalName.trim(), registrationNumber: input.registrationNumber.trim(), country: input.country, verificationStatus: "PENDING", refusalReason: null, accountIds: [], createdAt: clock.now() };
      holders.set(h.id, h);
      emit("account_holder.verification_status_changed", h.id, { accountHolderId: h.id, previousStatus: null, status: "PENDING" });
      return { __typename: "OnboardCompanySuccess", accountHolder: holderView(h) };
    },

    sandboxSetVerificationStatus({ input }) {
      const h = holders.get(input.accountHolderId);
      if (!h) return noHolder(input.accountHolderId);
      if (h.verificationStatus !== "PENDING") return { __typename: "VerificationAlreadyDecidedProblem", message: `The verification already ended in ${h.verificationStatus}. A result is final.`, accountHolderId: h.id, verificationStatus: h.verificationStatus };
      h.verificationStatus = input.status;
      h.refusalReason = input.status === "REFUSED" ? (input.reason || "Refused in the sandbox.") : null;
      emit("account_holder.verification_status_changed", h.id, { accountHolderId: h.id, previousStatus: "PENDING", status: h.verificationStatus });
      return { __typename: "SandboxSetVerificationStatusSuccess", accountHolder: holderView(h) };
    },

    openAccount({ input }) {
      if (!text(input.name, 60)) return invalid("name", "name must be 1 to 60 characters.");
      const h = holders.get(input.accountHolderId);
      if (!h) return noHolder(input.accountHolderId);
      if (h.verificationStatus !== "VERIFIED") return { __typename: "AccountHolderNotVerifiedProblem", message: `The account holder's verification is ${h.verificationStatus}. An account opens only once it is VERIFIED.`, accountHolderId: h.id, verificationStatus: h.verificationStatus };
      const n = ++counters.acc, a = { id: `acc_${String(n).padStart(4, "0")}`, holderId: h.id, name: input.name.trim(), iban: sandboxIban(n), available: 0, booked: 0, createdAt: clock.now() };
      accounts.set(a.id, a);
      h.accountIds.push(a.id);
      return { __typename: "OpenAccountSuccess", account: accountView(a) };
    },

    sandboxCreditAccount({ input }) {
      const a = accounts.get(input.accountId);
      if (!a) return noAccount(input.accountId);
      const c = cents(input.amount.value);
      if (c == null) return badAmount(input.amount.value);
      if (input.amount.currency !== "EUR") return badCurrency(input.amount.currency);
      a.available += c; a.booked += c;
      return { __typename: "SandboxCreditAccountSuccess", account: accountView(a) };
    },

    initiateCreditTransfer({ input }) {
      // The order of the checks: the fields, the idempotency key, the account, the amount, the IBAN, the balance.
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(input.idempotencyKey)) return invalid("idempotencyKey", "idempotencyKey must be 1 to 64 letters, digits, hyphens or underscores.");
      if (input.reference != null && input.reference.length > 140) return invalid("reference", "reference must be 140 characters or fewer.");
      if (!text(input.creditor.name, 70)) return invalid("creditor.name", "creditor.name must be 1 to 70 characters.");
      const ibanCheck = checkIban(input.creditor.iban);
      // The same payment sent again: same key, same input once the IBAN's spaces and the amount's form are set aside.
      const request = JSON.stringify([input.accountId, cents(input.amount.value) ?? input.amount.value, input.amount.currency, input.creditor.name, ibanCheck.iban, input.scheme, input.reference ?? null]);
      const used = keys.get(input.idempotencyKey);
      if (used) {
        if (used.request !== request) return { __typename: "IdempotencyKeyReusedProblem", message: "This idempotency key was used for a payment with a different input. Use a new key for a new payment.", idempotencyKey: input.idempotencyKey, paymentId: used.paymentId };
        return { __typename: "InitiateCreditTransferSuccess", payment: paymentView(payments.get(used.paymentId)) };
      }
      const a = accounts.get(input.accountId);
      if (!a) return noAccount(input.accountId);
      const c = cents(input.amount.value);
      if (c == null) return badAmount(input.amount.value);
      if (input.amount.currency !== "EUR") return badCurrency(input.amount.currency);
      if (ibanCheck.reason) return { __typename: "InvalidIbanProblem", message: `The creditor's IBAN ${IBAN_WHY[ibanCheck.reason]}.`, iban: ibanCheck.iban, reason: ibanCheck.reason };
      if (c > a.available) return { __typename: "InsufficientFundsProblem", message: "The available balance is lower than the amount.", availableBalance: money(a.available), requestedAmount: money(c) };
      const p = { id: nextId("pay"), accountId: a.id, scheme: input.scheme, amount: c, creditor: { name: input.creditor.name.trim(), iban: ibanCheck.iban }, reference: input.reference ?? null, status: null, history: [], rejectionReason: null, idempotencyKey: input.idempotencyKey, createdAt: clock.now() };
      payments.set(p.id, p);
      keys.set(input.idempotencyKey, { request, paymentId: p.id });
      a.available -= c;
      changePayment(p, "INITIATED");
      return { __typename: "InitiateCreditTransferSuccess", payment: paymentView(p) };
    },

    sandboxSettlePayment({ input }) {
      const p = payments.get(input.paymentId);
      if (!p) return { __typename: "PaymentNotFoundProblem", message: "No payment has this ID.", paymentId: input.paymentId };
      if (p.status === "BOOKED" || p.status === "REJECTED") return { __typename: "PaymentAlreadySettledProblem", message: `The payment is already ${p.status}. That status is final.`, paymentId: p.id, status: p.status };
      const a = accounts.get(p.accountId);
      if (p.status === "INITIATED") changePayment(p, "PENDING");
      if (input.outcome === "BOOKED") a.booked -= p.amount;
      else { a.available += p.amount; p.rejectionReason = input.rejectionReason || "Rejected in the sandbox."; }
      changePayment(p, input.outcome);
      return { __typename: "SandboxSettlePaymentSuccess", payment: paymentView(p) };
    },

    async sandboxResendWebhookEvent({ input }) {
      const e = events.find((x) => x.id === input.eventId);
      if (!e) return { __typename: "WebhookEventNotFoundProblem", message: "No webhook event has this ID.", eventId: input.eventId };
      if (!webhookUrl) return { __typename: "WebhookEndpointNotSetProblem", message: "No webhook endpoint is set. Start the sandbox with WEBHOOK_URL." };
      await track(deliver(e, "RESEND"));
      return { __typename: "SandboxResendWebhookEventSuccess", event: eventView(e) };
    },
  };

  // ---------- HTTP: POST /oauth/token and POST /graphql
  function token(req, raw, reply) {
    const head = { "Cache-Control": "no-store", Pragma: "no-cache" };
    const fail = (status, error, description) => reply(status, { error, error_description: description }, status === 401 ? { ...head, "WWW-Authenticate": `Basic realm="${REALM}"` } : head);
    if ((req.headers["content-type"] || "").split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded") return fail(400, "invalid_request", "Send the parameters as application/x-www-form-urlencoded.");
    const form = new URLSearchParams(raw), basic = /^Basic\s+(\S+)$/i.exec(req.headers.authorization || "");
    if (basic && form.has("client_secret")) return fail(400, "invalid_request", "Authenticate the client one way: the Authorization header or client_secret in the body, not both.");
    let id = form.get("client_id"), secret = form.get("client_secret");
    if (basic) {
      const pair = Buffer.from(basic[1], "base64").toString("utf8"), colon = pair.indexOf(":");
      [id, secret] = colon < 0 ? [null, null] : [decodeURIComponent(pair.slice(0, colon)), decodeURIComponent(pair.slice(colon + 1))];
    }
    if (!id || !secret || !(same(id, clientId) & same(secret, clientSecret))) return fail(401, "invalid_client", "The client ID or the client secret is wrong.");
    if (!form.has("grant_type")) return fail(400, "invalid_request", "Send grant_type=client_credentials.");
    if (form.get("grant_type") !== "client_credentials") return fail(400, "unsupported_grant_type", "This server accepts only grant_type=client_credentials.");
    const accessToken = `sbx_${random(24).toString("base64url")}`;
    tokens.set(accessToken, { expiresAt: clock.now() + TOKEN_SECONDS * 1000 });
    return reply(200, { access_token: accessToken, token_type: "Bearer", expires_in: TOKEN_SECONDS }, head);
  }

  async function graphqlEndpoint(req, raw, reply) {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "");
    const refuse = (message, error) => reply(401, { errors: [{ message, extensions: { code: "UNAUTHENTICATED" } }] }, { "WWW-Authenticate": `Bearer realm="${REALM}"${error ? `, error="invalid_token", error_description="${error}"` : ""}` });
    if (!bearer) return refuse("Send an access token: Authorization: Bearer <token>. Get one from POST /oauth/token.");
    const t = tokens.get(bearer[1]);
    if (!t) return refuse("This access token isn't one the sandbox issued. Get one from POST /oauth/token.", "The access token is unknown");
    if (t.expiresAt <= clock.now()) return refuse(`The access token expired at ${iso(t.expiresAt)}. Get a new one from POST /oauth/token.`, "The access token expired");
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { errors: [{ message: "The request body isn't valid JSON." }] }); }
    if (typeof body?.query !== "string") return reply(400, { errors: [{ message: "The request body has no query." }] });
    return reply(200, await graphql({ schema, source: body.query, variableValues: body.variables, operationName: body.operationName, rootValue: root }));
  }

  function handle(req, res) {
    const reply = (status, body, headers = {}) => { res.writeHead(status, { "Content-Type": "application/json", ...headers }); res.end(JSON.stringify(body)); };
    const path = req.url.split("?")[0];
    if (path !== "/graphql" && path !== "/oauth/token") return reply(404, { errors: [{ message: "The API is at POST /graphql, and access tokens at POST /oauth/token." }] });
    if (req.method !== "POST") return reply(405, { errors: [{ message: "Send a POST request." }] }, { Allow: "POST" });
    let raw = "", size = 0;
    req.setEncoding("utf8");
    req.on("data", (c) => { size += c.length; if (size <= MAX_BODY) raw += c; });
    req.on("end", async () => {
      if (size > MAX_BODY) return reply(413, { errors: [{ message: "The request body is larger than 1 MB." }] });
      try { await (path === "/oauth/token" ? token(req, raw, reply) : graphqlEndpoint(req, raw, reply)); }
      catch (err) { console.error(err); reply(500, { errors: [{ message: "The sandbox failed to answer. Its console says why." }] }); }
    });
  }

  /** Resolves once every webhook delivery that has started is over. */
  async function settled() { while (inFlight.size) await Promise.allSettled([...inFlight]); }
  return { handle, settled };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || DEFAULTS.port), webhookUrl = process.env.WEBHOOK_URL || "";
  const api = createApi({ clientId: process.env.SANDBOX_CLIENT_ID, clientSecret: process.env.SANDBOX_CLIENT_SECRET, webhookUrl, webhookSecret: process.env.WEBHOOK_SECRET });
  http.createServer(api.handle).listen(port, () => console.log(`Brindlemark sandbox: GraphQL at http://localhost:${port}/graphql, tokens at http://localhost:${port}/oauth/token. ${webhookUrl ? `Events go to ${webhookUrl}.` : "No WEBHOOK_URL: events are recorded, not sent."}`));
}
