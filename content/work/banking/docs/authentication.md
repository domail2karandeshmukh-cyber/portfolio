The sandbox uses the OAuth 2.0 client credentials grant. Your platform's server sends its client ID and secret to the token endpoint, gets an access token, and sends that token with every GraphQL request. No user takes part: the token acts for your platform.

| Setting | Value in the sandbox |
|---|---|
| Token endpoint | `POST http://localhost:4100/oauth/token` |
| Grant type | `client_credentials` |
| Client ID | `sandbox-demo`, or `SANDBOX_CLIENT_ID` |
| Client secret | `sandbox-demo-secret`, or `SANDBOX_CLIENT_SECRET` |
| Token type | `Bearer` |
| Lifetime | 3,600 seconds, given as `expires_in` |

## Get an Access Token

Send the grant type and your credentials as a form, `application/x-www-form-urlencoded`. curl's `-d` sends that type:

{{example:token}}

| Field | What it is |
|---|---|
| `access_token` | The token to send with each request. Treat it like a password: don't log it. |
| `token_type` | Always `Bearer`. |
| `expires_in` | Seconds until the token stops working. |

`Cache-Control: no-store` tells every cache on the way not to keep the answer, because it holds a credential.

## Authenticate with HTTP Basic Instead

You can send the client ID and secret in an `Authorization: Basic` header instead of the form. curl's `-u` builds it:

{{example:token-basic}}

Use one method in a request. A request that sends the secret both ways is refused with `invalid_request`.

## Send the Token

Send the token in the `Authorization` header of every request to `/graphql`:

```http
Authorization: Bearer sbx_your_access_token
```

A request without it is refused with HTTP 401, before any GraphQL runs:

{{example:no-token}}

The `WWW-Authenticate` header names the scheme the API expects: `Bearer`.

## Renew the Token

The sandbox gives no refresh token. When a token is close to its end, ask for a new one with the same request as the first time.

1. Read `expires_in` from the answer, rather than writing 3,600 into your code.
2. Ask for a new token a little before that time, such as a minute before.
3. If a request is refused with `error="invalid_token"` in `WWW-Authenticate`, get a new token and send the request again, once.

This is what an expired token gets:

{{example:expired-token}}

## Token Errors

The token endpoint answers errors in the OAuth 2.0 form: an `error` code and an `error_description` for people.

| HTTP status | `error` | Cause | What to do |
|---|---|---|---|
| 401 | `invalid_client` | The client ID or secret is wrong or missing. | Check the credentials, and the values of `SANDBOX_CLIENT_ID` and `SANDBOX_CLIENT_SECRET` the sandbox started with. |
| 400 | `unsupported_grant_type` | `grant_type` isn't `client_credentials`. | Send `grant_type=client_credentials`. |
| 400 | `invalid_request` | `grant_type` is missing, the body isn't form-encoded, or the secret was sent two ways. | Send a form with `grant_type`, and authenticate one way. |

{{example:token-wrong-secret}}

{{example:token-wrong-grant}}

## Keep the Secret Safe

- **Keep the client secret on your server.** A browser or a mobile app can't keep a secret: anyone can read it there.
- **Keep it out of source control.** Read it from the environment or a secrets manager, as the sandbox reads `SANDBOX_CLIENT_SECRET`.
- **Keep tokens out of logs.** A token in a log works for anyone who reads the log until it expires.
