// The documentation of the Brindlemark sandbox, a fictional embedded-banking API (content/work/banking): eight pages
// under /work/banking-api, written in Markdown in content/work/banking/docs and shaped by Diátaxis.
//
// Placeholders in the Markdown take their content from what the build has just checked, so a page can't show an
// answer the sandbox no longer gives:
//   {{example:id}}         a recorded request and its response; {{example:id:curl}} shows a GraphQL request as curl
//   {{delivery:id}}        the HTTP request a webhook endpoint received, from the recorded example `id`
//   {{payload:id}}         that delivery's body, indented
//   {{file:name}}          a file of content/work/banking, as it is, with a link to it on GitHub
//   {{checks}}             what scripts/banking-examples.mjs checked on this build
//   {{figure:flow}}, {{figure:lifecycle}}   the two diagrams, drawn here as accessible SVG
//   {{src}}, {{clone}}     the source folder on GitHub, and the command that gets it
import { readFileSync } from "node:fs";
import { esc, unesc } from "./util.mjs";
import { render } from "./md.mjs";
import { SOURCE_BRANCH } from "./work.mjs";

const DIR = "content/work/banking";
const BASE = "/work/banking-api";
const REPO = "https://github.com/domail2karandeshmukh-cyber/portfolio";
const API = "Brindlemark Sandbox API";

/** The pages, in reading order. kind is the page's Diátaxis type. */
export const PAGES = [
  { slug: "", file: "overview", nav: "Overview", kind: "Explanation", title: "The Brindlemark Sandbox API",
    lead: "A GraphQL API for a fictional embedded-banking platform: onboard a company, open a payment account, send a SEPA credit transfer and receive signed webhooks. Every example on these pages is recorded from the sandbox on each build.",
    description: "Documentation of a fictional embedded-banking GraphQL API: OAuth 2.0, company onboarding with KYB, payment accounts, SEPA credit transfers, idempotency and signed webhooks. Every example is tested on each build." },
  { slug: "quickstart", file: "quickstart", nav: "Quickstart", kind: "Tutorial", title: "Quickstart: From an Access Token to a Booked Transfer",
    lead: "Take a fictional company from onboarding to its first booked SEPA transfer, and watch the webhook events arrive. About fifteen minutes.",
    description: "Tutorial: get an OAuth 2.0 access token, onboard a company, open a payment account, send a SEPA credit transfer, settle it and read its webhook events in the Brindlemark sandbox." },
  { slug: "authentication", file: "authentication", nav: "Authentication", kind: "How-to guide and reference", title: "Authentication",
    lead: "Get an access token with the OAuth 2.0 client credentials grant, send it with every request, and renew it before it expires.",
    description: "How to authenticate to the Brindlemark sandbox: the OAuth 2.0 client credentials grant, HTTP Basic or form credentials, Bearer tokens, expiry and the token errors." },
  { slug: "payments", file: "payments", nav: "Payments", kind: "Explanation and how-to guide", title: "Payments",
    lead: "Choose between SCT and SCT Inst, follow a payment through its four statuses, send it exactly once with an idempotency key, and check the IBAN first.",
    description: "SEPA credit transfers in the Brindlemark sandbox: SCT and SCT Inst compared, the payment lifecycle, balances, idempotency keys, IBAN checks and the problems a transfer can return." },
  { slug: "webhooks", file: "webhooks", nav: "Webhooks", kind: "How-to guide", title: "Webhooks",
    lead: "Verify each delivery's signature, answer within five seconds, and handle every event once, however many times it arrives.",
    description: "Webhooks of the Brindlemark sandbox: the request your endpoint receives, HMAC-SHA256 signature verification with a tolerance window, retries, duplicate deliveries and ordering, with code the build runs." },
  { slug: "errors", file: "errors", nav: "Errors and Troubleshooting", kind: "Reference", title: "Errors and Troubleshooting",
    lead: "Where each kind of failure appears, what each one means, and what to do about it.",
    description: "Reference of the Brindlemark sandbox's errors: HTTP statuses, GraphQL errors, every typed problem with its fields, and a troubleshooting table." },
  { slug: "changelog", file: "changelog", nav: "Changelog", kind: "Reference", title: "Changelog",
    lead: "What changed in the sandbox, release by release, and what counts as a breaking change.",
    description: "Changelog of the Brindlemark sandbox API, its versioning rules and what counts as a breaking change." },
  { slug: "compliance-context", file: "compliance", nav: "Compliance Context for Writers", kind: "Explanation", title: "Compliance Context for Writers",
    lead: "The EU rules that shape embedded-banking documentation, each fact linked to the official text it comes from, and what each one changes on the page.",
    description: "For technical writers: customer due diligence and AMLA, PSD2 strong customer authentication, the Instant Payments Regulation and Verification of Payee, DORA and the GDPR, each fact linked to its official source." },
];
const urlOf = (p) => (p.slug ? `${BASE}/${p.slug}` : BASE);
export const URLS = PAGES.map(urlOf);

const NOTICE = "An independent demonstration with fictional data. It isn't affiliated with or endorsed by Swan or any bank, and it isn't legal advice.";
const HEADER_NAMES = { "www-authenticate": "WWW-Authenticate", "cache-control": "Cache-Control", pragma: "Pragma", allow: "Allow" };
const fence = (lang, code) => "```" + lang + "\n" + code + "\n```";
const pretty = (v) => JSON.stringify(v, null, 2);
const number = (n) => n.toLocaleString("en-US");

/** A recorded example as Markdown: the request, then the response with the headers that matter. */
function example(e, as, shown = new Map()) {
  if (!e) throw new Error("banking docs: an example placeholder names no example");
  const r = e.response;
  let req;
  if (e.http) {
    const h = e.http, lines = [`curl -s${h.method === "POST" ? " -X POST" : ""} http://localhost:4100${h.path}`];
    if (h.basic) lines.push(`-u ${h.basic.join(":")}`);
    for (const [k, v] of Object.entries(h.headers || {})) lines.push(k === "Authorization" ? `-H "Authorization: ${v.replace("{token}", "$TOKEN")}"` : `-H '${k}: ${v}'`);
    for (const [k, v] of Object.entries(h.form || {})) lines.push(`-d ${k}=${v}`);
    if (h.body) lines.push(`-d '${h.body}'`);
    req = fence("bash", lines.join(" \\\n  "));
  } else if (as === "curl") {
    const body = pretty({ query: e.query, ...(e.variables ? { variables: e.variables } : {}) });
    req = fence("bash", `curl -s http://localhost:4100/graphql \\\n  -H 'Content-Type: application/json' \\\n  -H "Authorization: Bearer $TOKEN" \\\n  --data-binary @- <<'EOF'\n${body}\nEOF`);
  } else {
    const before = shown.get(e.query);
    req = (before ? `The operation of *${before}*${e.variables ? ", with these variables:" : ", again."}` : fence("graphql", e.query)) + (e.variables ? (before ? "\n\n" : "\n\nVariables:\n\n") + fence("json", pretty(e.variables)) : "");
    if (!before) shown.set(e.query, `Example: ${e.title}`);
  }
  const notes = [];
  if (!e.http && e.auth === "none") notes.push("Sent without an `Authorization` header.");
  if ((e.advance ?? 1) > 1) notes.push(`Sent ${number(e.advance)} seconds after the request before it, on the sandbox's clock.`);
  if (e.receiverFails) notes.push("Sent while the example endpoint answers HTTP 500 to the next delivery, as an endpoint that is down would.");
  const hs = Object.entries(r.headers || {}).map(([k, v]) => `\`${HEADER_NAMES[k] || k}: ${v}\``);
  const head = `Response, HTTP ${r.status}${hs.length ? `, with the header${hs.length > 1 ? "s" : ""} ${hs.length > 2 ? `${hs.slice(0, -1).join(", ")} and ${hs.at(-1)}` : hs.join(" and ")}` : ""}:`;
  return `**Example: ${e.title}**\n\n${req}${notes.length ? "\n\n" + notes.join(" ") : ""}\n\n${head}\n\n${fence("json", pretty(r.body))}`;
}

/** The first delivery recorded by an example that reads one webhook event. */
function deliveryOf(e) {
  const ev = e?.response?.body?.data?.webhookEvent, d = ev?.deliveries?.[0];
  if (!d) throw new Error(`banking docs: ${e?.id} has no recorded delivery`);
  return { ev, d };
}

// ---------- the figures

/** How the parts fit together: a wide drawing for a wide screen, a tall one for a phone. The words are the same. */
function flowFigure() {
  const title = "How a payment moves through the Brindlemark sandbox";
  const desc = "Your platform's server gets an access token with POST /oauth/token. With the token, it onboards a company as an account holder (onboardCompany), whose verification goes from PENDING to VERIFIED; opens a payment account with a fictional IBAN for it (openAccount); and sends a SEPA credit transfer from that account (initiateCreditTransfer), which goes from INITIATED to BOOKED. Each status change of the account holder or the payment is a webhook event, which the sandbox signs and posts to your webhook endpoint.";
  const rows = [
    ["Access token", "Bearer, valid for 3,600 seconds", "POST /oauth/token"],
    ["Account holder", "A company. KYB: PENDING, then VERIFIED", "onboardCompany"],
    ["Payment account", "A fictional IBAN and two balances", "openAccount"],
    ["Payment", "SEPA credit transfer: INITIATED to BOOKED", "initiateCreditTransfer"],
  ];
  const box = (x, y, w, h, t, lines, cls = "") => `<g class="bk-n${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text x="${x + 14}" y="${y + 24}" class="bk-t">${esc(t)}</text>${[].concat(lines).map((l, i) => `<text x="${x + 14}" y="${y + 44 + i * 19}" class="bk-s">${esc(l)}</text>`).join("")}</g>`;
  const marker = (id) => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="bk-head"/></marker></defs>`;
  // Wide: your side on the left, the sandbox on the right, one row per request.
  const W = [`<svg class="bk-wide" viewBox="0 0 720 448" role="img" aria-labelledby="bk-flow-t bk-flow-d"><title id="bk-flow-t">${esc(title)}</title><desc id="bk-flow-d">${esc(desc)}</desc>`, marker("bk-arw"),
    `<text x="20" y="22" class="bk-lane">Your side</text><rect x="366" y="32" width="346" height="408" rx="12" class="bk-sandbox"/><text x="384" y="22" class="bk-lane">Brindlemark sandbox</text>`,
    box(20, 46, 164, 262, "Your platform", ["Its server keeps the", "client secret and calls", "the API with the token."], " bk-you"),
    ...rows.map(([t, s, op], i) => { const y = 46 + i * 70; return box(384, y, 312, 56, t, s) + `<path d="M184 ${y + 28} H376" class="bk-e" marker-end="url(#bk-arw)"/><text x="277" y="${y + 20}" class="bk-op" text-anchor="middle">${esc(op)}</text>`; }),
    `<path d="M540 312 V356" class="bk-e bk-dash" marker-end="url(#bk-arw)"/><text x="552" y="339" class="bk-op">each status change</text>`,
    box(384, 364, 312, 56, "Webhook event", "Signed with HMAC-SHA256"),
    box(20, 364, 164, 56, "Your endpoint", "Verifies, then answers", " bk-you"),
    `<path d="M384 392 H192" class="bk-e" marker-end="url(#bk-arw)"/><text x="284" y="384" class="bk-op" text-anchor="middle">signed POST</text>`,
    `</svg>`].join("");
  // Narrow: the same steps, one under the other.
  const steps = [["Your platform", "Its server keeps the client secret", " bk-you"], ...rows.map(([t, s]) => [t, s, ""]), ["Webhook event", "Signed with HMAC-SHA256", ""], ["Your endpoint", "Verifies, then answers", " bk-you"]];
  const ops = [...rows.map((r) => r[2]), "each status change", "signed POST"];
  const ys = [4, 120, 216, 312, 408, 504, 610];
  const N = [`<svg class="bk-narrow" viewBox="0 0 340 670" role="img" aria-labelledby="bk-flow-tn bk-flow-dn"><title id="bk-flow-tn">${esc(title)}</title><desc id="bk-flow-dn">${esc(desc)}</desc>`, marker("bk-arn"),
    `<rect x="4" y="88" width="332" height="486" rx="12" class="bk-sandbox"/><text x="322" y="110" class="bk-lane" text-anchor="end">Brindlemark sandbox</text>`,
    ...steps.map(([t, s, cls], i) => box(16, ys[i], 308, 56, t, s, cls)),
    ...ops.map((op, i) => { const y1 = ys[i] + 56, y2 = ys[i + 1] - 6; return `<path d="M40 ${y1} V${y2}" class="bk-e${i === 4 ? " bk-dash" : ""}" marker-end="url(#bk-arn)"/><text x="54" y="${(i === 0 ? y1 + 18 : (y1 + y2) / 2 + 5)}" class="bk-op">${esc(op)}</text>`; }),
    `</svg>`].join("");
  return `<figure class="bk-fig bk-flow">${W}${N}<figcaption>Figure 1. How a payment moves through the sandbox. The mutations whose names start with <code>sandbox</code> stand in for the people and systems that act between these steps in a live system.</figcaption></figure>`;
}

/** The payment lifecycle as a state diagram: one drawing that reads at every width. */
function lifecycleFigure() {
  const title = "The payment lifecycle";
  const desc = "A payment starts INITIATED, with its amount reserved. When it is sent to the scheme it becomes PENDING. From PENDING it ends in one of two final statuses: BOOKED, when the scheme settles it and the amount is debited, or REJECTED, when it is refused and the amount is released. Each change records a webhook event.";
  const st = (x, y, w, name, sub, final) => `<g class="bk-n${final ? " bk-final" : ""}"><rect x="${x}" y="${y}" width="${w}" height="58" rx="8"/>${final ? `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="50" rx="5" class="bk-inner"/>` : ""}<text x="${x + w / 2}" y="${y + 26}" class="bk-t bk-mono" text-anchor="middle">${name}</text><text x="${x + w / 2}" y="${y + 45}" class="bk-s" text-anchor="middle">${esc(sub)}</text></g>`;
  const svg = [`<svg class="bk-life" viewBox="0 0 400 440" role="img" aria-labelledby="bk-life-t bk-life-d"><title id="bk-life-t">${title}</title><desc id="bk-life-d">${esc(desc)}</desc>`,
    `<defs><marker id="bk-arl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="bk-head"/></marker></defs>`,
    `<text x="200" y="14" class="bk-op" text-anchor="middle">initiateCreditTransfer</text><path d="M200 20 V42" class="bk-e" marker-end="url(#bk-arl)"/>`,
    st(104, 48, 192, "INITIATED", "Amount reserved"),
    `<path d="M200 106 V166" class="bk-e" marker-end="url(#bk-arl)"/><text x="212" y="141" class="bk-op">sent to the scheme</text>`,
    st(104, 174, 192, "PENDING", "Waiting for the scheme"),
    `<path d="M160 232 L104 308" class="bk-e" marker-end="url(#bk-arl)"/><text x="112" y="274" class="bk-op" text-anchor="end">settled</text>`,
    `<path d="M240 232 L296 308" class="bk-e" marker-end="url(#bk-arl)"/><text x="288" y="274" class="bk-op">refused</text>`,
    st(12, 316, 180, "BOOKED", "Amount debited", true), st(208, 316, 180, "REJECTED", "Amount released", true),
    `<text x="200" y="406" class="bk-s" text-anchor="middle">Double border: a final status.</text><text x="200" y="426" class="bk-s" text-anchor="middle">Each arrow records a webhook event.</text>`,
    `</svg>`].join("");
  return `<figure class="bk-fig bk-lifefig">${svg}<figcaption>Figure 1. The payment lifecycle. In the sandbox, <code>sandboxSettlePayment</code> makes both moves after <code>INITIATED</code>, one after the other.</figcaption></figure>`;
}

const FIGURES = { flow: flowFigure, lifecycle: lifecycleFigure };

/** One page's Markdown with its placeholders filled. */
function fill(md, { book, checks }) {
  const ex = Object.fromEntries(book.examples.map((e) => [e.id, e]));
  const src = `${REPO}/blob/${SOURCE_BRANCH}/${DIR}`;
  const shown = new Map(); // the operations this page has shown, with the title of the example that showed each
  return md
    .replace(/\{\{example:([\w-]+)(?::(curl))?\}\}/g, (_, id, as) => example(ex[id] || (() => { throw new Error(`banking docs: no example ${id}`); })(), as, shown))
    .replace(/\{\{delivery:([\w-]+)\}\}/g, (_, id) => {
      const { ev, d } = deliveryOf(ex[id]);
      return fence("http", ["POST /webhooks HTTP/1.1", ...d.headers.map((h) => `${h.name}: ${h.value}`), "", ev.payload].join("\n"));
    })
    .replace(/\{\{payload:([\w-]+)\}\}/g, (_, id) => fence("json", pretty(JSON.parse(deliveryOf(ex[id]).ev.payload))))
    .replace(/\{\{file:([\w.-]+)\}\}/g, (_, f) => `${fence("javascript", readFileSync(`${DIR}/${f}`, "utf8").trimEnd())}\n\nThe whole file: [${f} on GitHub](${src}/${f}).`)
    .replace(/\{\{checks\}\}/g, () => checks.map((c) => `- ${c.name}`).join("\n"))
    .replace(/\{\{src\}\}/g, src)
    .replace(/\{\{blob\}\}/g, `${REPO}/blob/${SOURCE_BRANCH}`)
    .replace(/\{\{clone\}\}/g, `git clone${SOURCE_BRANCH === "main" ? "" : ` --branch ${SOURCE_BRANCH}`} ${REPO}.git`)
    .replace(/\{\{count\}\}/g, String(book.examples.length));
}

/**
 * A table that a phone shows as one block per row (src/banking.css). Each cell carries its column's name, and explicit
 * roles keep the table a table for screen readers when the stylesheet changes how it is drawn.
 */
function stackable(inner) {
  const heads = [...((/<thead>[\s\S]*?<\/thead>/.exec(inner) || [""])[0]).matchAll(/<th>([\s\S]*?)<\/th>/g)].map((m) => unesc(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim());
  const rows = (html) => html.replace(/<tr>([\s\S]*?)<\/tr>/g, (_, cells) => { let i = 0; return `<tr role="row">${cells.replace(/<td>/g, () => `<td role="cell" data-label="${esc(heads[i++] || "")}">`)}</tr>`; });
  const out = inner.replace(/<thead>([\s\S]*?)<\/thead>/, (_, h) => `<thead role="rowgroup">${h.replace(/<tr>/g, '<tr role="row">').replace(/<th>/g, '<th role="columnheader">')}</thead>`)
    .replace(/<tbody>([\s\S]*?)<\/tbody>/, (_, b) => `<tbody role="rowgroup">${rows(b)}</tbody>`);
  return `<table role="table" class="bk-table">${out}</table>`;
}

/** The set's navigation: every page, the open one marked, with its Diátaxis type. */
function setNav(current) {
  return `<nav class="bk-nav" aria-label="${API} documentation"><p class="bk-nav-h">${API}</p><ol>${PAGES.map((p) => `<li><a href="${urlOf(p)}"${p === current ? ' aria-current="page"' : ""}><span>${esc(p.nav)}</span><small>${esc(p.kind)}</small></a></li>`).join("")}</ol></nav>`;
}

/** Every page of the set, ready for library.extra(). */
export function bankingPages({ book, checks }) {
  return PAGES.map((p, i) => {
    let md = fill(readFileSync(`${DIR}/docs/${p.file}.md`, "utf8"), { book, checks });
    const out = render(md, { link: (h) => h });
    let html = out.html.replace(/<p>\{\{figure:(\w+)\}\}<\/p>/g, (_, f) => {
      if (!FIGURES[f]) throw new Error(`banking docs: no figure ${f}`);
      return FIGURES[f]();
    });
    html = html
      .replace(/<td>([\s\S]*?)<\/td>/g, (_, c) => `<td>${c.replace(/<code>([^<]+)<\/code>/g, (m, t) => `<code>${t.length < 24 ? t : t.replace(/([./_])(?=[A-Za-z])/g, "$1<wbr>")}</code>`)}</td>`)
      .replace(/<pre class="code"/g, '<pre tabindex="0" class="code"')
      .replace(/<table>([\s\S]*?)<\/table>/g, (_, t) => stackable(t));
    if (/\{\{[\w:-]+\}\}/.test(html)) throw new Error(`banking docs: ${p.file}.md has a placeholder left: ${html.match(/\{\{[\w:-]+\}\}/)[0]}`);
    const prev = PAGES[i - 1], next = PAGES[i + 1];
    const pager = `<nav class="bk-pager" aria-label="Previous and next page">${prev ? `<a class="btn line sm" href="${urlOf(prev)}"><span>Previous</span>${esc(prev.nav)}</a>` : "<span></span>"}${next ? `<a class="btn line sm bk-next" href="${urlOf(next)}"><span>Next</span>${esc(next.nav)}</a>` : ""}</nav>`;
    const body = `<link rel="stylesheet" href="/work.css"><link rel="stylesheet" href="/banking.css">
<div class="wk wdoc bk">
<header class="w-head"><p class="w-kicker">${API} · ${esc(p.kind)}</p><h1>${esc(p.title)}</h1><p class="w-lead">${esc(p.lead)}</p>
<p class="bk-notice"><b>Fictional sandbox.</b> ${NOTICE}</p></header>
<div class="bk-grid"><article class="w-article bk-article">${html}${pager}</article>${setNav(p)}</div>
<aside class="w-end"><p>The sandbox, its schema, its examples and these pages are in <a href="${REPO}/tree/${SOURCE_BRANCH}/${DIR}">content/work/banking</a>. Brindlemark is invented for this demonstration; it isn't connected to any company's service. My experience is in IT, security and SaaS documentation; this sample shows how I would document an embedded-banking API. <a href="/work/graphql-api">Another API guide: the library API</a></p></aside>
</div><script src="/work.js" defer></script>`;
    const trail = [["Portfolio", "/"], ["Banking and FinTech", "/industries/banking-fintech"], ...(p.slug ? [[API, BASE], [p.nav]] : [[API]])];
    return { path: urlOf(p), title: p.slug ? `${p.title} · ${API}` : p.title, description: p.description, trail, body,
      kind: "API documentation sample", shelf: "Banking and FinTech", text: out.text.length ? out.text : [{ id: "", title: p.title, text: p.lead }] };
  });
}
