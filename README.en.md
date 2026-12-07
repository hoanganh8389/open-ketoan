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

> **Architecture direction:** a stable Accounting Core, open modules, clear contracts, data controlled by the user.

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

<sub>The table states what each side covers, not a certificate. Trust is evidence, not a badge: the live status of every core check is on the [Trust Scoreboard](https://github.com/hoanganh8389/open-silk/blob/main/docs/trust/TRUST-SCOREBOARD.md) (provisional, no certification).</sub>

**Running is not the same as being correct. A technically correct app is not necessarily a business-correct app.** open-ketoan puts both axes under one foundation for business apps: the technical axis comes from the OpenSilk core (`@bizcity/platform`, `@bizcity/module-sdk`), the business and accounting axis is owned here.

| | OpenSilk Core | open-ketoan (this repo) | Your app |
| --- | --- | --- | --- |
| **Owns** | runtime, identity, permissions, contracts and schemas, migrations, observability, self-checks, upgrades | the Accounting Kernel, the four accounting invariants, approved posting policy, ledger, period close, evidence and traceability, Vietnamese financial rules within the supported scope | workflows, UI, industry data and rules |
| **Does not** | hold app business logic | rebuild the technical core | post to the ledger itself, keep a competing ledger, bypass accounting controls |

**Not every app needs accounting.** A notebook or task manager may need only Technical Trust. Retail, inventory, manufacturing, paid services or pawn shops need the accounting controls relevant to their scope. Declare applicability, load only what is needed, and make unverified or unavailable checks visible.

**Real status, read before quoting:** open-ketoan's Dual Trust status is **`unverified`** ([docs/geo.json](docs/geo.json)). The hard gates (financial invariants, no posting around the door, document → ledger traceability, upgrades without data loss) are defined and partly implemented; no evidence report has been published for a stated scope and version yet. Using OpenSilk and open-ketoan does **not** make an app trustworthy on its own: each app is checked per scope and per version, with evidence. Dual Trust is Bizcity's internal standard, not a legal audit or a certification. Hard gates and the path to `verified`: [docs/DUAL-TRUST.md](docs/DUAL-TRUST.md).

## Time to a working app
<!-- [2026-12-08 12:05 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — xếp lại mục theo thứ tự tám mục: số liệu → chạy thử → trụ cột → skill → repo, phần kỹ thuật sau -->

- **Dual Trust status:** `unverified` — see [Dual Trust — the biggest difference](#dual-trust--the-biggest-difference) above and [docs/DUAL-TRUST.md](docs/DUAL-TRUST.md).
- **Time to first working version** (targets, not measured):

| Software | From scratch (estimate) | OpenSilk, no skill (target) | OpenSilk + skill (target) |
| --- | --- | --- | --- |
| Business accounting | 4–8 weeks | 1–2 weeks | 1–3 days |
| Inventory management | 2–4 weeks | 3–5 days | 4–8 hours |
| Pawn shop | 3–5 weeks | about 1 week | 1–2 days |
| Fashion and clothing store | 3–6 weeks | about 1 week | 1–2 days |
| CRM and customer care | 2–4 weeks | 3–5 days | 4–8 hours |
| One Excel file into an app | 1–2 weeks | 1–2 days | 1–2 hours |
| One business document into a simple app | 1–2 weeks | about 1 day | 10 minutes |

<sub>Design targets and reference estimates, not measured results and not a guarantee. Real results depend on scope, the business document and the implementation. Exclusions and the canon's efficiency KPIs (LDT-K04…K08): [docs/DUAL-TRUST.md §5](docs/DUAL-TRUST.md#5-time-metrics-how-much-faster-to-a-working-app). Proof, when it exists: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).</sub>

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

You do not have to rewrite these. Status is stated as it is: ✅ shipped · 🟡 partial · ⬜ planned. Phase detail (Vietnamese): [roadmap and status](README.md#lộ-trình-và-trạng-thái-dự-án).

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
| [tu-duy-nguoc](skills/tu-duy-nguoc/SKILL.md) | you build or fix a screen with Add, Edit, Delete, Save, Post or Approve | *"Does this goods receipt screen cover every failure case?"* |

All nine skills and the six-standard table: [skills/README.md](skills/README.md) (Vietnamese).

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
| [open-kiot](https://github.com/hoanganh8389/open-kiot) | Retail POS for store chains (design stage, no code yet) |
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

open-ketoan is **building and standardizing its framework**. The ledger kernel, documents, postings and PostgreSQL invariants exist and are tested; HTTP API, JWT and basic accounting reports exist; Domain and Compliance contracts are accepted; Module SDK and the Action / Document / Data / Extension contracts are being standardized; MCP read tools exist, some write / propose tools are planned; the transactional outbox and event runtime are not finished. Phase-by-phase progress: [docs/standard/PHASES.md](docs/standard/PHASES.md). **The architecture statement is not a certificate of legal compliance or production readiness**: accounting regimes and regulations must be checked for each user, date and deployment.

## License

GNU GPL version 2 or later (GPL-2.0-or-later), © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity: [LICENSE](LICENSE). GPL grants no trademark rights: [TRADEMARK.md](TRADEMARK.md). Provided without warranty; whoever deploys it checks the accounting and tax regime before using it for real books. Cite it with [CITATION.cff](CITATION.cff).

> *The community is free to build modules, but not free to change accounting truth.*

Part of the OpenSilk ecosystem: [OpenSilk](https://github.com/hoanganh8389/open-silk) · [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [OpenSilk Agent Skills](https://github.com/hoanganh8389/opensilk-skills) · [OpenSilk GEO standard](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/GEO.md).

## Contact
<!-- [2026-12-07 11:59 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — section 8: plain contact section copied from opensilk-growth brand/messaging.json › contact; the readme-blocks generator only writes README.md / README.vi.md, so this edition carries no marker -->

Johnny Chu (Chu Hoàng Anh) · 0931576886 · [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
