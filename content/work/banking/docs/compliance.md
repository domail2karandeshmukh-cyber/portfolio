This page is for the people who write embedded-banking documentation, not for lawyers. For each EU rule that shapes the pages of an API like this one, it says what the official text says, links that text, and says what the rule changes on the page. I checked each fact against the linked source on 30 November 2026, and left out what I couldn't confirm. In a live product, wording that touches a rule comes from the compliance team.

## At a Glance

| Rule | Since or from | What it changes in the documentation |
|---|---|---|
| Customer due diligence, the EU's anti-money-laundering rulebook | Regulation (EU) 2024/1624 applies from 10 July 2027 ([Article 90](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1624)) | The verification statuses, and what a user can do in each |
| Strong customer authentication, under PSD2 | Directive (EU) 2015/2366 ([EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366)) | Who approves an action, and what the approval shows |
| Instant credit transfers and Verification of Payee | Regulation (EU) 2024/886, in force since 8 April 2024 ([EUR-Lex](https://eur-lex.europa.eu/eli/reg/2024/886/oj/eng)) | The 10-second promise, the price, the limits, and the name-check results |
| Digital operational resilience, DORA | Regulation (EU) 2022/2554, applied since 17 January 2025 ([EUR-Lex summary](https://eur-lex.europa.eu/EN/legal-content/summary/digital-operational-resilience-for-the-financial-sector.html)) | Runbooks, incident procedures and the ICT risk documentation |
| Data protection, the GDPR | Regulation (EU) 2016/679, applied since 25 May 2018 ([EUR-Lex summary](https://eur-lex.europa.eu/EN/legal-content/summary/general-data-protection-regulation-gdpr.html)) | Invented data in every example and screenshot |

## KYC, KYB and Anti-Money Laundering

Product teams say KYC, know your customer, and for a company KYB, know your business. The EU's anti-money-laundering regulation calls these checks customer due diligence. Among the measures it lists, an obliged entity identifies the customer and verifies the customer's identity, identifies the beneficial owners and understands the customer's ownership and control structure, and assesses the purpose and intended nature of the business relationship ([Regulation (EU) 2024/1624, Article 20(1)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1624)).

The regulation applies from 10 July 2027, and from 10 July 2029 for two categories of obliged entities ([Article 90](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1624)).

The EU's Anti-Money Laundering Authority, AMLA, has had a legal existence since 26 June 2024, and its seat is in Frankfurt am Main. Its timeline puts the start of its direct supervision of selected financial-sector entities that operate across borders during 2028 ([AMLA, mission and goals](https://www.amla.europa.eu/about-amla_en)).

What it changes on the page:

- **Name each status, and what it allows.** In this sandbox an account holder that is `PENDING` can't open an account, and one that is `VERIFIED` can. The [Quickstart](/work/banking-api/quickstart#step-3-try-to-open-an-account-too-early) shows the refusal before the success, so a developer sees both.
- **Say what the user can do next, not how the checks work.** The details of a check help the people it is meant to stop. Publish what the compliance team approves, and no more.
- **Keep one term.** These pages say *verification*, and give *KYB* once, where the term first appears.

## Strong Customer Authentication (PSD2)

Strong customer authentication is authentication based on two or more elements categorised as knowledge (something only the user knows), possession (something only the user possesses) and inherence (something the user is), that are independent, in that the breach of one doesn't compromise the reliability of the others ([Directive (EU) 2015/2366, Article 4(30)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366)).

A payment service provider applies it where the payer accesses its payment account online, initiates an electronic payment transaction, or carries out any action through a remote channel which may imply a risk of payment fraud or other abuses ([Article 97(1)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366)). For electronic remote payment transactions, it includes elements which dynamically link the transaction to a specific amount and a specific payee ([Article 97(2)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366)).

PSD2 still applies; PSD3 and the PSR are in the legislative process ([European Parliament, procedure 2023/0209(COD)](https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2023%2F0209%28COD%29); [procedure 2023/0210(COD)](https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2023%2F0210%28COD%29)).

What it changes on the page:

- **Say who acts.** A client credentials token acts for the platform alone, as in this sandbox. When a user initiates an electronic payment, the user's strong customer authentication comes in. A guide to that flow says when the user is asked to approve, and what happens if they don't.
- **Show the amount and the payee at the moment of approval.** The approval is linked to that amount and that payee, so the interface text, and the guides that describe it, name both.

## Instant Payments Regulation (EU) 2024/886 and Verification of Payee

The Instant Payments Regulation amends the SEPA Regulation, (EU) No 260/2012. The article numbers below are those of the SEPA Regulation as amended ([Regulation (EU) 2024/886](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).

**Instant credit transfers.**

- A payment service provider that offers its users credit transfers offers all of them instant credit transfers too ([Article 5a](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- The payee's payment service provider makes the amount available on the payee's account within 10 seconds of the time the payer's provider receives the order ([Article 5a(4)(c)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)). If the payer's provider has no confirmation within those 10 seconds, it tells the payer, free of charge, whether the amount was made available ([Article 5a(4)(e)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- Charges for sending and receiving instant credit transfers may not be higher than charges for other credit transfers of the same type ([Article 5b(1)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- In the euro area, payment service providers had to receive instant credit transfers by 9 January 2025 and send them by 9 October 2025; payment institutions and electronic money institutions there have until 9 April 2027 ([Article 5a(8)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- Payment service providers that offer instant credit transfers verify whether any of their users are subject to targeted financial restrictive measures, at least once every calendar day ([Article 5d(1)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- The SCT Inst scheme sets no maximum amount, and each payment service provider may set its own limits ([European Payments Council](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer)).

**Verification of Payee.**

- The payer's payment service provider offers a service that verifies the payee the payer intends to send a credit transfer to. It runs immediately after the payer gives the payee's details, and before the payer can authorise the transfer ([Article 5c(1)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- When the payer has typed the payee's IBAN and name, the payee's provider checks whether they match. If they almost match, the payer is shown the name that goes with the IBAN. If they don't match, the payer is told so, and told that authorising the transfer might send the money to an account the intended payee doesn't hold ([Article 5c(1)(a)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- The payer sees one of four results: match, close match, no match, or other ([European Central Bank](https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.ca.html)).
- In the euro area, payment service providers had to offer it by 9 October 2025 ([Article 5c(9)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886)).
- The European Payments Council's Verification of Payee scheme helps providers meet the requirement; its first version covers verifications for SEPA Credit Transfers and SEPA Instant Credit Transfers ([EPC, Verification of Payee scheme](https://www.europeanpaymentscouncil.eu/node/27221)).

What it changes on the page:

- **Write "within 10 seconds", not "instantly".** The regulation gives a number, and a reader can hold you to it.
- **Name the results as the product shows them.** Use the same four words in the interface, the help center and the API reference, and say what the payer can do after each.
- **Write the no-match warning for the payer.** It has to tell them the money may go to an account the payee doesn't hold, in words they understand before they authorise.
- **Call a limit by its owner.** The scheme sets none, so a maximum a user meets is the provider's or the platform's. The [Payments](/work/banking-api/payments#choose-a-scheme-sct-or-sct-inst) page does this.
- **Document the answer that comes late.** An instant transfer with no confirmation in 10 seconds still ends with the payer being told the outcome. Say where and how.

## DORA

The Digital Operational Resilience Act, Regulation (EU) 2022/2554, lays down uniform rules on the security of the network and information systems of financial entities, and has applied since 17 January 2025 ([EUR-Lex summary](https://eur-lex.europa.eu/EN/legal-content/summary/digital-operational-resilience-for-the-financial-sector.html)). According to the summary:

- Entities other than microenterprises have a sound, comprehensive and well-documented ICT risk management framework.
- They report major ICT-related incidents to their designated competent authority.
- They manage third-party risk as an integral component of their overall ICT risk.

What it changes on the page:

- **"Well-documented" is in the text.** The runbooks, the incident procedures and the records behind the framework are documentation, and they are read under pressure. Write them as any procedure: one action per step, an owner and a date of review.
- **Say who owns an incident procedure, and how to reach them.** A major incident has to reach the competent authority through people who know the procedure exists.

## GDPR

The General Data Protection Regulation, Regulation (EU) 2016/679, has applied since 25 May 2018. It guarantees that data protection safeguards are built into products and services from the earliest stage of development: data protection by design and by default. Companies and organisations notify the relevant data protection supervisory authority of a personal data breach, and in serious cases the people affected too ([EUR-Lex summary](https://eur-lex.europa.eu/EN/legal-content/summary/general-data-protection-regulation-gdpr.html)).

What it changes on the page:

- **Invent the data in every example.** These pages use invented companies, a sandbox ID scheme and IBANs that start with `ZZ`. A real name or IBAN on a public page can't be taken back.
- **Cover real details in screenshots of real systems**, with solid boxes, as the site's [screenshot standard](/standards/screenshots) says.
- **Send less.** This sandbox's webhook payloads hold IDs and statuses, not names or IBANs: data that isn't sent can't leak from a log. Say so in the reference, so a platform knows what it receives.

## Sources

Each source was opened on 30 November 2026.

| Source | What it confirmed |
|---|---|
| [Regulation (EU) 2024/1624, on EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1624) | Customer due diligence measures (Article 20(1)); application dates (Article 90) |
| [AMLA, mission and goals](https://www.amla.europa.eu/about-amla_en) | AMLA's legal existence, seat and supervision timeline |
| [Directive (EU) 2015/2366, on EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366) | Strong customer authentication (Articles 4(30) and 97); credit transfer execution time (Article 83(1)) |
| [European Parliament, Legislative Observatory, 2023/0209(COD)](https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2023%2F0209%28COD%29) and [2023/0210(COD)](https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2023%2F0210%28COD%29) | PSD3 and the PSR are not yet adopted |
| [Regulation (EU) 2024/886, on EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R0886), and its [record](https://eur-lex.europa.eu/eli/reg/2024/886/oj/eng) | Articles 5a to 5d of the SEPA Regulation as amended; entry into force |
| [European Payments Council, SEPA Instant Credit Transfer](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer) | No scheme-level maximum amount; availability |
| [European Payments Council, Verification of Payee scheme](https://www.europeanpaymentscouncil.eu/node/27221) | The scheme's purpose and the transfers it covers |
| [European Central Bank, Instant Payments Regulation](https://www.ecb.europa.eu/paym/retail/instant_payments/html/instant_payments_regulation.ca.html) | The four Verification of Payee results; the euro-area dates |
| [EUR-Lex summary of DORA](https://eur-lex.europa.eu/EN/legal-content/summary/digital-operational-resilience-for-the-financial-sector.html) | Scope, the documented framework, incident reporting, third-party risk, application date |
| [EUR-Lex summary of the GDPR](https://eur-lex.europa.eu/EN/legal-content/summary/general-data-protection-regulation-gdpr.html) | Data protection by design and by default, breach notification, application date |
