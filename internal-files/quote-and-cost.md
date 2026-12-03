# Cost — ListingCheck

Provisional budget for build. No quote has been issued to a client, and no payment has been recorded.

- Pilot label: bounded pilot MVP
- Total: ₹30,000
- Total in paise for payment APIs: 3000000
- Tax: unconfirmed. Treat the figure as the development amount only.
- Client pays hosting, domains, AI usage, storage, SMS/WhatsApp, telephony, API subscriptions and payment transaction fees directly.

## Line items
Quote line items on the studio API use rupees.

| Work package | Rupees | Paise |
|---|---:|---:|
| Brief, prototype and provider feasibility | ₹6,000 | 600000 |
| Implement the approved pilot workflow | ₹16,500 | 1650000 |
| Acceptance tests and defect corrections | ₹4,500 | 450000 |
| Deployment instructions and handover | ₹3,000 | 300000 |
| **Total** | **₹30,000** | **3000000** |

## Payment schedule
- Advance, on accepted quote: ₹15,000 (1500000 paise)
- Final, on the agreed review gate: ₹15,000 (1500000 paise)
- Payments are separate from the M1–M3 delivery gates.

## Left out of this price
Automatic SP-API publishing, ranking guarantee, keyword intelligence subscription, asset production. Also excluded: native mobile apps, enterprise multi-tenancy unless explicitly scoped, data migration, 24/7 support, custom hardware, penetration-test certification and full legal/tax compliance certification.

## Still open before a quote is sent

| Item | Owner | Status | Due gate / build impact |
|---|---|---|---|
| LC-01 authoritative limit source/counting/version/update owner | Client seller/agency + Studio lead | Open — blocker | M1; blocks limits/check |
| LC-02 keyword matching/locale/duplicates/present-missing semantics | Client seller/agency | Open — blocker | M1; blocks keyword check |
| LC-03 optional ASIN label format and label-only boundary | Client seller/agency | Open — blocker | M1; blocks intake |
| LC-04 export format/fields/disclaimer/retention | Client seller/agency | Open — blocker | M2; blocks export |
| LC-05 listing/keyword fixtures, acceptance signatory and limit-update process | Client owner | Open — blocker | M2/M3; blocks acceptance |
| LC-06 tax inclusive/exclusive, revisions, contract signature, quote validity, warranty, support, cancellation and IP | Studio lead + Client owner | Open — commercial gate | Blocks quote/contract |
