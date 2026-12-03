# Delivery — ListingCheck

Nothing has been built, deployed, paid or accepted. Update this file when the work actually finishes, then mirror it into the studio seed.

Current description: proposed ListingCheck pilot for Amazon Agency

## Delivery gates
| Gate | Evidence | Client approval | Status |
|---|---|---|---|
| M1 — scope feasibility | F1 inputs, sample data, access/permissions and provider sandbox success | Owner approves bounded scope and baseline fixtures | pending |
| M2 — reviewable pilot | Demonstrate F1–F4 and failure handling on staging | Owner reviews artifacts and requests in-scope corrections | pending |
| M3 — handover | Acceptance tests, repository/export, deployment instructions and restore evidence | Named signatory records final acceptance | pending |

## Go / no-go
- The app does not call Amazon and does not rewrite copy.
- Length limits are constants in the app and must be checked against Amazon's current help page before a client relies on them.
- A+ content and listing publish are out of this preview.

## Fill in after completion
- Repository URL:
- Deployment URL:
- Acceptance signatory:
- Acceptance date:
- Payments received (amount, date, reference):
- Final delivery file or link:

## Seed files to add when this job is real
- `requests/page-listingcheck-req.json` — create, attach the brief, submit
- `quotes/page-listingcheck-quote.json` — create and send the quote from the line items above
- `projects/page-listingcheck-project.json` — only after the client accepts; the project is created by the quote-accepted event
- Record each installment when money is actually received. Leave milestones pending until that gate is approved.
