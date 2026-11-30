// Sends every example of the Brindlemark sandbox documentation (content/work/banking/examples.json) to a fresh
// sandbox, in order, over HTTP, and compares each answer with the one recorded. `--record` writes the answers instead.
//
// The sandbox runs with a clock this script moves by hand (one second before each request, or `advance` seconds), and
// with random bytes it can repeat, so two runs give the same tokens, IDs and times. Its webhook events go to the
// receiver the documentation shows (content/work/banking/receiver.mjs), on a real port.
//
// After the examples, it checks the code the Webhooks page shows: the verification function against a recorded
// delivery, and the receiver against what it was sent. The pages at /work/banking-api show the recorded requests and
// answers, so a change to the sandbox that changes an answer, or breaks that code, fails the build.
import http from "node:http";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createApi, RETRY_DELAYS, TOKEN_SECONDS } from "../content/work/banking/server.mjs";
import { verifyWebhook, TOLERANCE_SECONDS } from "../content/work/banking/verify.mjs";
import { createReceiver } from "../content/work/banking/receiver.mjs";

const FILE = "content/work/banking/examples.json";
/** The response headers worth showing: the ones the documentation explains. */
const KEEP = ["www-authenticate", "cache-control", "pragma", "allow"];

/** A clock that moves only when it is told to, and runs the timers that fall due. */
function handClock(startMs) {
  let now = startMs, timers = [];
  return {
    now: () => now,
    setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn }); },
    advance(seconds) {
      now += seconds * 1000;
      const due = timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at);
      timers = timers.filter((t) => t.at > now);
      for (const t of due) t.fn();
    },
  };
}

/** Random bytes that are the same on every run: SHA-256 of a counter. */
function repeatable(seed) {
  let n = 0;
  return (size) => {
    const out = Buffer.alloc(size);
    for (let off = 0; off < size;) off += createHash("sha256").update(`${seed}:${n++}`).digest().copy(out, off);
    return out;
  };
}

const listen = (server) => new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));

export async function runExamples({ record = false } = {}) {
  const book = JSON.parse(await fs.readFile(FILE, "utf8"));
  const clock = handClock(Date.parse(book.clockStart));

  // The receiver from the Webhooks page, behind a switch that makes it fail, as an endpoint that is down would.
  let failNext = 0, failed = 0;
  const handled = [];
  const receiver = createReceiver({ secret: book.webhookSecret, handle: (e) => handled.push(e), now: clock.now });
  const endpoint = http.createServer((req, res) => {
    if (failNext > 0) { failNext--; failed++; req.resume(); res.writeHead(500).end(); return; }
    receiver(req, res);
  });
  const endpointPort = await listen(endpoint);

  const api = createApi({ clientId: book.client.id, clientSecret: book.client.secret, webhookSecret: book.webhookSecret, webhookUrl: `http://127.0.0.1:${endpointPort}/webhooks`, clock, random: repeatable("brindlemark-examples") });
  const server = http.createServer(api.handle);
  const base = `http://127.0.0.1:${await listen(server)}`;
  const differ = [], posted = {};
  let token = "";
  try {
    for (const ex of book.examples) {
      clock.advance(ex.advance ?? 1);
      await api.settled();
      if (ex.receiverFails) failNext = ex.receiverFails;
      let path = "/graphql", init;
      if (ex.http) {
        path = ex.http.path;
        const headers = { ...(ex.http.headers || {}) };
        if (ex.http.basic) headers.Authorization = `Basic ${Buffer.from(ex.http.basic.join(":")).toString("base64")}`;
        if (ex.http.form) headers["Content-Type"] = "application/x-www-form-urlencoded";
        for (const k of Object.keys(headers)) headers[k] = headers[k].replace("{token}", token);
        init = { method: ex.http.method, headers, body: ex.http.form ? new URLSearchParams(ex.http.form).toString() : ex.http.body };
      } else {
        const headers = { "Content-Type": "application/json", ...(ex.auth === "none" ? {} : { Authorization: `Bearer ${token}` }) };
        init = { method: "POST", headers, body: JSON.stringify({ query: ex.query, ...(ex.variables ? { variables: ex.variables } : {}) }) };
      }
      const res = await fetch(base + path, init);
      const text = await res.text();
      const headers = Object.fromEntries(KEEP.filter((h) => res.headers.has(h)).map((h) => [h, res.headers.get(h)]));
      const got = { status: res.status, ...(Object.keys(headers).length ? { headers } : {}), body: text ? JSON.parse(text) : null };
      if (ex.http?.path === "/oauth/token" && res.status === 200) token = got.body.access_token;
      await api.settled();
      if (record) ex.response = got;
      else if (JSON.stringify(got) !== JSON.stringify(ex.response)) differ.push(ex.id);
    }
    await new Promise((r) => setImmediate(r)); // the receiver handles an event just after it answers
    const ev = book.examples.find((e) => e.id === "event-delivery")?.response?.body?.data?.webhookEvent;
    if (ev) {
      const headers = Object.fromEntries(ev.deliveries[0].headers.map((h) => [h.name, h.value]));
      const post = (body) => fetch(`http://127.0.0.1:${endpointPort}/webhooks`, { method: "POST", headers, body }).then((r) => r.status);
      posted.changed = await post(ev.payload.replace("BOOKED", "BOOKEE"));
      posted.replayed = await post(ev.payload);
    }
  } finally { server.close(); endpoint.close(); }
  if (record) await fs.writeFile(FILE, JSON.stringify(book, null, 1) + "\n");

  // ---------- the code on the Webhooks page, run against what was recorded
  const byId = Object.fromEntries(book.examples.map((e) => [e.id, e]));
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok: !!ok });
  const ev = byId["event-delivery"]?.response?.body?.data?.webhookEvent;
  const first = ev?.deliveries?.[0];
  if (ev && first) {
    const h = Object.fromEntries(first.headers.map((x) => [x.name, x.value]));
    const at = Number(h["Brindlemark-Timestamp"]) * 1000;
    const verify = (o) => verifyWebhook({ rawBody: ev.payload, timestamp: h["Brindlemark-Timestamp"], signature: h["Brindlemark-Signature"], secret: book.webhookSecret, now: at + 30_000, ...o });
    check("The recorded delivery passes verifyWebhook 30 seconds after it was sent.", verify({}).ok);
    check("The same delivery with one character of the body changed fails: the signature doesn't match.", verify({ rawBody: ev.payload.replace("BOOKED", "BOOKEE") }).reason === "The signature doesn't match.");
    check("The same delivery checked with another secret fails.", verify({ secret: "another-secret" }).reason === "The signature doesn't match.");
    check(`The same delivery received ${TOLERANCE_SECONDS + 1} seconds after it was sent fails: it is outside the tolerance window.`, verify({ now: at + (TOLERANCE_SECONDS + 1) * 1000 }).reason === "The timestamp is outside the window.");
    check("A signature with a hexadecimal digit missing fails before any comparison.", verify({ signature: h["Brindlemark-Signature"].slice(0, -1) }).reason === "The signature is missing or malformed.");
  } else check("The examples include the recorded delivery of event-delivery.", false);
  const ids = handled.map((e) => e.id);
  const events = Math.max(0, ...book.examples.flatMap((e) => JSON.stringify(e.response?.body ?? "").match(/evt_\d{4}/g) || []).map((x) => Number(x.slice(4))));
  check(`The example endpoint handled each of the ${events} events once: one reached it only on its retry, and one reached it again on request and wasn't handled twice.`, ids.length === new Set(ids).size && ids.length === events);
  check("The endpoint failed once, as the retry example asks, and the sandbox tried again.", failed === 1 && JSON.stringify(byId["retry-events"]?.response?.body ?? "").includes('"RETRY"'));
  check("The recorded delivery with one character of its body changed, posted to the example endpoint, is refused with HTTP 400.", posted.changed === 400);
  check("The same delivery posted again, unchanged, over an hour after it was sent is refused with HTTP 400: a replay outside the window.", posted.replayed === 400);
  check(`The retry came ${RETRY_DELAYS[0]} seconds after the failed delivery.`, (() => {
    const d = byId["retry-events"]?.response?.body?.data?.webhookEvents?.[0]?.deliveries || [];
    return d.length === 2 && Date.parse(d[1].sentAt) - Date.parse(d[0].sentAt) === RETRY_DELAYS[0] * 1000;
  })());
  check(`An access token stops working ${TOKEN_SECONDS.toLocaleString("en-US")} seconds after it is issued.`, byId["expired-token"]?.response?.status === 401);
  return { count: book.examples.length, failed: differ, checks, book };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rec = process.argv.includes("--record");
  const r = await runExamples({ record: rec });
  console.log(`${r.count} examples${rec ? " recorded" : `, ${r.count - r.failed.length} match`}${r.failed.length ? `; differ: ${r.failed.join(", ")}` : ""}`);
  for (const c of r.checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.name}`);
  process.exit(r.failed.length || r.checks.some((c) => !c.ok) ? 1 : 0);
}
