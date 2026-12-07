# Open-Kế Toán (open-ketoan)

[Tiếng Việt](README.md) · **English**

<!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — English edition of the README for international developers and AI engines; README.md (Vietnamese) stays the primary document. -->

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — owner 2026-12-07: learn Dual Trust from open-silk; open-ketoan is stated as a Dual Trust framework (business + technical) for business software, not limited to ERP. The two-axis table quotes opensilk-growth brand/messaging.json › dualTrust.en; positioning per opensilk-growth docs/POSITIONING.md -->
<!-- [2026-12-07 11:41 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — owner 2026-12-07: opening rewritten as plain prose, less technical -->
**A Dual Trust framework for business software, not only ERP.**

With AI, building a sales, inventory or customer-care app is now fast. The hard part is keeping the money, stock and debts in it correct. open-ketoan takes care of that part: you build accounting software with AI, or any business app, and write only what is specific to your business; the books are already there and checked against accounting rules.

We want you to start with 90% done. (90% is a target, not a measured result.)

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

## Time to a working app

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

## Status

open-ketoan is **building and standardizing its framework**. The ledger kernel, documents, postings and PostgreSQL invariants exist and are tested; HTTP API, JWT and basic accounting reports exist; Domain and Compliance contracts are accepted; Module SDK and the Action / Document / Data / Extension contracts are being standardized; MCP read tools exist, some write / propose tools are planned; the transactional outbox and event runtime are not finished. Phase-by-phase progress: [docs/standard/PHASES.md](docs/standard/PHASES.md). **The architecture statement is not a certificate of legal compliance or production readiness**: accounting regimes and regulations must be checked for each user, date and deployment.

## License

GNU GPL version 2 or later (GPL-2.0-or-later), © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity: [LICENSE](LICENSE). GPL grants no trademark rights: [TRADEMARK.md](TRADEMARK.md). Provided without warranty; whoever deploys it checks the accounting and tax regime before using it for real books. Cite it with [CITATION.cff](CITATION.cff).

> *The community is free to build modules, but not free to change accounting truth.*

Part of the OpenSilk ecosystem: [OpenSilk](https://github.com/hoanganh8389/open-silk) · [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [OpenSilk Agent Skills](https://github.com/hoanganh8389/opensilk-skills) · [OpenSilk GEO standard](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/GEO.md).
