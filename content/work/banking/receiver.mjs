// A webhook endpoint for the Brindlemark sandbox: it verifies each delivery,
// answers at once, and handles each event once, however many times it
// arrives. The site's build runs it against the sandbox's real deliveries.
//
//   node content/work/banking/receiver.mjs
//
// It listens at http://localhost:3000/webhooks. Environment: PORT (3000) and
// WEBHOOK_SECRET, the same secret the sandbox signs with.
import http from "node:http";
import { fileURLToPath } from "node:url";
import { verifyWebhook } from "./verify.mjs";

/** An HTTP handler. `handle(event)` does the work, after the answer. */
export function createReceiver({ secret, handle, now = () => Date.now() }) {
  // The IDs of the events already accepted. In production: a table with a
  // unique key, so two deliveries at the same moment can't both pass.
  const seen = new Set();
  return (req, res) => {
    if (req.method !== "POST" || req.url !== "/webhooks") {
      res.writeHead(404).end();
      return;
    }
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      // Verify these bytes, not a parsed and re-serialized copy.
      const rawBody = Buffer.concat(chunks);
      const check = verifyWebhook({
        rawBody,
        timestamp: req.headers["brindlemark-timestamp"],
        signature: req.headers["brindlemark-signature"],
        secret,
        now: now(),
      });
      if (!check.ok) {
        res.writeHead(400, { "Content-Type": "text/plain" }).end(check.reason);
        return;
      }
      const event = JSON.parse(rawBody);
      if (seen.has(event.id)) {
        res.writeHead(200).end(); // a retry or a resend: already accepted
        return;
      }
      seen.add(event.id);
      res.writeHead(200).end(); // answer now; slow work comes after
      setImmediate(() => handle(event));
    });
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const receiver = createReceiver({
    secret: process.env.WEBHOOK_SECRET || "sandbox-webhook-secret",
    handle: (e) => console.log(e.id, e.type, JSON.stringify(e.data)),
  });
  http.createServer(receiver).listen(port, () => {
    console.log(`Webhook receiver at http://localhost:${port}/webhooks`);
  });
}
