The sandbox records an event each time an account holder's verification status or a payment's status changes. When `WEBHOOK_URL` is set, it sends each event to that address as an HTTP `POST`, signed with the webhook secret. Your endpoint checks the signature, answers within 5 seconds, and handles each event once, however many times it arrives.

## What Your Endpoint Receives

This is the delivery the sandbox recorded for `evt_0005`, the event of the [Quickstart's](/work/banking-api/quickstart#step-8-settle-the-transfer) payment reaching `BOOKED`, with the headers the sandbox sets:

{{delivery:event-delivery}}

| Header | What it holds |
|---|---|
| `Brindlemark-Event-Id` | The event's ID. Every delivery of the event carries the same one. |
| `Brindlemark-Timestamp` | When this delivery was sent, in seconds since 1970-01-01T00:00:00Z. |
| `Brindlemark-Signature` | `v1=` and the HMAC-SHA256, in hexadecimal, of the timestamp, a dot and the body, made with the webhook secret. |

The body is one line of JSON. Indented, it reads:

{{payload:event-delivery}}

| Field | What it holds |
|---|---|
| `id` | The event's ID, the same as `Brindlemark-Event-Id`. |
| `type` | What changed. See the table below. |
| `createdAt` | When the change happened, in UTC. |
| `data` | The ID of the object that changed, its previous status, and its new status. |

| `type` | Sent when | `data` |
|---|---|---|
| `account_holder.verification_status_changed` | An account holder is onboarded (`PENDING`), and when its verification ends (`VERIFIED` or `REFUSED`). | `accountHolderId`, `previousStatus`, `status` |
| `payment.status_changed` | A payment is initiated, and at each status after that. | `paymentId`, `previousStatus`, `status`, and `rejectionReason` when the status is `REJECTED` |

An event carries IDs and statuses, not the whole object. To act on it, read the object from the API: the answer is its state now.

## Verify the Signature

Anyone who finds your endpoint's address can post to it. The signature proves that a delivery comes from the sandbox and that nobody changed it on the way. Check it before you trust anything in the body:

1. Read the body as raw bytes, before any JSON parsing.
2. Make the HMAC-SHA256 of the `Brindlemark-Timestamp` value, a dot and the raw body, with your webhook secret.
3. Compare it with the hexadecimal digits of `Brindlemark-Signature`, in constant time.
4. Check that the timestamp is within 300 seconds of your clock.
5. If any check fails, answer HTTP 400 and do nothing else.

This is the function the example endpoint uses:

{{file:verify.mjs}}

- **Why the raw bytes.** Parsing the JSON and writing it again can change the bytes: the spaces, the order of the keys, the way a character is escaped. The signature covers the bytes as sent, so verify those.
- **Why constant time.** A comparison that stops at the first wrong character takes longer the more characters are right, and an attacker can measure that. `timingSafeEqual` takes the same time either way.
- **Why a tolerance window.** A delivery someone recorded and posts again later still has a valid signature. Its timestamp is old, and the timestamp is part of what is signed, so it can't be changed without breaking the signature. Allow for clocks a little apart; keep your server's clock synchronized.

## Answer Within 5 Seconds

The sandbox waits 5 seconds for an answer. Any 2xx status is a success. Any other status, or no answer in time, is a failed delivery, which the sandbox sends again.

So answer first and work after: check the signature, record the event, answer `200`, then do the slow work, such as updating your records or notifying a user, from your own queue.

## Retries

After a failed delivery, the sandbox tries again: 10 seconds after the first attempt, 60 seconds after the second and 300 seconds after the third, four attempts in all. Every attempt carries the same event ID and the same body, with a new timestamp and a new signature. Once one succeeds, the sandbox stops.

Here, the example endpoint is down for one delivery:

{{example:retry-trigger}}

The event's first delivery failed, and the sandbox has scheduled the next:

{{example:retry-scheduled}}

Ten seconds later:

{{example:retry-events}}

The two deliveries share `evt_0009` and the body. Their timestamps differ, so their signatures do too.

## Duplicates and Order

Delivery is at least once. An event can arrive twice: when your endpoint did the work but answered too late, the sandbox sends it again; and you can ask for any event again:

{{example:resend}}

Handle each event once. Keep the IDs of the events you have accepted, and when an ID comes back, answer `200` without doing the work again. The example endpoint keeps them in memory. A live endpoint keeps them in a database table with a unique key, so that two deliveries arriving at the same moment can't both get through.

Don't rely on the order of arrival either. Deliveries don't wait for each other: when a payment is settled, its `PENDING` and `BOOKED` events are sent at the same moment and can arrive in either order, and a retried event arrives after events that happened later. To know a payment's status, compare the events' `createdAt`, or read the payment from the API.

## A Complete Endpoint

The example endpoint puts the above together: it verifies, deduplicates, answers, then hands the event to your code.

{{file:receiver.mjs}}

Run it with `node content/work/banking/receiver.mjs`, and start the sandbox with `WEBHOOK_URL=http://localhost:3000/webhooks`. If you change the secret, set the same `WEBHOOK_SECRET` for both.

## How the Build Tests This Code

The code on this page is the code that runs. On each build of this site, [scripts/banking-examples.mjs]({{blob}}/scripts/banking-examples.mjs) starts the sandbox with the example endpoint on a real port, sends every example of these pages, then checks:

{{checks}}

If one of these fails, the build stops.
