In this tutorial you act as a platform's server. You get an access token, onboard a fictional company, open a payment account for it, send a SEPA credit transfer, settle it, and read the webhook events that each change produced.

Every answer below is the one the sandbox gave on this site's last build. Your answers will be the same, except for the access token, the times and the signatures.

## Before You Start

- Start the sandbox and the example webhook endpoint, as [Run the Sandbox](/work/banking-api#run-the-sandbox) describes. Keep the endpoint's terminal in view: it prints a line for each event it accepts.
- Use a fresh sandbox. The IDs on this page, such as `ah_0001` and `pay_0001`, are the first ones a sandbox gives. If you have sent other requests since it started, restart it.

## Step 1: Get an Access Token

Your platform's server exchanges its client ID and secret for an access token:

{{example:token}}

Keep the token in a shell variable for the next steps, with the value from your own answer:

```bash
export TOKEN=sbx_your_access_token
```

The token lasts 3,600 seconds. If it expires before you finish, repeat this step.

## Step 2: Onboard a Company

Every GraphQL request is a `POST` to `/graphql` with the token in the `Authorization` header. This one registers a company as an account holder:

{{example:onboard:curl}}

The account holder starts as `PENDING`: Brindlemark checks a company before it can hold money. The rest of this tutorial shows each request as its GraphQL operation and its variables. Send them the way this step does, with the operation as `query` and the variables as `variables`.

## Step 3: Try to Open an Account Too Early

{{example:open-too-early}}

The sandbox refuses, and says why in the answer itself. A refusal like this is a problem: a type of its own in the mutation's result, with a `message` and fields you can act on. Every mutation on these pages asks for `__typename` and `... on Problem { message }`, so the answer always says which type it is.

## Step 4: Simulate the Verification

In a live system, a compliance team decides. In the sandbox, you do:

{{example:verify}}

## Step 5: Open a Payment Account

{{example:open-account}}

The IBAN starts with `ZZ`, which is no country's code: sandbox IBANs can't be mistaken for real ones. The account opens empty.

## Step 6: Add Sandbox Money

{{example:credit}}

## Step 7: Send a SEPA Credit Transfer

The creditor's IBAN is a well-known documentation example. The idempotency key is one you make for this payment, such as a UUID:

{{example:transfer}}

Two balances moved apart. The available balance is lower by 1,250.00, because the amount is reserved for the payment. The booked balance is unchanged until the payment is booked.

If the connection had dropped before the answer arrived, you would send the same request again with the same key, and get this same payment, not a second one. [Payments](/work/banking-api/payments#send-a-payment-once-idempotency-keys) shows how.

## Step 8: Settle the Transfer

In a live system, the scheme settles a transfer. In the sandbox, you do:

{{example:settle}}

The payment went through `PENDING` to `BOOKED`, and both balances now show 3,750.00.

## Step 9: Read the Webhook Events

Each status change produced an event. Ask for the payment's events:

{{example:payment-events}}

Each event was delivered once, and the endpoint answered `200`. The endpoint's terminal shows a line for each of the five events so far: two for the account holder and three for the payment. `payload` is the exact body of each delivery; [Webhooks](/work/banking-api/webhooks) shows how to check its signature.

## What You Did

- You got an access token with the OAuth 2.0 client credentials grant.
- You onboarded a company, and saw it refused an account until its verification ended.
- You opened a payment account and funded it.
- You sent a SEPA credit transfer with an idempotency key, and saw the amount reserved, then booked.
- You read the webhook events that recorded each change.

## Next Steps

- [Payments](/work/banking-api/payments): instant transfers, rejected payments, idempotency keys and IBAN checks.
- [Webhooks](/work/banking-api/webhooks): verify signatures, and handle retries and duplicate deliveries.
- [Errors and Troubleshooting](/work/banking-api/errors): every problem the sandbox can return.
