# Open-Kế Toán (open-ketoan)

<!-- [2026-12-31 11:56 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — rewritten for business owners, same shape as open-kiot; details moved to docs/DETAILS.en.md -->

[Tiếng Việt](README.md) · **English**

_An ecosystem that empowers as many Vietnamese businesses as possible to become capable of owning and controlling their technology._

<!-- [2026-12-27 07:48 PM Johnny Chu - Chu Hoàng Anh] OWNER-LETTER — lời của chủ dự án đặt đầu README (chủ 2026-12-27): tự chủ mã nguồn, dữ liệu, công nghệ; cam kết hỗ trợ miễn phí 100% -->
> I build open-ketoan, open-cake, open-kiot and dozens of other applications so that businesses can **fully own their source code, data and technology, and use AI to customize the software to their own needs.**
>
> From sales, CRM, inventory and e-invoicing to accounting, everything aims to run automatically, seamlessly and end to end on one unified accounting core.
>
> If any store or retail chain wants to adopt it, I **COMMIT to 100% free support** — from consulting and installation to updates and changes — until the system runs stably and is usable in real operations.
>
> — **Johnny Chu (Chu Hoàng Anh)** · 📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com)

**A Dual Trust framework for business software, not only ERP.** open-ketoan is the accounting application on [Open Backend](https://github.com/hoanganh8389/open-backend): documents, books, stock, cost of goods, debts, period close and the basis for tax reports under Vietnamese accounting rules.

**Configure once. Many independent apps. One consistent set of figures.**

**[Try the demo](#live-demo)** · **[Install it](#installation)** · **[Ask for a business specification](#need-a-business-specification-paste-the-link)**

## How is it different from closed accounting software?

With closed or SaaS accounting software, adding your own workflow, connecting a POS, CRM or warehouse, or writing an app on your accounting data is limited by the vendor's API, access, pricing and policy. open-ketoan is about control: business owners, IT and developers own their data and code.

**Running is not the same as being correct. A technically correct app is not necessarily a business-correct app.** So every business figure, whether a person, another system or AI sends it, goes through one posting door governed by accounting rules ([Dual Trust](docs/DUAL-TRUST.md)).

## Ways to use it

| Way | What you get | Status | Guide (Vietnamese) |
|---|---|---|---|
| **Standalone accounting software** | Documents, books, stock, debts and reports on your own server | Running | [Getting started](docs/huong-dan/00-bat-dau.md) |
| **Connect a POS, WordPress, ERP or your own app** | Send sales, purchases, receipts, payments and stock moves by API | Available | [API integration](docs/api-tich-hop.md) |
| **AI assistants over MCP** | Ask for reports, draft vouchers in plain words; an accountant always approves | Available | [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md) |
| **Accounting assistant over Zalo / web chat** (Bizcity Cell, run by bizcity.vn) | Ask and send invoices by chat | **In development** | [CELL-CONNECT](docs/standard/CELL-CONNECT.md) |

### Need a business specification? Paste the link

No code needed. Open ChatGPT or Claude, copy the two lines below and change the second one to what you want:

> https://github.com/hoanganh8389/open-ketoan
>
> Research this repo and write a business specification for prepaid expenses. I want to see every lease contract with the expense expected this period. Show the flow and mockups, and mark in red what has to be added.

You get one PDF: what already exists, what is missing, the flow, mockups with the additions marked in red, rules, worked numbers, journal entries, acceptance tests and the decisions to make. Hand it to a developer, or to an AI agent with the repo open, and say *"Implement this."*

Samples (Vietnamese): [fixed selling price from cost and markup](docs/dac-ta-nghiep-vu/gia-ban-co-dinh/gia-ban-co-dinh.pdf) · [prepaid rent by contract](docs/dac-ta-nghiep-vu/chi-phi-cho-phan-bo-hop-dong-thue/chi-phi-cho-phan-bo-hop-dong-thue.pdf). **AI assistants** read this first: [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](https://github.com/hoanganh8389/open-ketoan/tree/main/AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU), then take the [20-section template](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md). Sources: [Silk index](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json) · [business documents](docs/nghiep-vu) · [screen guides](docs/huong-dan) · [requests](docs/nghiem-thu).

## Get started

### Installation

Needs Docker and Git.

```bash
git clone https://github.com/hoanganh8389/open-ketoan.git && cd open-ketoan
bash scripts/cai-nhanh.sh                  # app only; add --giam-sat for Prometheus + Grafana + Loki
# open http://localhost:8088 — demo unit, admin@ketoan.local / Admin@123 (change the password at once)
```

Server deployment and sample data: [details](docs/DETAILS.en.md) · [trien-khai.md](docs/trien-khai.md).

### Live demo

Shared systems: do not enter real data; data may be reset; the demo may run an older version.

| Accounting | Sign in |
|---|---|
| <https://ketoan.bizcity.vn/> | Unit code: otchuong / Email: admin@otchuongmart.local  / Password: Otcfa8719fd1c0b! |

| Stock and POS admin | Sign in |
|---|---|
| <https://quantri.bizcity.vn/> | Admin: admin / Otc-464cb5973c |

**Video:**

<a href="https://youtu.be/E2vk-bEWvJg"><img src="https://img.youtube.com/vi/E2vk-bEWvJg/maxresdefault.jpg" alt="Watch the open-ketoan video on YouTube" width="100%"></a>

<https://youtu.be/E2vk-bEWvJg>

## Features and progress

- **Running:** ledger, documents and postings on PostgreSQL; core accounting reports; permissions per unit and branch; period close; MCP tools; monitoring; backup and restore drills.
- **Planned / not complete:** layered cost (FIFO, specific identification), combos and promotions, PITR backup on real servers, one-touch Bizcity Cell connection.

The software comes without warranty: check accounting and tax rules yourself before using it for real books. Details: [CHANGELOG](CHANGELOG.md) · [phase progress](docs/standard/PHASES.md).

## Learn more and take part

- [Details](docs/DETAILS.en.md): Dual Trust, architecture, developer rules, connecting apps and AI assistants, modules, skills, status.
- [Open-Kiot](https://github.com/hoanganh8389/open-kiot) · [Open Cake](https://github.com/hoanganh8389/open-cake) · [Open Backend](https://github.com/hoanganh8389/open-backend) · [AGENTS.md](AGENTS.md)
- [CONTRIBUTING.md](CONTRIBUTING.md) · [Issues](https://github.com/hoanganh8389/open-ketoan/issues) · [SECURITY.md](SECURITY.md)
- [GPL-2.0-or-later](LICENSE): no licence fee; servers, operations, AI and services cost what you choose. [NOTICE](NOTICE) · [TRADEMARK.md](TRADEMARK.md)
