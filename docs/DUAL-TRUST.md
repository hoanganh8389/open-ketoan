# Open-Kế Toán and Bizcity Dual Trust

**English** · [Tiếng Việt](DUAL-TRUST.vi.md) · [README (English)](../README.en.md)

<!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — Dual Trust page for open-ketoan: role, seven laws mapped to what exists here, hard gates, time metrics, how to verify. Canon: bizcity-platform LEAN-DUAL-TRUST-CANON (BIZCITY-CANON-LDT-001 1.0.0, proposed-for-repository-adoption). -->

> **Status, read first.** Dual Trust is Bizcity's internal standard, defined in the [Lean Dual Trust canon](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/canon/LEAN-DUAL-TRUST-CANON.md) (bizcity-platform). It is **not** a legal audit, a tax-authority approval or a third-party certification. open-ketoan's trust status in [`docs/geo.json`](geo.json) is **`unverified`**: the hard gates below are defined and partly implemented, but no evidence report generated from real runs has been published for a stated scope and version yet. Every target on this page is a target, not a measured result.

## 1. What Dual Trust means

Business software built with AI has to be trustworthy on two axes at once:

| Axis | Owner | What it guarantees |
| --- | --- | --- |
| **Technical Trust** | [OpenSilk](https://github.com/hoanganh8389/open-silk) | runtime, identity, permissions, contracts and schemas, migrations, observability, self-checks, compatibility |
| **Business & Accounting Trust** | **Open-Kế Toán (this repo)** | the Accounting Kernel, accounting invariants, conformance, approved posting policy, ledger, period close, evidence and traceability, Vietnamese financial rules within the supported scope |

Business apps (POS, CRM, inventory, HR…) sit on top as extensions. They send **financial intent** through a validated contract; only the Accounting Kernel writes the official ledger.

```text
Business document / event
  -> identity + document validation
  -> accounting_events (input, idempotent, versioned)
  -> conformance gate + approved posting policy
  -> Accounting Kernel + atomic ledger commit
  -> committed domain event / evidence (output)
```

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — viết lại câu phủ định để audit GEO (TRUST_CLAIM) không đọc nhầm thành lời khẳng định -->
Using OpenSilk and Open-Kế Toán does **not** make an app trustworthy on its own. Each app is checked per scope and per release, with evidence.

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — owner 2026-12-07: Dual Trust applies to any business software, not only ERP; applicability as in the open-silk README -->
**Not only ERP.** Dual Trust applies to any business software: accounting, sales, POS, inventory, purchasing, CRM, HR, services, pawn shops, fashion stores, internal tools. How much applies depends on the app:

| Kind of app | Technical Trust | Business & Accounting Trust |
| --- | --- | --- |
| Notebook, task manager, internal tool with no money or stock | required | usually not applicable |
| CRM, customer care | required | once it takes orders, payments or debt |
| Retail, POS, inventory, purchasing, pawn shop, fashion, manufacturing, paid services | required | required, within the app's business scope |

An app declares its applicability, loads only what it needs, and makes unverified or unavailable checks visible. It never keeps a competing ledger or bypasses Open-Kế Toán's accounting controls.

## 2. The four accounting invariants (non-negotiable)

1. **No valid document or event, no journal entry.** Every entry traces back to its source and version.
2. **The ledger is append-only.** Posted entries are never silently edited or deleted; mistakes are fixed by adjusting or reversing entries, keeping history.
3. **One door to the ledger.** UI, POS, WordPress, API, modules and AI all go through the Accounting Core and the Domain Contract.
4. **Accountants own the posting configuration.** Modules send `docType`, `reasonCode` and catalog codes; they never choose debit / credit accounts or write `ledger_*` tables directly.

Detail: [00-CANON](00-CANON.md) · [Domain Contract](contracts/BIZCITY-DOMAIN-v1.md) · [RULE-LEDGER](rules/RULE-LEDGER.md) · [Compliance Contract](contracts/BIZCITY-COMPLIANCE-v1.md).

## 3. The seven Lean Dual Trust laws, and what open-ketoan already has

From the canon §3 and its application map §16.1. "Missing" is honest: it is work, not a claim.

| Law | In open-ketoan today | Missing |
| --- | --- | --- |
| **LDT-01 Zero Core Duplication** | reuses the OpenSilk core (`@bizcity/platform`, `@bizcity/module-sdk` 0.7.8 in `apps/api`); module standard forbids patching Core | dependency audit on app repos |
| **LDT-02 Minimal Kernel** | kernel levels K0–K3 (R-KER-2), new capabilities only when ≥ 2 modules need them (R-KER-8); invariants may enter the kernel with an ADR answering the seven admission questions (canon §16.2, decided 2026-12-05) | the shared "core admission" ADR template |
| **LDT-03 Business as Extension** | `bizcity.module.json` + module standard; `modules/<key>/` (ADR-0024); posting packs per industry | `accounting_applicability` in the manifest |
| **LDT-04 API / MCP First** | `defineAction` exposes REST + MCP from one definition; MCP tools return a preview + `confirm_token`, drafts wait for an accountant | one headless test suite shared by both cores |
| **LDT-05 Pay for What You Use** | modular monolith; monitoring stack optional; module lifecycle via the OpenSilk runner | footprint measurement (LDT-K09) |
| **LDT-06 Stable Contracts** | versioned contracts, migrations never edited after running (SC-DATA-1), upgrade check `scripts/kiem-nang-cap.sh` | compatibility matrix shared with OpenSilk |
| **LDT-07 Trust Without Bloat** | the four invariants above, DB trigger for period close, `tests/conformance/selfcheck.mjs --strict`, reconciliation `scripts/doi-chieu-ke-toan.sql`, evidence contract `bizcity_evidence@1` | one evidence receipt per work item (canon §6.3) |

## 4. Financial Trust hard gates

Hard gates cannot be compensated by a good total score. A failed gate means "not verified" for that scope. Baseline for all of them: **not measured** until evidence exists (canon §8).

| ID | Gate | Target (canon) | open-ketoan today |
| --- | --- | --- | --- |
| LDT-K13 | critical financial invariants + golden tests pass / applicable | 100 % on the defined test set | invariant tests run on real PostgreSQL (Vitest); golden-case set per business area is in progress (PHASE-030) |
| LDT-K14 | official posting bypass / duplicate / unauthorized in test cases | 0 | single posting door + idempotency (`EVENT_POSTED_VERSION`, `LEDGER_REVERSED_ONCE` checks) |
| LDT-K15 | document-to-ledger traceability on material cases | 100 % | every entry carries its document and version; full origin-document work is PHASE-029 |
| LDT-K16 | upgrade continuity: unexplained differences or data loss in migration cases | 0 | `scripts/kiem-nang-cap.sh` checks migrations on an upgraded database |
| LDT-K20 | unsupported official financial claims by an agent in the test set | 0 | MCP write tools only draft; agents cannot approve, bypass period close or edit the ledger |
| LDT-K21 | trusted financial task rate | ≥ 95 % after baseline | not measured |

Period-close readiness is tracked as 23 checks PC-001…PC-023 (daily, weekly, period cadence; draft): [PHASE-032 · 60 Scoreboard kế toán](phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/60-SCOREBOARD-KE-TOAN.md).

## 5. Time metrics: how much faster to a working app

Two kinds of numbers, both **targets or estimates, not measured results**.

**Time to first working version** of the main workflow (real persistence, acceptance tests passing, not production-ready). Source: [OpenSilk positioning](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/POSITIONING.md).

| Software | From scratch (estimate) | OpenSilk, no skill (target) | OpenSilk + skill (target) |
| --- | --- | --- | --- |
| Business accounting | 4–8 weeks | 1–2 weeks | 1–3 days |
| Inventory management | 2–4 weeks | 3–5 days | 4–8 hours |
| Pawn shop | 3–5 weeks | about 1 week | 1–2 days |
| Fashion and clothing store | 3–6 weeks | about 1 week | 1–2 days |
| CRM and customer care | 2–4 weeks | 3–5 days | 4–8 hours |
| One Excel file into an app | 1–2 weeks | 1–2 days | 1–2 hours |
| One business document into a simple app | 1–2 weeks | about 1 day | 10 minutes |

<sub>Design targets and reference estimates, not measured results and not a guarantee. Real results depend on scope, the business document and the implementation. Excludes staff training, initial data entry, bank / tax / shipping integrations, accountant review, server deployment and safety controls required before real operations. Proof, when it exists: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).</sub>

**Efficiency KPIs of the canon** (targets for the measurement protocol, baseline not measured):

| ID | What is measured | Target |
| --- | --- | --- |
| LDT-K04 | cold start of a sample Accounting Kernel to ready + smoke pass (fixed environment and fixture) | p50 ≤ 60 s, report p95 |
| LDT-K05 | Time to First Dual Trust App: init command to a sample app passing smoke / trust checks | p50 ≤ 2 min, report p95 |
| LDT-K06 | Time to Trusted Setup: request to set up an accounting assistant on sample data to a result with evidence | p50 ≤ 10 min, report p95 |
| LDT-K08 | industry features completed without touching the kernel / all industry features completed | ≥ 95 % long term |

**Effort estimate for one mid-size business app** (an assumption model, no real project measured; run `node scripts/uoc-tinh-tiet-kiem.mjs --sensitivity` to change parameters or load real measurements):

| Work | Build yourself (hours) | On the Core (hours) | Freed (hours) |
| --- | ---: | ---: | ---: |
| Initial data standardization | 40 | 15 | 25 |
| Recording transactions and books | 120 | 15 | 105 |
| Posting rules | 75 | 30 | 45 |
| Error control and adjustment history | 80 | 20 | 60 |
| Connecting business software | 45 | 50 | −5 |
| Testing and reconciliation | 95 | 40 | 55 |
| **Total** | **455** | **170** | **285** |

Measurement rules (canon §8.1): record commit, versions, fixture, hardware, run id and count; same task, environment, model and budget for every arm; p50 / p95 with sample size; keep failures, timeouts and human interventions in the sample; golden financial data reviewed by a qualified person, never only by the agent that wrote the logic.

## 6. How to verify it yourself

```bash
bash scripts/cai-nhanh.sh                                  # run open-ketoan (Docker)
node tests/conformance/selfcheck.mjs --strict              # conformance checks (compare with origin/main)
curl -s http://localhost:8088/api/v1/system/diagnostics    # ledger integrity self-diagnosis
psql "$DATABASE_URL" -f scripts/doi-chieu-ke-toan.sql      # accounting reconciliation queries
```

A module or app claims nothing until its own checks pass: `node tests/conformance/selfcheck.mjs --module <module dir>` ([CONFORMANCE](standard/CONFORMANCE.md)).

## 7. Moving from `unverified` to `partial` or `verified`

1. Pick an exact scope (for example "sales and purchase posting, TT99 retail preset, release x.y.z").
2. Generate an evidence report from real runs in CI: claim id, scope, dependency versions, command, expected vs actual, denominator, commit, date, reviewer, limitations. Synthetic or anonymized data only.
3. Every applicable hard gate passes on that exact release. One failed mandatory control = not verified.
4. Set `trust.status`, `evidence_ref`, `scope` and `version` in [`docs/geo.json`](geo.json). The OpenSilk GEO audit refuses a status without proof, and refuses "Dual Trust verified" wording in README / AGENTS / skills while the status is not `verified`.

## Related

[Bizcity Dual Trust canon](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/canon/LEAN-DUAL-TRUST-CANON.md) · [Dual Trust UI standard](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/canon/DUAL-TRUST-UI-STANDARD.md) · [Lean Dual Trust scoreboard map](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/metrics/LEAN-DUAL-TRUST-SCOREBOARD-MAP.md) · [OpenSilk GEO standard](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/GEO.md) · [Architecture statement](CONG-BO-KIEN-TRUC.md)
