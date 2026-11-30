A payment in the sandbox is a SEPA credit transfer: euros sent from one of your account holders' payment accounts to a creditor's IBAN. This page explains the two schemes and the four statuses, then shows how to send a payment exactly once and how the sandbox checks what you send.

## Choose a Scheme: SCT or SCT Inst

Set `scheme` in the input: `SCT`, the default, or `SCT_INST`.

| Aspect | `SCT`: SEPA Credit Transfer | `SCT_INST`: SEPA Instant Credit Transfer |
|---|---|---|
| When the money arrives | The payer's payment service provider makes sure the amount is credited to the payee's provider's account by the end of the following business day ([Directive (EU) 2015/2366, Article 83(1)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366)). | The payee's payment service provider makes the amount available on the payee's account within 10 seconds of the payer's provider receiving the order ([Regulation (EU) No 260/2012, Article 5a(4)(c), as amended by Regulation (EU) 2024/886](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)). |
| In the sandbox | `INITIATED` until you call `sandboxSettlePayment`. | The same: the sandbox keeps no time for either scheme. |

Three more facts about SCT Inst shape what a product should tell its users:

- **It runs at any hour.** The European Payments Council says the services based on the SCT Inst scheme are available 24 hours a day, on all calendar days of the year ([EPC, SEPA Instant Credit Transfer](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer)).
- **The scheme sets no maximum amount.** There is no longer a maximum amount at scheme level, and each payment service provider may set its own limits ([EPC](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer)). A limit your users meet is your platform's or your provider's, so name it that way, never "the SEPA Instant limit".
- **It costs no more than a standard transfer.** A payment service provider's charges for sending or receiving an instant credit transfer may not be higher than its charges for other credit transfers of the same type ([Regulation (EU) No 260/2012, Article 5b(1), as amended](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).

## Follow a Payment Through Its Statuses

{{figure:lifecycle}}

| Status | What it means | Available balance | Booked balance | Final |
|---|---|---|---|---|
| `INITIATED` | Brindlemark accepted the payment. | Lower by the amount: it is reserved. | Unchanged | No |
| `PENDING` | The payment was sent to the scheme. | Unchanged | Unchanged | No |
| `BOOKED` | The scheme settled it, and it was debited. | Unchanged | Lower by the amount | Yes |
| `REJECTED` | It didn't go through. | Back up by the amount: the reservation is released. | Unchanged | Yes |

Each change records a `payment.status_changed` webhook event, and the payment's `statusHistory` lists every status with its time. A payment never leaves `BOOKED` or `REJECTED`.

## Send a Transfer

`initiateCreditTransfer` takes one input:

| Field | Rule |
|---|---|
| `accountId` | A payment account of the sandbox. |
| `amount.value` | Above zero, with at most two decimals, as a string: `1250`, `1250.5` or `1250.50`. |
| `amount.currency` | `EUR`. SEPA credit transfers are in euros. |
| `creditor.name` | 1 to 70 characters. |
| `creditor.iban` | An IBAN of a country the sandbox sends to, with or without spaces. See [Check the IBAN Before You Send](#check-the-iban-before-you-send). |
| `scheme` | `SCT` or `SCT_INST`. `SCT` if you leave it out. |
| `reference` | Optional, up to 140 characters: the text the creditor sees. |
| `idempotencyKey` | 1 to 64 letters, digits, hyphens or underscores, made by you for this payment. |

The [Quickstart](/work/banking-api/quickstart#step-7-send-a-sepa-credit-transfer) sends an `SCT` transfer. This one is instant:

{{example:transfer-instant}}

When a request breaks more than one rule, the answer names the first problem in this order: the fields, then the idempotency key, then the account, the amount, the currency, the IBAN, and last the balance. [Errors and Troubleshooting](/work/banking-api/errors#problems) lists every problem.

## Send a Payment Once: Idempotency Keys

A request can fail after it reached the API: the connection drops, a proxy times out, your process restarts. You can't tell whether the payment was made. With an idempotency key, you don't have to: send the same request again, with the same key, and the sandbox returns the payment the first request made.

{{example:transfer-again}}

It is the same payment, `pay_0001`, with the balances the first request left. No second payment was made, and no new event was recorded.

A key belongs to one payment. Sent with a different input, it is refused:

{{example:transfer-key-reused}}

The rules:

- **One key for each payment**, made by you before the first attempt, such as a UUID. Keep it with the payment in your own records, so a retry after a restart finds it.
- **The same key and the same input** return the same payment, in the status it has now.
- **The same input** means the same account, amount, currency, creditor, scheme and reference. Spaces in the IBAN don't count, and neither does the way the amount is written: `1250` and `1250.00` are the same amount.
- **The same key with a different input** returns `IdempotencyKeyReusedProblem`, with the ID of the payment the key made.
- **A refused request doesn't use its key.** If a problem stopped the request, fix the input and send it with the same key.
- **The sandbox keeps keys while it runs.** A restart forgets them, with everything else.

## Settle a Payment in the Sandbox

`sandboxSettlePayment` plays the part of the scheme. It moves an `INITIATED` payment to `PENDING`, then to the outcome you choose, `BOOKED` or `REJECTED`, and records an event for each change. The [Quickstart](/work/banking-api/quickstart#step-8-settle-the-transfer) books a payment; this one is rejected:

{{example:settle-rejected}}

The rejection released the 300.00 that `INITIATED` had reserved, so the available balance is back to 3,750.00.

A final status stays final:

{{example:settle-again}}

## Check the IBAN Before You Send

The sandbox checks a creditor's IBAN in four steps, as ISO 13616 defines an IBAN:

1. **Its form:** two letters, two check digits, then up to 30 letters or digits. Spaces are removed first.
2. **Its country:** one of the eleven the sandbox sends to: Austria, Belgium, Finland, France, Germany, Ireland, Italy, Luxembourg, the Netherlands, Portugal and Spain.
3. **Its length:** the length of an IBAN of that country, 22 characters for Germany.
4. **Its check digits:** move the first four characters to the end, replace each letter with a number (A is 10, B is 11, up to Z, 35), and divide by 97. The remainder must be 1.

For the documentation example `DE89 3704 0044 0532 0130 00`, step 4 makes `370400440532013000131489`, whose remainder modulo 97 is 1. Change the last digit and the remainder is 28:

{{example:transfer-checksum}}

Sandbox IBANs fail at step 2, on purpose: `ZZ` is no country's code.

{{example:transfer-sandbox-iban}}

A valid checksum catches typing mistakes. It doesn't say whether the account exists, or whether it belongs to the name you typed: in a live system, Verification of Payee checks the name, before the payer authorises the transfer. See [Compliance Context for Writers](/work/banking-api/compliance-context#instant-payments-regulation-eu-2024886-and-verification-of-payee).

## Other Problems a Transfer Can Return

{{example:transfer-insufficient}}

{{example:transfer-currency}}

{{example:transfer-zero}}
