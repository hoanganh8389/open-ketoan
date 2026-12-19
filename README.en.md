# Open-Kế Toán (open-ketoan)

[Tiếng Việt](README.md) · **English**

<!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — English edition of the README for international developers and AI engines; README.md (Vietnamese) stays the primary document. -->

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — owner 2026-12-07: learn Dual Trust from open-silk; open-ketoan is stated as a Dual Trust framework (business + technical) for business software, not limited to ERP. The two-axis table quotes opensilk-growth brand/messaging.json › dualTrust.en; positioning per opensilk-growth docs/POSITIONING.md -->
<!-- [2026-12-07 11:41 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — owner 2026-12-07: opening rewritten as plain prose, less technical -->
**A Dual Trust framework for business software, not only ERP.**

With AI, building a sales, inventory or customer-care app is now fast. The hard part is keeping the money, stock and debts in it correct. open-ketoan takes care of that part: you build accounting software with AI, or any business app, and write only what is specific to your business; the books are already there and checked against accounting rules.

<!-- [2026-12-07 11:59 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — aside next to the goal sentence removed; the "target" label sits once in "Time to a working app" -->
We want you to start with 90% done.

Open-Kế Toán is the accounting part of [OpenSilk](https://github.com/hoanganh8389/open-silk). OpenSilk handles the technical side: sign-in, permissions, safe data, upgrades. Open-Kế Toán handles the business side: documents, books, stock, cost of goods, debts, period close and the basis for tax reports under Vietnamese accounting rules. Whether you write the code yourself or let AI write it, the business figures are still recorded by accounting rules.

<!-- [2026-12-10 12:45 AM Johnny Chu - Chu Hoàng Anh] RETAIL-KEYWORDS — opensilk-growth registry/keywords.json: retail clusters for this repo (owner retail leadership positioning 2026-12-09) -->
**For retail chains:** open-ketoan is the ledger end of **order-to-ledger**. It is built for **retail accounting automation**: sales, returns, stock moves and payments from POS, marketplaces and other apps post to one set of correct books. It is **open source retail accounting** you host and own, made in Vietnam; the ecosystem aims for 100,000 orders per day, a target that is not measured yet.

> **Architecture direction:** a stable Accounting Core, open modules, clear contracts, data controlled by the user.

## Need a business specification? Paste the link
<!-- [2026-12-14 08:00 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — a business person gives the link and one sentence, the AI returns a PDF -->

No code needed. Open ChatGPT or Claude, copy the two lines below and change the second one to what you want: <!-- [2026-12-15 12:40 AM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — the repo link is enough: guide folder and routing table -->

> https://github.com/hoanganh8389/open-ketoan
>
> Research this repo and write a business specification for prepaid expenses. I want to see every lease contract with the expense expected this period. Show the flow and mockups, and mark in red what has to be added.

You get one PDF: what already exists, what is missing, the flow, mockups with the additions marked in red, rules, worked numbers, journal entries, acceptance tests and the decisions to make. Hand it to a developer, or to an AI agent with the repo open, and say *"Implement this."*

Samples (Vietnamese): [fixed selling price from cost and markup](docs/dac-ta-nghiep-vu/gia-ban-co-dinh/gia-ban-co-dinh.pdf) · [prepaid rent by contract](docs/dac-ta-nghiep-vu/chi-phi-cho-phan-bo-hop-dong-thue/chi-phi-cho-phan-bo-hop-dong-thue.pdf). **AI assistants** read this first: [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](https://github.com/hoanganh8389/open-ketoan/tree/main/AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU), then take the [20-section template](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md). Sources: [Silk index](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json) · [business documents](docs/nghiep-vu) · [screen guides](docs/huong-dan) · [requests](docs/nghiem-thu).

<!-- opensilk:campaign:start -->
<p align="center"><a href="https://github.com/hoanganh8389/awesome-kill-saas"><img src="https://raw.githubusercontent.com/hoanganh8389/opensilk-growth/main/brand/kill-saas-now.svg" alt="KILL SAAS NOW. 10 minutes. 90% done. If you want." width="720"></a></p>

**KILL SAAS NOW. 10 minutes. 90% done. If you want.**

**Kill one SaaS. Own your business.**

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [OpenSilk](https://github.com/hoanganh8389/open-silk).

**This repo: Kill Accounting SaaS. Own Your Numbers.**

<sub>Kill means ending a subscription by choice, after you migrate, back up and accept the result. Keep your SaaS if it is the right choice.</sub>
<!-- opensilk:campaign:end -->

<!-- opensilk:value:start -->
> **AI has intelligence. Silks give it experience.**
>
> **Agent Less. Build More.** Why pay AI to solve the same problem twice?
>
> - **Less Rebuilding:** reuse the OpenSilk foundation.
> - **Less Rewriting:** reuse capabilities from Open Library.
> - **Less Rediscovery:** reuse business knowledge through Silk Threads.
>
> **This repo — Less Rediscovery:** accounting, inventory and costing rules as Silk Threads, with a working ledger.
>
> [Try AgentLess Skill](https://github.com/hoanganh8389/agentless-skill#quick-start) · [OpenSilk](https://github.com/hoanganh8389/open-silk) · [Open Library](https://bizcity.vn/open-library/) · [See the benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/BENCHMARKS.md)
>
> **OpenSilk — The open-source Neuralese framework for accumulating real-world business expertise for AI-built, accounting-connected software.** Open Neuralese, our open semantic standard for helping AI agents find and reuse business knowledge and capabilities, is a draft today. Correct books. Your own data.
<!-- opensilk:value:end -->

## Dual Trust — the biggest difference

AI can build a sales app very fast. But an app that runs is not necessarily correct about stock, debt, cost of goods and profit.

| Technical Trust · OpenSilk Core | Business Trust · Business Specs + Open-Kế Toán |
| --- | --- |
| Security | Business standards |
| Data integrity | Correct stock figures |
| Permissions | Correct revenue and expenses |
| Transaction safety | Document traceability |
| Upgradability | Ledger reconciliation |
| System recovery | Accounting controls |
| SelfCheck & SelfFix | Basis for tax reports |

<!-- [2026-12-08 12:25 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — bỏ ghi chú nội bộ khỏi README (chủ 2026-12-08) -->
<sub>Every check runs in the open: see each one on the [Trust Scoreboard](https://github.com/hoanganh8389/open-silk/blob/main/docs/trust/TRUST-SCOREBOARD.md).</sub>

**Running is not the same as being correct. A technically correct app is not necessarily a business-correct app.** open-ketoan puts both axes under one foundation for business apps: the technical axis comes from the OpenSilk core (`@bizcity/platform`, `@bizcity/module-sdk`), the business and accounting axis is owned here.

| | OpenSilk Core | open-ketoan (this repo) | Your app |
| --- | --- | --- | --- |
| **Owns** | runtime, identity, permissions, contracts and schemas, migrations, observability, self-checks, upgrades | the Accounting Kernel, the four accounting invariants, approved posting policy, ledger, period close, evidence and traceability, Vietnamese financial rules within the supported scope | workflows, UI, industry data and rules |
| **What you get** | no need to build sign-in, permissions or upgrades yourself | no need to write the accounting books yourself | focus only on your own business logic |

**Not every app needs accounting.** A notebook or task manager may need only Technical Trust. Retail, inventory, manufacturing, paid services or pawn shops need the accounting controls relevant to their scope. Declare applicability and load only what is needed.

Hard gates (financial invariants, no posting around the door, document → ledger traceability, upgrades without data loss) and how each one is checked: [docs/DUAL-TRUST.md](docs/DUAL-TRUST.md).

## Time to a working app
<!-- [2026-12-08 12:05 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — xếp lại mục theo thứ tự tám mục: số liệu → chạy thử → trụ cột → skill → repo, phần kỹ thuật sau -->

- **Time to first working version** (targets):

| Software | From scratch (estimate) | OpenSilk, no skill (target) | OpenSilk + skill (target) |
| --- | --- | --- | --- |
| Business accounting | 4–8 weeks | 1–2 weeks | 1–3 days |
| Inventory management | 2–4 weeks | 3–5 days | 4–8 hours |
| Pawn shop | 3–5 weeks | about 1 week | 1–2 days |
| Fashion and clothing store | 3–6 weeks | about 1 week | 1–2 days |
| CRM and customer care | 2–4 weeks | 3–5 days | 4–8 hours |
| One Excel file into an app | 1–2 weeks | 1–2 days | 1–2 hours |
| One business document into a simple app | 1–2 weeks | about 1 day | 10 minutes |

<sub>Targets for the first working version of the main workflow. Exclusions and the canon's efficiency KPIs (LDT-K04…K08): [docs/DUAL-TRUST.md §5](docs/DUAL-TRUST.md#5-time-metrics-how-much-faster-to-a-working-app). Method and runs: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).</sub>

## Quick start (3 steps, Docker only)

```bash
git clone https://github.com/hoanganh8389/open-ketoan.git && cd open-ketoan
bash scripts/cai-nhanh.sh                  # app only; add --giam-sat for Prometheus + Grafana + Loki
# open http://localhost:8088 — demo unit, admin@ketoan.local / Admin@123 (change the password at once)
```

Load an industry preset with fictional sample data (Node ≥ 22.12):

```bash
BIZCITY_PASSWORD='Admin@123' node scripts/cai-preset.mjs thuong-mai-ban-le \
  --api http://localhost:8088 --tenant demo --email admin@ketoan.local
```

| Address | What |
| --- | --- |
| `http://localhost:8088/api/docs` | OpenAPI docs generated from Zod |
| `/api/v1/system/health` · `/health/ready` | liveness · readiness (migrations, ledger protection triggers, writable DB) |
| `/api/v1/system/diagnostics` | ledger integrity self-diagnosis |
| `POST /mcp` | MCP tools for AI assistants |

Server deployment: [docs/trien-khai.md](docs/trien-khai.md) · [ops/DEPLOY.md](docs/ops/DEPLOY.md).

## Pillars already in place
<!-- [2026-12-07 11:59 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — section 5: pillars already in place, status taken from the roadmap table in README.md (30/10 and 20/11/2026); planned is never shown as shipped -->

You do not have to rewrite these. Status: ✅ shipped · 🟡 partial · ⬜ planned. Phase detail (Vietnamese): [roadmap and status](README.md#lộ-trình-và-trạng-thái-dự-án).

| Pillar | Status | See |
| --- | --- | --- |
| Ledger kernel: append-only ledger, balanced debit / credit, invariants tested on a real PostgreSQL | ✅ shipped | [RULE-LEDGER](docs/rules/RULE-LEDGER.md) · [RULE-KERNEL](docs/rules/RULE-KERNEL.md) |
| Documents and one intake door (POS, apps and API send events, the Kernel posts) | ✅ shipped | [bizcity_ledger_intake@1](docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md) · [intake API](docs/api/README.md) |
| Posting owned by accountants, versioned policies | ✅ posting · 🟡 Policy Registry ~85% (purchase Rule Contract missing) | [RULE-POSTING](docs/rules/RULE-POSTING.md) · [posting packs](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md) |
| Period lock and close | 🟡 period lock in the database, close checklist; FIFO / specific-identification costing core planned | [accounting periods](docs/huong-dan/ky-ke-toan.md) · [PHASE-032](docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/README.md) |
| Document → ledger traceability, document history | 🟡 ~40% | [PHASE-029](docs/phases/PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/README.md) |
| Permissions, Role Editor, branch scope | 🟡 ~85% | [PHASE-028](docs/phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/README.md) |
| Conformance `selfcheck` (scoreboard, compliance matrix) | ✅ runs · on `main` (6946286b) 2026-12-08: 71 pass, 0 fail, 24 known legacy items still tracked | [CONFORMANCE](docs/standard/CONFORMANCE.md) · [tests/conformance](tests/conformance/README.md) |
| `bizcity` CLI (check a document, check a flow, explain an error code) and agent skills | ✅ shipped | [CLI](docs/ops/CLI.md) · [skills/](skills/README.md) |
| MCP tools for AI assistants | 🟡 read tools shipped · some write / propose tools planned | [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md) |
| Prometheus / Grafana / Loki monitoring (9 dashboards, 14 alerts) | ✅ shipped · SLOs planned | [monitoring](infrastructure/monitoring/README.md) |
| 3-step quick install, industry sample data | ✅ quick install · 🟡 quick setup ~80% | [scripts/cai-nhanh.sh](scripts/cai-nhanh.sh) · [PHASE-036](docs/phases/PHASE-036-THIET-LAP-NHANH-DU-LIEU-MAU/README.md) |
| Transactional outbox, domain event runtime | ⬜ planned | [Event Contract](docs/contracts/BIZCITY-EVENT-v1.md) |

## Skills and how to use them
<!-- [2026-12-07 11:59 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — section 6: this repo's skills plus ecosystem skills, each with "use it when…" and one sample prompt or command -->

Skills make your coding agent (Claude Code, Codex, Cursor, Copilot…) get it right the first time, so you spend fewer tokens on rework. Install this repo's accounting skills into your project:

```bash
npx bizcity skills install --to ../my-app     # before npm install: node packages/cli/bin/bizcity.mjs skills install --to ../my-app
```

| Skill | Use it when… | Sample prompt / command |
| --- | --- | --- |
| [open-ketoan-standard](skills/open-ketoan-standard/SKILL.md) | always, before connecting any app to the ledger | *"Does my inventory app meet the six accounting standards?"* |
| [build-business-app-with-open-ketoan](skills/build-business-app-with-open-ketoan/SKILL.md) | you build a CRM, MRP, materials stock, asset, online sales or ERP app that posts through open-ketoan | *"Connect my CRM to open-ketoan so customer debts are recorded."* |
| [build-pos-with-open-ketoan](skills/build-pos-with-open-ketoan/SKILL.md) | your point-of-sale app should send sales to accounting | *"Connect my POS to open-ketoan until I see the journal entry."* |
| [validate-accounting-event](skills/validate-accounting-event/SKILL.md) | you check a document before posting, or it was rejected | `npx bizcity event check build/don-1.json` |
| [check-accounting-flow](skills/check-accounting-flow/SKILL.md) | you check one item end to end: purchase → stock → sale → cost of goods → profit | *"Check the flow of item SP001 for November up to gross profit."* |
| [explain-accounting-error](skills/explain-accounting-error/SKILL.md) | the API returns an error code and you do not know the fix | `npx bizcity explain PERIOD_LOCKED` |
| [business-specification](skills/business-specification/SKILL.md) | you need a business specification: current state, flow, mockups, requirements, acceptance, as a PDF | *"Write the specification for prepaid expenses, mark what to add in red."* |
| [tu-duy-nguoc](skills/tu-duy-nguoc/SKILL.md) | you build or fix a screen with Add, Edit, Delete, Save, Post or Approve | *"Does this goods receipt screen cover every failure case?"* |

All ten skills and the six-standard table: [skills/README.md](skills/README.md) (Vietnamese).

OpenSilk ecosystem skills, to use with open-ketoan when you start a new app:

| Skill | Use it when… | Install and sample prompt |
| --- | --- | --- |
| [Clone Everything](https://github.com/hoanganh8389/clone-everything) | you have a business document and want a working app | `npx skills add hoanganh8389/clone-everything`, then *"Build the app from this business document."* |
| [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) | you run the business on one Excel file and want an app | `npx skills add hoanganh8389/excel-to-anything`, then *"Turn sales.xlsx into a sales app."* |
| [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) | you rent software and want your own version, rebuilt from screenshots | `npx skills add hoanganh8389/screenshot-to-anything`, then *"Rebuild this software from the screenshots in shots/."* |
| [OpenSilk Skills](https://github.com/hoanganh8389/opensilk-skills) | you start a new business app on OpenSilk and do not know which skill to pick | `npx skills add hoanganh8389/opensilk-skills --skill opensilk-start` |

## Related repositories
<!-- [2026-12-07 11:59 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — section 7: hand-written table (the open-ketoan profile has no generated ecosystem block), public repositories only -->

| Repository | Role |
| --- | --- |
| [open-silk](https://github.com/hoanganh8389/open-silk) | Technical core `@bizcity/*`: runtime, permissions, master data, documents, sync (the Technical Trust axis) |
| [open-cake](https://github.com/hoanganh8389/open-cake) | Customer framework (web CRM) |
| [open-kiot](https://github.com/hoanganh8389/open-kiot) | Retail POS for store chains |
| [clone-everything](https://github.com/hoanganh8389/clone-everything) · [excel-to-anything](https://github.com/hoanganh8389/excel-to-anything) · [screenshot-to-anything](https://github.com/hoanganh8389/screenshot-to-anything) | A business document, an Excel file, screenshots → an app |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | Agent Skills catalog and Claude Code plugin marketplace |
| [vibe-to-production](https://github.com/hoanganh8389/vibe-to-production) | The app you built with AI → evidence it is ready for production |
| [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | Proof: reproducible token and cost benchmarks |
| [opensilk-growth](https://github.com/hoanganh8389/opensilk-growth) | Value statement, keywords, README standard |

## Why open-ketoan

Developers who build business software (an internal ERP, POS, sales app, CRM, purchasing, asset, HR or service system) usually lack deep accounting knowledge: posting rules, VAT, cost of goods, period close. Businesses on closed or SaaS accounting software lose control when they need their own workflow or a connection to their own systems. open-ketoan gives both sides an accounting core they can own, self-host and extend, instead of rebuilding bookkeeping in every project. It does not try to replace established accounting products; it gives owners, IT and developers control of their data and their software.

## Four rules for developers

1. **No valid document or event, no journal entry.** Every entry traces back to its source and version.
2. **The ledger is append-only.** Mistakes are fixed by adjusting or reversing entries, never by silent edits.
3. **One door to the ledger.** UI, POS, WordPress, API, modules and AI all go through the Accounting Core and the [Domain Contract](docs/contracts/BIZCITY-DOMAIN-v1.md).
4. **Accountants own the posting configuration.** Modules send `docType`, `reasonCode` and catalog codes, never debit / credit accounts.

Full rules: [00-CANON](docs/00-CANON.md) · [RULE-LEDGER](docs/rules/RULE-LEDGER.md) · [architecture statement](docs/CONG-BO-KIEN-TRUC.md) (Vietnamese).

## Architecture

```mermaid
flowchart TB
  U["Users · POS · WordPress · API · AI agent"]
  A["HTTP API / MCP / Action runtime"]
  C["Contracts: Domain · Action · Document · Event · Extension"]
  M["Community modules: sales · inventory · CRM · HRM · projects"]
  K["Accounting Kernel: event → posting → ledger"]
  P[("PostgreSQL · Kysely · SQL migrations")]
  E["Transactional outbox → subscribers / adapters"]
  U --> A --> C
  M --> C
  C --> K --> P
  K --> E
  E -.-> M
```

The **Accounting Kernel** holds the invariants: documents, versions, postings, period close, append-only ledger, balanced debit / credit, sub-ledgers and receipts. **Modules** own their data and workflows and reach the ledger only through contracts (`ctx.ledger.submit` or a public action). The runtime reuses the OpenSilk core (`@bizcity/platform`, `@bizcity/module-sdk`).

Stack: TypeScript, Node.js 22, Fastify 5, Zod, React + Vite, PostgreSQL 16 with Kysely and SQL migrations (no Prisma), Vitest on a real PostgreSQL, Docker Compose. Prometheus / Grafana / Loki / Tempo monitoring is optional and only observes; it never changes the books.

## Connect your app or an AI assistant

| Way | Use when | Call |
| --- | --- | --- |
| **REST API** | a POS, WooCommerce / WordPress, ERP or your own app sends sales, purchase, receipt, payment or transfer documents | `POST /api/v1/documents` with `X-Api-Key` ([API](docs/api/README.md)) |
| **MCP** | Claude, ChatGPT or your own agent reads reports or drafts documents in plain language | `POST /mcp` (JSON-RPC 2.0) ([bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md)) |

**AI can help write software and propose transactions. AI cannot approve documents, bypass period close or edit the ledger.** MCP write tools return a preview and a `confirm_token`; the resulting document waits for an accountant.

Your POS posts to the ledger in 4 steps:

```bash
bash scripts/cai-nhanh.sh                                          # 1. run open-ketoan
export BIZCITY_SERVER=http://localhost:8088 BIZCITY_API_KEY=...    # 2. key from System → API keys (HT02)
node examples/pos-mini/pos-mini.mjs examples/pos-mini/don-mau.json --out build/don-1.json
npx bizcity event check build/don-1.json                           # 3. see the entry the Kernel builds
npx bizcity event check build/don-1.json --submit                  # 4. post it
```

Using a coding agent? `npx bizcity skills install --to <your project>` installs the accounting skills ([skills/](skills/README.md)), and [AGENTS.md](AGENTS.md) is the file agents read first.

## Write a module

Modules never patch the Kernel or another module. Start with the [framework standard](docs/standard/README.md) and the [golden case](docs/standard/GOLDEN-CASE-HOP-DONG.md), write `bizcity.module.json` first, write mutations with `defineAction`, post money through `ctx.ledger.submit` with `docType` + `reasonCode`, and pass `node tests/conformance/selfcheck.mjs --module <dir>` ([CONFORMANCE](docs/standard/CONFORMANCE.md)). Missing a Core capability? Stop that part and propose it ([VERSIONING §5](docs/standard/VERSIONING.md)).

Dev machine: `npm install`, `cp .env.example .env`, `docker compose up -d db`, `npm run db:seed`, `npm run dev` (API :4100, UI :4180).

## Status

The ledger kernel, documents, postings and PostgreSQL invariants are built and tested; the HTTP API, JWT and core accounting reports are in place; Domain and Compliance contracts are accepted; MCP read tools are live. Next on the roadmap: the Module SDK with the Action / Document / Data / Extension contracts, MCP write / propose tools, and the transactional outbox and event runtime. Phase-by-phase progress: [docs/standard/PHASES.md](docs/standard/PHASES.md).

<!-- opensilk:faq:start -->
## Frequently asked questions

### What is OpenSilk?

OpenSilk is an open-source TypeScript framework for AI-built, accounting-connected business software. You reuse the foundation, existing capabilities and business knowledge, which agents find through Open Neuralese (a draft standard), and verify the result within a stated scope.

### Is it an ERP or accounting software?

No. OpenSilk is a foundation you build your own applications on. Posting to the books belongs to Open-Kế Toán, a separate engine. An app can run on its own or connect to it through a contract.

### Does every app have to post to a ledger?

No. Only business events with a financial effect reach accounting. A CRM or approval app names the trigger that creates one; a tool with no financial link needs no ledger at all.

### What can I build with it?

Stores and POS, sales, purchasing, stock and cost, receivables, CRM, approvals, payroll and asset tools: software whose figures end up in the books. Sign-in, roles, per-company data separation, master data, documents and sync are already there.

### Does it replace Supabase?

Not necessarily. Supabase is a general backend platform; OpenSilk concentrates on the business foundation and accounting-connected workflows. Choose by fit. OpenSilk publishes no comparative result yet and ships no Supabase adapter.

### How is it different from Odoo or ERPNext?

Odoo and ERPNext are complete ERP products written in Python that you install, configure and extend inside their platform. OpenSilk is a TypeScript foundation you build your own app on with an AI agent; you own the code of the app you ship.

### How many tokens does it save?

No Less Rebuilding, Less Rewriting or Less Rediscovery result is published yet. The protocol and every run are in opensilk-benchmarks; a task reports a result once each arm has 5 passing runs.

### What is a Business Silk?

One business capability written down once: intent, rules, exceptions and links to the source and tests behind them. It is knowledge, not a runtime, and it is shared only with the owner’s consent.

### What is Open Neuralese?

Open Neuralese is our open semantic standard for helping AI agents discover, understand, reuse, verify and evolve business knowledge and capabilities. Today it is a draft (open_neuralese@1, 0.1.0-draft): a deterministic, versioned projection of Business Silks, functions and contracts into structured records that carry identity, provenance, version, trust status and a token budget. The other asset types are planned. It is not latent communication between models and not an established international standard.

### Does it handle Vietnamese accounting?

Through Open-Kế Toán, an open-source Vietnamese accounting engine (TT99) with a double-entry ledger. Check the verified scope of each flow before relying on it.

### Which AI coding agents work with it?

Claude Code, Cursor, Codex and Gemini CLI, through the OpenSilk Agent Skills. AgentLess Skill works without OpenSilk too and picks the shortest safe route.

### What does it cost, and what is the license?

The open-source components are GPL-2.0-or-later with no license fee. Hosting, AI usage, deployment and support can cost money.
<!-- opensilk:faq:end -->

<!-- opensilk:scoreboard:start -->
## Vision and scoreboard for AI-built business applications

**Vision:** Anyone can build and own trustworthy software with AI.

**Mission:** Democratize ownership of technology, data and business operations, so people and AI can build, use, replace and upgrade applications independently as one continuous, trusted, self-owned system.

**North Star:** Time and cost to turn a business intent into a correct, safe, verifiable and maintainable result, not lines of code generated.

| North Star metric | D90 target | D365 target |
| --- | ---: | ---: |
| PE03 · Cost per accepted app reduction | ≥ 40 % | ≥ 60 % |
| PE04 · Time to trusted app reduction | ≥ 50 % | ≥ 70 % |
| AD11 · Organic agent selection rate | ≥ 15 % | ≥ 35 % |
| BR03 · Business reuse rate | ≥ 40 % | ≥ 65 % |
| FW01 · Verified learning conversion | ≥ 75 % | ≥ 95 % |
| FW03 · Known error recurrence | ≤ 15 / 1000 runs | ≤ 4 / 1000 runs |
| TR08 · Context continuity task success | ≥ 90 % | ≥ 98 % |
| AP01 · Repeat adoption | ≥ 35 % | ≥ 60 % |
| AP03 · Verified cross-app agent task rate | ≥ 90 % | ≥ 98 % |

<sub>D90 and D365 targets. Live status, evidence and all 59 metrics: [OpenSilk Agent Adoption Scoreboard](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.md) · strategy: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

## License

GNU GPL version 2 or later (GPL-2.0-or-later), © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity: [LICENSE](LICENSE); scope, authorship and trademarks: [NOTICE](NOTICE). GPL grants no trademark rights: [TRADEMARK.md](TRADEMARK.md). Provided without warranty; whoever deploys it checks the accounting and tax regime before using it for real books. Cite it with [CITATION.cff](CITATION.cff).

> *The community is free to build modules, but not free to change accounting truth.*

Part of the OpenSilk ecosystem: [OpenSilk](https://github.com/hoanganh8389/open-silk) · [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [OpenSilk Agent Skills](https://github.com/hoanganh8389/opensilk-skills) · [OpenSilk GEO standard](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/GEO.md).

<!-- [2026-12-08 07:59 PM Johnny Chu - Chu Hoàng Anh] GEO-2 — the hand-written Contact section is replaced by the generated contact block at the end (readme-blocks now writes README.en.md) -->

<!-- opensilk:footer:start -->
---

## [KILL SAAS NOW](https://github.com/hoanganh8389/awesome-kill-saas)

**10 minutes. 90% done. If you want.**

Kill one SaaS. Own your business.

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [OpenSilk](https://github.com/hoanganh8389/open-silk).

Start with 90% done. Aim for up to 90% fewer AI tokens.

Tools of the campaign: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by OpenSilk](https://github.com/hoanganh8389/open-silk).**

⭐ [Star OpenSilk on GitHub](https://github.com/hoanganh8389/open-silk) · [Report an issue](https://github.com/hoanganh8389/open-ketoan/issues) — Built in the open by the OpenSilk maintainers.
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
**Contact:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
