# Handover — ListingCheck

**Handover checklist. No delivery, payment, source transfer or client acceptance has occurred.** Budget: ₹30,000 provisional, not proof of paid work.

## Deliverable register

| Item | Current status | Evidence required |
|---|---|---|
| Approved request/quote/agreement | Not supplied | Signed scope, price/tax, revisions, support and schedule |
| Source repository and license/IP terms | Not built / not agreed | Real repository/archive, version/commit, dependency notices |
| F1–F4 workflow | Not implemented | Sanitized demonstration and pass/fail evidence for listing intake, stored limits, keyword check and checklist export |
| Live/staging application | Not deployed | HTTPS URL, operator access owner and smoke result |
| Database/schema and migrations | Proposed only | Migration files, export and tested isolated restore |
| Private checklist export | Not configured | Export sample, access policy and retention |
| Providers and credentials | Not configured | Client-owned hosting/storage billing and rotated secrets; no Amazon API/scraper |
| Operational transfer | Not performed | Commands, backup owner, monitoring and incident runbook |
| Final client acceptance | Not recorded | Named seller/agency signatory and approval date |

## Product-specific artifacts to verify

- Pasted title/five bullets/keywords with approved character/byte/locale counting and stored limit version/source/update owner.
- Literal keyword matching with locale/duplicate handling and present/missing semantics.
- Optional ASIN label validation that is explicitly label-only, with no lookup/ranking/upload.
- Checklist export with approved format/fields/disclaimer and retention.
- Permission evidence: anonymous/cross-operator access is denied and no Amazon call is made.

## Open integration/compliance gates

- LC-01: authoritative Amazon limit source, counting, limit version and update owner — Client seller/agency + Studio lead — **Open — blocker**.
- LC-02: keyword matching/locale, duplicate handling and present/missing semantics — Client seller/agency — **Open — blocker**.
- LC-03: optional ASIN label format and label-only boundary — Client seller/agency — **Open — blocker**.
- LC-04: export format, fields, disclaimer and retention — Client seller/agency — **Open — blocker**.
- LC-05: representative listings/keywords, acceptance signatory and limit-update process — Client owner — **Open — blocker**.
- LC-06: tax, revisions, warranty/support/cancellation and IP terms — Studio lead + Client owner — **Open — commercial gate**.

## Source and access transfer procedure

Transfer the actual source, lockfile, proposed commands, redacted `.env.example`, migrations, limit/keyword/export versions, synthetic fixtures, checklist samples and known limitations. Invite the client to its own hosting/storage rather than emailing passwords. Rotate temporary secrets and remove developer access only after the client verifies limits, matching, export and restore. Confirm listing/keyword/limit/export retention and deletion obligations.

## Acceptance evidence and publication

Retain sanitized F1–F4 pass/fail records, fixture IDs, limit/keyword/export versions, hand-check results, environment and reviewer/timestamp in `../engineering/TESTING_STRATEGY.md`. Current truthful description: **proposed ListingCheck stored-limit checklist pilot for one seller/agency operator**. Do not call it built, Amazon-connected or delivered until real evidence and client acceptance exist. A public case study needs explicit consent, scrubbed listing data, licensed assets and real links; publish a curated draft, not this private handover bundle.

## Required decisions before contract

Name the acceptance owner; confirm limit source/counting/version, keyword/ASIN/export rules, retention, supported environment, exclusions and tax; agree warranty/support/revision count, final IP/license terms and payment release criteria. Document unresolved limitations before acceptance instead of treating unchecked tasks as delivered.
