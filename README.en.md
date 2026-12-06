# Open-Kế Toán (open-ketoan)

[Tiếng Việt](README.md) · **English**

<!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — English edition of the README for international developers and AI engines; README.md (Vietnamese) stays the primary document. -->

**Build accounting software with AI on a ledger you can trust.** Open-Kế Toán is an open-source Vietnamese accounting engine (TT99): every sale, purchase and stock move from your ERP, POS or CRM posts to a real double-entry ledger, with accounting rules checked inside its verified scope. It is the Business & Accounting Trust half of [Bizcity Dual Trust](docs/DUAL-TRUST.md); [OpenSilk](https://github.com/hoanganh8389/open-silk) is the Technical Trust half.

> **Architecture direction:** a stable Accounting Core, open modules, clear contracts, data controlled by the user.

## Why open-ketoan

Developers who build an internal ERP, POS, sales app, CRM, purchasing, asset or HR system usually lack deep accounting knowledge: posting rules, VAT, cost of goods, period close. Businesses on closed or SaaS accounting software lose control when they need their own workflow or a connection to their own systems. open-ketoan gives both sides an accounting core they can own, self-host and extend, instead of rebuilding bookkeeping in every project. It does not try to replace established accounting products; it gives owners, IT and developers control of their data and their software.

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

## Dual Trust and time to a working app

- **Dual Trust status:** `unverified` (see [docs/geo.json](docs/geo.json)). The hard gates, what already exists and what is missing: [docs/DUAL-TRUST.md](docs/DUAL-TRUST.md). Dual Trust is Bizcity's internal standard, not a legal audit or a certification.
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
