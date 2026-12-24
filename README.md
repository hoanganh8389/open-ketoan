# open-ketoan
<!-- [2026-11-17 11:12 PM Johnny Chu - Chu Hoàng Anh] HOTFIX — đổi tên repository bizcity-open-ketoan thành open-ketoan (chủ dự án duyệt 2026-11-17); chỉ đổi tên, giữ nguyên nội dung -->
<!-- [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn. -->
<!-- [2026-10-30 12:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0007 — chuẩn hoá mã lỗi, quan sát, bộ giám sát, cài nhanh, kiến trúc, đóng góp. -->
<!-- [2026-10-30 12:50 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — bản công bố kiến trúc: 4 lớp hợp đồng, luật hạ tầng, checklist nhận việc. -->
<!-- [2026-10-30 01:11 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — tuyên bố tối thượng, 7 nguyên tắc AP, ba lớp kiểm soát, ma trận tuân thủ, kiểm nâng cấp migration. -->
<!-- [2026-10-30 01:17 PM Johnny Chu - Chu Hoàng Anh] README — tuyên ngôn open-ketoan, lối vào cài đặt / sử dụng / viết module / vận hành. -->
<!-- [2026-10-30 01:22 PM Johnny Chu - Chu Hoàng Anh] R-LICENSE — giấy phép GPL-2.0-or-later, chính sách nhãn hiệu BizCity. -->
<!-- [2026-10-30 01:36 PM Johnny Chu - Chu Hoàng Anh] AUDIT — thư mục phase PHASE-001…017, SC-PHASE-1. -->
<!-- [2026-10-30 01:37 PM Johnny Chu - Chu Hoàng Anh] AUDIT — đánh giá kiến trúc 2026-10-30, mục lục phase. -->
<!-- [2026-11-01 01:01 AM Johnny Chu - Chu Hoàng Anh] PHASE-018 — ảnh kiến trúc Core, cài nhanh 3 bước (scripts/cai-nhanh.sh), giám sát Prometheus / Grafana / Loki, kết nối API + MCP để trợ lý AI ghi nhận sổ sách và đọc báo cáo. -->
<!-- [2026-11-03 03:40 PM Johnny Chu - Chu Hoàng Anh] G3-01 — lối vào "POS của bạn ghi sổ trong 4 bước" + skill kế toán cho AI -->
<!-- [2026-11-05 11:50 PM Johnny Chu - Chu Hoàng Anh] README — ảnh kiến trúc: bốn ảnh, sửa cú pháp liên kết (ngoặc trong tên tệp mã hoá %28 %29) -->
<!-- [2026-11-06 06:55 PM Johnny Chu - Chu Hoàng Anh] README — lời giới thiệu của chủ dự án: "Rút gọn thời gian viết ứng dụng", vì sao AE dev cần open-ketoan, không thay thế Misa / Bravo mà là chủ động; mục "Các nguyên tắc quan trọng" -->

**Tiếng Việt** · [English](README.en.md) <!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — bản tiếng Anh cho dev quốc tế và công cụ AI; README.md tiếng Việt vẫn là bản chính -->

<!-- [2026-12-15 10:30 AM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — bảng chỉ đường đầu trang: trợ lý AI chỉ nhận link gốc vẫn thấy trang dẫn -->
**Cấu trúc repo, mở gì trước theo việc cần làm:**

| Việc cần làm | Mở trước |
|---|---|
| Viết **tài liệu nghiệp vụ**, đặc tả, flow, mockup cho mọi phân hệ: kho, mua hàng, bán hàng, công nợ, nhà cung cấp, hoá đơn, giá vốn, quỹ, tài sản | [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/README.md) (bắt buộc, có khuôn 20 mục) |
| Biết phân hệ nào đã có gì | [docs/nghiep-vu](docs/nghiep-vu) · [docs/huong-dan](docs/huong-dan) · [docs/silk](docs/silk) |
| Sửa mã, viết module | [AGENTS.md](AGENTS.md) |

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — chủ 2026-12-07: học khái niệm Dual Trust từ open-silk; open-ketoan tuyên bố là framework Dual Trust (nghiệp vụ + kỹ thuật) cho phần mềm doanh nghiệp, không giới hạn ở ERP. Chữ hai trục trích nguyên văn opensilk-growth brand/messaging.json › dualTrust.vi; định vị theo opensilk-growth docs/POSITIONING.vi.md -->
<!-- [2026-12-07 11:41 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — chủ 2026-12-07: lời mở đầu viết lại thành văn xuôi đơn giản, bớt kỹ thuật -->
**Framework Dual Trust cho phần mềm doanh nghiệp, không chỉ ERP.**

<!-- [2026-12-07 11:44 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — chủ 2026-12-07: lời mở đầu nói với anh em dev, giọng tự nhiên -->
<!-- [2026-12-07 11:46 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — đoạn trích dẫn: câu chữ của chủ dự án (open-ketoan là ứng dụng nghiệp vụ kế toán trên nền Open Silk) -->
Anh em dev giờ dùng AI viết một app bán hàng, quản lý kho hay CRM nhanh lắm. Nhưng app chạy rồi mới thấy cái khó: tiền, hàng, công nợ có khớp không, cuối tháng kế toán có chốt sổ được không. open-ketoan làm sẵn phần đó. Anh em cứ tập trung viết nghiệp vụ riêng của mình, còn sổ sách kế toán đã có sẵn và được kiểm theo đúng nguyên tắc.

<!-- [2026-12-07 11:57 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — bỏ câu chú thích cạnh câu mục tiêu; nhãn "mục tiêu" nằm một lần ở mục Chỉ số rút ngắn thời gian -->
Mục tiêu là anh em bắt đầu với 90% đã xong.

> **open-ketoan** là phần ứng dụng nghiệp vụ kế toán dựa trên nền [Open Silk](https://github.com/hoanganh8389/open-silk) framework, đảm bảo phần nghiệp vụ: chứng từ, sổ sách, tồn kho, giá vốn, công nợ, khoá sổ, căn cứ báo cáo thuế theo chế độ kế toán Việt Nam. Anh em tự code hay để AI viết cũng được, mọi số liệu kinh doanh vẫn đi qua một cửa ghi sổ, đúng nguyên tắc kế toán.
>
> **Định hướng kiến trúc:** *Accounting Core ổn định — Module mở rộng — Hợp đồng rõ ràng — Dữ liệu do người dùng kiểm soát.*

<!-- [2026-12-10 12:45 AM Johnny Chu - Chu Hoàng Anh] RETAIL-KEYWORDS — opensilk-growth registry/keywords.json: retail clusters for this repo (owner retail leadership positioning 2026-12-09) -->
**Cho chuỗi bán lẻ:** open-ketoan là đầu sổ cái của luồng **từ đơn hàng đến sổ cái** (order-to-ledger), xây cho **tự động hóa kế toán bán lẻ** (retail accounting automation): đơn bán, trả hàng, xuất nhập kho và thanh toán từ POS, sàn TMĐT và ứng dụng khác ghi vào một bộ sổ đúng. Đây là **kế toán bán lẻ mã nguồn mở** (open source retail accounting) của Việt Nam, anh em tự cài, tự làm chủ; hệ sinh thái hướng tới 100.000 đơn/ngày, là mục tiêu, chưa đo.

**Đi nhanh:** [Tài liệu nghiệp vụ](#cần-một-tài-liệu-nghiệp-vụ-chỉ-cần-dán-link) · [Cài nhanh 3 bước](#cài-nhanh-3-bước-trên-máy-của-bạn) · [Kết nối API và trợ lý AI](#kết-nối-api-và-trợ-lý-ai-với-bizcity) · [Giám sát](#giám-sát-vận-hành-prometheus--grafana--loki) · [Sử dụng](#sử-dụng) · [Viết module](#phát-triển-và-viết-module) · [Vận hành](#vận-hành) · [Đóng góp](CONTRIBUTING.md) · [Bản công bố kiến trúc](docs/CONG-BO-KIEN-TRUC.md ) · [Trụ cột đã có](#trụ-cột-đã-có-để-anh-em-yên-tâm) · [Skill đi kèm](#skill-đi-kèm-và-cách-dùng) · [Repo liên quan](#các-repo-liên-quan)
[Cài đặt](#cài-đặt)

## Cần một tài liệu nghiệp vụ? Chỉ cần dán link
<!-- [2026-12-14 08:00 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — người làm nghiệp vụ đưa link + một câu, AI trả tài liệu PDF -->

Anh chị làm kế toán, quản lý, chủ doanh nghiệp không cần biết code. Mở ChatGPT hoặc Claude, chép hai dòng dưới, đổi câu thứ hai thành điều mình muốn: <!-- [2026-12-15 12:40 AM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — link gốc là đủ: bảng chỉ đường đầu trang và thư mục dẫn cho trợ lý AI -->

> https://github.com/hoanganh8389/open-ketoan
>
> Research repo này để tạo tài liệu nghiệp vụ chi phí chờ phân bổ, theo khuôn 20 mục của repo. Tôi muốn nhìn thấy các hợp đồng thuê nhà cùng với chi phí dự kiến sẽ phân bổ trong kỳ. Thể hiện flow và mockup, bôi đỏ phần cần bổ sung.

Anh chị nhận một tệp PDF: phần nào đã có, phần nào còn thiếu, quy trình, mockup khoanh đỏ chỗ cần thêm, quy tắc, ví dụ số, bút toán, cách nghiệm thu và những điều cần quyết. Xin thêm bản Markdown cùng nội dung, rồi đưa cả hai tệp cho người làm, hoặc cho AI đang mở repo, và nói *"Triển khai nghiệp vụ này."*

Xem mẫu: [giá bán cố định theo tỷ lệ lãi](docs/dac-ta-nghiep-vu/gia-ban-co-dinh/gia-ban-co-dinh.pdf) · [chi phí thuê nhà chờ phân bổ](docs/dac-ta-nghiep-vu/chi-phi-cho-phan-bo-hop-dong-thue/chi-phi-cho-phan-bo-hop-dong-thue.pdf). **Trợ lý AI** đọc trang này trước khi viết: [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](https://github.com/hoanganh8389/open-ketoan/tree/main/AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU), rồi lấy [khuôn 20 mục](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md). Nguồn để viết: [danh mục Silk](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json) · [tài liệu nghiệp vụ](docs/nghiep-vu) · [hướng dẫn từng màn](docs/huong-dan) · [phiếu yêu cầu](docs/nghiem-thu).

**Xem thử** (hệ thống chung, đừng nhập dữ liệu thật; dữ liệu có thể được đặt lại; bản demo có thể chạy phiên bản cũ hơn repo):

| Kế toán | Đăng nhập |
|---|---|
| <https://ketoan.bizcity.vn/> | Mã đơn vị: otchuong / Email: admin@otchuongmart.local  / Mật khẩu: Otcfa8719fd1c0b! |


| Quản trị kho, POS |  Đăng nhập |
|---|---|
| <https://quantri.bizcity.vn/> | Quản trị: admin / Otc-464cb5973c | 

<!-- [2026-12-09 10:24 PM Johnny Chu - Chu Hoàng Anh] README — video giới thiệu ngay dưới link demo -->
<!-- [2026-12-19 08:06 PM Johnny Chu - Chu Hoàng Anh] README-EXP — video đủ chiều rộng (ảnh maxres, width 100%), bỏ khối campaign + value theo chủ 19/12 -->
**Video:**

<a href="https://youtu.be/E2vk-bEWvJg"><img src="https://img.youtube.com/vi/E2vk-bEWvJg/maxresdefault.jpg" alt="Xem video open-ketoan trên YouTube" width="100%"></a>

<https://youtu.be/E2vk-bEWvJg>


## Dual Trust — giá trị khác biệt lớn nhất
<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — bảng hai trục trích opensilk-growth brand/messaging.json › dualTrust.vi (đổi ở đó trước, rồi chép lại đây); phân vai + phạm vi áp dụng theo README open-silk "Dual Trust — the foundation of confidence" -->

AI hiện nay có thể tạo ra một ứng dụng bán hàng rất nhanh. Nhưng ứng dụng chạy được chưa chắc đã tính đúng tồn kho, công nợ, giá vốn và lợi nhuận.

| Technical Trust · OpenSilk Core | Business Trust · Business Specs + Open-Kế Toán |
| --- | --- |
| Bảo mật | Chuẩn nghiệp vụ |
| Toàn vẹn dữ liệu | Đúng số liệu tồn kho |
| Phân quyền | Đúng doanh thu, chi phí |
| An toàn giao dịch | Truy vết chứng từ |
| Khả năng nâng cấp | Đối soát sổ sách |
| Khôi phục hệ thống | Kiểm soát kế toán |
| SelfCheck & SelfFix | Căn cứ báo cáo thuế |

<!-- [2026-12-08 12:25 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — bỏ ghi chú nội bộ khỏi README (chủ 2026-12-08) -->
<sub>Mọi phép kiểm đều chạy công khai, anh em xem từng cái trên [Trust Scoreboard](https://github.com/hoanganh8389/open-silk/blob/main/docs/trust/TRUST-SCOREBOARD.md).</sub>

**Chạy được chưa chắc đã đúng. Đúng về kỹ thuật chưa chắc đã đúng về nghiệp vụ.** open-ketoan đưa cả hai trục vào một nền cho ứng dụng doanh nghiệp: trục kỹ thuật lấy từ lõi OpenSilk (`@bizcity/platform`, `@bizcity/module-sdk`), trục nghiệp vụ và kế toán do repo này giữ.

| | OpenSilk Core | open-ketoan (repo này) | Ứng dụng của bạn |
| --- | --- | --- | --- |
| **Giữ** | chạy, định danh, phân quyền, hợp đồng và lược đồ, migration, quan sát, tự kiểm, nâng cấp | Accounting Kernel, bốn bất biến kế toán, chính sách định khoản đã duyệt, sổ cái, khoá kỳ, bằng chứng và truy vết, quy định tài chính Việt Nam trong phạm vi hỗ trợ | quy trình, giao diện, dữ liệu và luật riêng của ngành |
| **Anh em được gì** | không phải tự dựng đăng nhập, phân quyền, nâng cấp | không phải tự viết sổ sách kế toán | chỉ tập trung nghiệp vụ riêng |

**Không phải ứng dụng nào cũng cần kế toán.** Sổ ghi chú hay quản lý công việc có thể chỉ cần Technical Trust. Bán lẻ, kho, sản xuất, dịch vụ có thu tiền, cầm đồ cần phần kiểm soát kế toán đúng phạm vi của mình. Khai báo phạm vi áp dụng và chỉ tải phần cần.

Các cổng cứng (bất biến tài chính, không ghi sổ vượt cửa, truy vết chứng từ → sổ, nâng cấp không mất dữ liệu) và cách kiểm từng cổng: [docs/DUAL-TRUST.vi.md](docs/DUAL-TRUST.vi.md).

## Vì sao có open-ketoan?

Nhiều ae muốn tự build ERP nội bộ cho mình nhưng lại chưa hiểu quá sâu về nghiệp vụ kế toán hoặc bản chất 1 phần mềm kế toán cần có gì, các nguyên tắc ghi sổ là gì.

Nhiều doanh nghiệp và hộ kinh doanh Việt Nam đang dùng các phần mềm kế toán đóng hoặc SaaS, nhưng khi doanh nghiệp muốn mở rộng một quy trình riêng, kết nối với ERP/ POS / CRM / kho, tự viết ứng dụng trên dữ liệu kế toán, hay vibe-code thêm module mới để thích ứng với nhu cầu phát triển, bị giới hạn bởi API, quyền truy cập, chi phí và chính sách của nhà cung cấp không cho phép.

Điều này làm mất khả năng tự chủ động kỹ thuật trong kỷ nguyên AI với các CEO, Dev.
Không phải là câu chuyện thay thế Misa, hay Bravo, các phần mềm kế toán dạng "đóng" truyền thống, mà còn là việc chủ động.
Chủ doanh nghiệp, IT, Dev cần được sở hữu và chủ động với dữ liệu của mình, còn cộng đồng developer, kế toán và Dev có thể tạo ra những ứng dụng phù hợp với nhu cầu thực tế, thay vì bắt đầu lại từ sổ cái.

## Open - Kế toán bảo đảm tất cả các sự kiện kinh tế phát sinh ghi vào dữ liệu đều chuẩn theo nguyên tắc của kế toán và quy định của nhà nước.


## Các nguyên tắc quan trọng lưu ý cho AE dev:

1. **Không chứng từ / sự việc hợp lệ thì không có bút toán.** Mọi bút toán truy nguyên được nguồn và phiên bản.
2. **Sổ cái chỉ thêm.** Không âm thầm sửa hoặc xoá bút toán đã ghi; sai sót được xử lý bằng nghiệp vụ điều chỉnh / đảo phù hợp, giữ lại lịch sử.
3. **Một cửa ghi sổ.** Giao diện, POS, WordPress, API, module hay AI đều phải đi qua Accounting Core và Domain Contract.
4. **Kế toán sở hữu cấu hình định khoản.** Module gửi `docType`, `reasonCode` và mã danh mục, không được tự quyết định tài khoản Nợ / Có hoặc ghi thẳng vào `ledger_*`.

Luật chi tiết và cấp độ kiểm soát: [00-CANON.md](docs/00-CANON.md) · [Domain Contract](docs/contracts/BIZCITY-DOMAIN-v1.md) · [RULE-LEDGER](docs/rules/RULE-LEDGER.md).

## Kiến trúc: Ngoài lõi kế toán cần đảm bảo nguyên tắc ghi sổ, còn lại anh em muốn Dev gì cũng được.

![Kiến trúc Core open-ketoan — Bizcity Core Framework (1/4)](https://media.bizcity.vn/uploads/sites/1258/2026/11/Hinh-anh-2.png)

![Kiến trúc Core open-ketoan (2/4)](https://media.bizcity.vn/uploads/sites/1258/2026/11/hinh0-anh%281%29.png)

![Kiến trúc Core open-ketoan (3/4)](https://media.bizcity.vn/uploads/sites/1258/2026/11/ban-le.png)

![Kiến trúc Core open-ketoan (4/4)](https://media.bizcity.vn/uploads/sites/1258/2026/11/b2ec2082-fe48-4ec3-a216-e53ccd3e83b1.png)

*Kiến trúc Core open-ketoan (Bizcity Core Framework) — © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity.*

Sơ đồ rút gọn dạng văn bản:

```mermaid
flowchart TB
  U["Người dùng · POS · WordPress · API · AI Agent"]
  A["HTTP API / MCP / Action Runtime"]
  C["Contracts: Domain · Action · Document · Event · Extension"]
  M["Module cộng đồng: Sales · Inventory · CRM · HRM · Projects..."]
  K["Accounting Kernel: sự việc → định khoản → sổ cái"]
  P[("PostgreSQL · Kysely · SQL migrations")]
  E["Transactional Outbox → Event Subscribers / Adapters"]
  U --> A --> C
  M --> C
  C --> K --> P
  K --> E
  E -.-> M
```

**Accounting Kernel** giữ các bất biến: chứng từ, phiên bản, định khoản, khoá kỳ, sổ cái chỉ thêm, cân Nợ / Có, sổ phụ và biên nhận. **Module** quản lý dữ liệu và quy trình riêng, tương tác với Kernel bằng năng lực được cấp quyền. **Platform** cung cấp xác thực, Action Runtime, chứng từ, sự kiện, audit, quan sát hệ thống và SDK.

Kiến trúc gốc được công bố tại [CONG-BO-KIEN-TRUC.md](docs/CONG-BO-KIEN-TRUC.md). Tài liệu này là nguồn chi tiết cho ranh giới và quyền thay đổi của từng lớp. Sơ đồ bối cảnh, lớp, luồng chứng từ và triển khai: [docs/architecture/README.md](docs/architecture/README.md). Quyết định kiến trúc: [docs/adr/](docs/adr/README.md).

## Nhiều site trên một bản mã
<!-- [2026-12-07 09:52 PM Johnny Chu - Chu Hoàng Anh] README — chuyển mô hình triển khai nhiều site sang bizcity-open-setup (việc của open-setup: API cho bizcity-web multisite, dùng thử miễn phí) -->
<!-- [2026-12-10 03:49 PM Johnny Chu - Chu Hoàng Anh] README — áp lại trên main mới (thay #1063 bị xung đột) -->

Bản cài một công ty (`SITE_MODE=single`, mặc định) là cách dùng của README này. Mô hình nhiều site (một bản mã, mỗi site một database) — tạo site, dùng thử miễn phí cho các blog bizcity-web, luật nâng cấp — được mô tả ở [bizcity-open-setup](https://github.com/hoanganh8389/bizcity-open-setup#m%C3%B4-h%C3%ACnh-tri%E1%BB%83n-khai). Phía open-ketoan: [ADR-0036](docs/adr/ADR-0036-mot-ban-ma-moi-site-mot-database.md), luật [R-SITE](docs/rules/RULE-SITE.md), [PHASE-039](docs/phases/PHASE-039-NHIEU-CSDL-SITE-REGISTRY/README.md).

## Mở rộng theo hợp đồng, không mở rộng bằng cách sửa lõi

Một module cộng đồng có thể có bảng, giao diện, quy trình duyệt và các event riêng. Nhưng khi nghiệp vụ ảnh hưởng đến sổ kế toán, module phải gọi `ctx.ledger.submit` hoặc action công khai, để Kernel kiểm quyền, kiểm tra chứng từ, chọn cấu hình định khoản và ghi sổ trong giao dịch hợp lệ.

Bộ hợp đồng đang được chuẩn hoá gồm:

| Hợp đồng | Trách nhiệm | Trạng thái |
|---|---|---|
| **[Domain Contract](docs/contracts/BIZCITY-DOMAIN-v1.md)** | Các bất biến kế toán không được phá vỡ | Chấp nhận |
| **[Action / Capability Contract](docs/contracts/BIZCITY-ACTION-v1.md)** | Input / output schema, quyền, tác dụng phụ, idempotency, lỗi và biên nhận | Đề xuất |
| **[Document Contract](docs/contracts/BIZCITY-DOCUMENT-v1.md)** | Chứng từ, trạng thái duyệt, phiên bản, liên kết và chữ ký | Đề xuất |
| **[Data Contract](docs/contracts/BIZCITY-DATA-v1.md)** | Quyền sở hữu bảng, cô lập tenant, SQL migrations và truy cập dữ liệu | Đề xuất |
| **[Event Contract](docs/contracts/BIZCITY-EVENT-v1.md)** | Sự kiện, nguồn phát, payload, version, subscriber, retry và replay | Đề xuất |
| **[MCP Tool Contract](docs/contracts/BIZCITY-MCP-v1.md)** | Công cụ AI có quyền giới hạn, xem trước và xác nhận khi cần | Đề xuất |
| **[Extension](docs/contracts/BIZCITY-EXTENSION-v1.md) / [Module Contract](docs/contracts/BIZCITY-MODULE-v1.md)** | Đăng ký module, extension points, khả năng tương thích và kiểm chuẩn | Đề xuất |
| **[Compliance Contract](docs/contracts/BIZCITY-COMPLIANCE-v1.md)** | 9 yêu cầu tuân thủ bắt buộc, ma trận pháp lý | Chấp nhận |
| [Ledger Intake](docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md) · [Errors](docs/contracts/BIZCITY-ERRORS-v1.md) · [Evidence](docs/contracts/BIZCITY-EVIDENCE-v1.md) · [Posting Template](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md) · [Preset](docs/contracts/BIZCITY-PRESET-v1.md) | Khuôn nạp sổ, mã lỗi, bằng chứng, gói định khoản ngành, cài nhanh | xem từng tệp |

Các hợp đồng có **trạng thái khác nhau**: một số đã được chấp nhận / ổn định, một số còn là bản dự thảo. Vui lòng kiểm tra [CANON](docs/00-CANON.md) và [danh mục hợp đồng](docs/contracts/README.md) trước khi sử dụng như API bảo đảm tương thích.

## Event-driven nhằm đảm bảo mọi luồng chứng từ đều đi theo đúng quy định, nguyên tắc sổ sách, báo cáo của kế toán.

open-ketoan phân biệt **sự việc kinh tế đưa vào kế toán** (`accounting_events`, `docKey`, `version`) với **domain / integration event** thông báo một việc đã xảy ra cho các module khác.

Ví dụ: khi Kernel ghi sổ thành công, nó có thể phát sự kiện `bizcity.ledger.entry.posted`. Event này giúp CRM, báo cáo hoặc hệ thống ngoài đồng bộ trạng thái; **không module nào được tự phát event của Kernel để giả lập một bút toán đã được ghi**.

Hướng triển khai là **transactional outbox**: dữ liệu nghiệp vụ và bản ghi chờ phát event cùng commit trong PostgreSQL; sau commit worker mới chuyển event đến subscriber. Consumer phải chịu được việc nhận lại; NATS chỉ là adapter khi cần mở rộng, không phải điều kiện để chạy lõi. Luật: [RULE-INFRASTRUCTURE](docs/rules/RULE-INFRASTRUCTURE.md) (R-OUTBOX, R-CACHE).

> Event Runtime, outbox, registry, replay và các bảo đảm delivery hiện còn trong lộ trình hoàn thiện. Không hiểu mô tả kiến trúc này là lời khẳng định toàn bộ EDA đã sẵn sàng production.

## AI-native, nhưng AI không được vượt luật kế toán

open-ketoan hướng đến việc để ChatGPT, Claude, Bizcity Cell hoặc agent khác có thể **đọc số dư, tra cứu chứng từ, lập nháp và đề xuất nghiệp vụ** qua MCP / API. Những thao tác nhạy cảm phải tuân thủ quyền, trạng thái chứng từ, bước xem trước và quy trình xác nhận / duyệt bởi con người.

**AI có thể giúp viết phần mềm và đề xuất nghiệp vụ. AI không được tự duyệt chứng từ, tự vượt khoá kỳ hoặc sửa trực tiếp sổ cái.** Các công cụ MCP có khả năng khác nhau theo phiên bản triển khai; xem trạng thái trong [Bản công bố kiến trúc §2.1](docs/CONG-BO-KIEN-TRUC.md) và [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md). Bản đang chạy tự liệt kê công cụ ở `POST /mcp` (`tools/list`) và năng lực ở `/api/v1/system/capabilities`.

## Dùng open-ketoan tiết kiệm được gì?
<!-- [2026-11-03 07:37 PM Johnny Chu - Chu Hoàng Anh] ADR-0020 — README: tiết kiệm cho dev thiếu nghiệp vụ kế toán, tách số đã đo / giả định, trỏ demo và bộ hướng dẫn docs/core -->

Dành cho dev xây **ERP nội bộ cho công ty mình**, hoặc module **bán hàng, POS, CRM, quản lý sản xuất (MRP), nhân sự (HRM)** mà thiếu nghiệp vụ kế toán và sổ sách. Thay vì tự học định khoản, thuế, giá vốn, khoá kỳ rồi tự viết và tự kiểm, dev **kể sự việc** theo hợp đồng; Core ghi sổ đúng nguyên tắc. Phân tích đầy đủ, kể cả phần anh em vẫn tự làm: [docs/core/05](docs/core/05-tiet-kiem-thoi-gian-va-token.md).

<!-- [2026-12-08 05:44 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — chủ 2026-12-08: ước tính tiết kiệm nói thẳng lợi ích, bỏ câu gây hoài nghi -->
**1. Ước tính** cho một ứng dụng quản lý kinh doanh quy mô vừa. Thay tham số theo dự án của anh em: `node scripts/uoc-tinh-tiet-kiem.mjs --sensitivity`.

| Nhóm công việc | Tự xây (giờ) | Dùng Core (giờ) | Tiết kiệm được |
|---|---:|---:|---:|
| Chuẩn hoá dữ liệu ban đầu | 40 | 15 | 25 |
| Ghi nhận giao dịch và sổ sách | 120 | 15 | 105 |
| Thiết lập quy tắc ghi nhận | 75 | 30 | 45 |
| Kiểm soát sai sót và lịch sử điều chỉnh | 80 | 20 | 60 |
| Kết nối với phần mềm kinh doanh | 45 | 50 | −5 |
| Kiểm thử và đối chiếu số liệu | 95 | 40 | 55 |
| **Tổng** | **455** | **170** | **285** (≈ 7,1 tuần công) |

- Với 300.000 đồng/giờ: **85,5 triệu đồng** công phát triển không phải làm lại. Phí API giả định giảm thêm **3,4 triệu** (42,0 → 13,2 triệu token). Tổng **~88,9 triệu đồng** một dự án, trong đó **token chỉ ~3,9%**: lợi ích chính là thời gian developer và độ tin cậy của sổ, không phải tiền API.
- Theo phạm vi dự án (30–100% bảng) và đơn giá 150.000–500.000 đồng/giờ: từ **13,9** đến **145,9 triệu đồng**.
- Đây là công sức anh em được giải phóng để làm nghiệp vụ riêng. Đơn giá token (2,5 / 15 USD mỗi triệu) và tỉ giá 26.000 đồng/USD là giả định, thay bằng giá bạn đang dùng.

Bộ hướng dẫn đọc theo vai (kế toán, CEO, dev, cộng đồng, AI): [docs/core/](docs/core/README.md).

## Chỉ số rút ngắn thời gian
<!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — Dual Trust (tin cậy nghiệp vụ & kế toán) và bảng thời gian tới bản chạy được, trích nguyên bảng + dòng giới hạn từ opensilk-growth POSITIONING -->
<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — phần Dual Trust lên đầu README (mục "Dual Trust — giá trị khác biệt lớn nhất"); ở đây chỉ còn chỉ số thời gian -->

Muốn *build accounting software with AI* (xây phần mềm kế toán bằng AI), hay bất kỳ phần mềm doanh nghiệp nào, mà vẫn tin được sổ sách: xem [Dual Trust — giá trị khác biệt lớn nhất](#dual-trust--giá-trị-khác-biệt-lớn-nhất) ở đầu trang.

**Thời gian tới bản chạy được đầu tiên** của luồng chính:

| Loại phần mềm | Tự viết từ đầu (ước tính) | OpenSilk, chưa có skill (mục tiêu) | OpenSilk + skill (mục tiêu) |
| --- | --- | --- | --- |
| Kế toán doanh nghiệp | 4–8 tuần | 1–2 tuần | 1–3 ngày |
| Quản lý kho | 2–4 tuần | 3–5 ngày | 4–8 giờ |
| Cửa hàng cầm đồ | 3–5 tuần | khoảng 1 tuần | 1–2 ngày |
| Thời trang, quần áo | 3–6 tuần | khoảng 1 tuần | 1–2 ngày |
| CRM chăm sóc khách hàng | 2–4 tuần | 3–5 ngày | 4–8 giờ |
| Từ một file Excel | 1–2 tuần | 1–2 ngày | 1–2 giờ |
| Một tài liệu nghiệp vụ, ứng dụng đơn giản | 1–2 tuần | khoảng 1 ngày | 10 phút |

<sub>Mục tiêu cho bản chạy được đầu tiên của luồng chính. Chưa gồm đào tạo, nhập liệu ban đầu, kết nối ngân hàng / thuế / vận chuyển, kế toán rà soát, triển khai máy chủ. Chỉ số hiệu quả của canon (LDT-K04…K08): [docs/DUAL-TRUST.vi.md §5](docs/DUAL-TRUST.vi.md#5-chỉ-số-rút-ngắn-thời-gian). Phương pháp và các lượt chạy: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).</sub>

## Công nghệ và cách triển khai

- **Backend:** TypeScript, Node.js 22, Fastify 5, Zod.
- **Frontend:** React, Vite.
- **Database:** PostgreSQL 16; **Kysely + SQL migrations, không dùng Prisma** ([ADR-0007](docs/adr/ADR-0007-goi-chia-se-va-ha-tang.md)).
- **Kiểm thử:** Vitest trên PostgreSQL thật; bộ kiểm chuẩn [tests/conformance](tests/conformance/README.md).
- **Triển khai ban đầu:** Docker Compose; có thể tự host và tuỳ chọn hạ tầng theo quy mô.
- **Quan sát vận hành:** Prometheus / Grafana / Loki tuỳ chọn; Redis / NATS / Kong / Kubernetes không phải điều kiện bắt buộc cho bản cài cơ bản.

Dự án ưu tiên **Modular Monolith + Contracts + Adapters** trước, mở rộng từng phần khi có tải và nhu cầu thật ([ADR-0008](docs/adr/ADR-0008-cay-thu-muc-lean.md)). Chi tiết lựa chọn công nghệ: [cong-nghe.md](docs/cong-nghe.md).

## Cài đặt

### Cài nhanh 3 bước trên máy của bạn

Chỉ cần **Docker** (Docker Desktop trên Windows / macOS, Docker Engine trên Linux) và **Git** (Windows: chạy lệnh trong Git Bash). Không cần cài Node, PostgreSQL, Grafana hay Prometheus — tất cả chạy trong Docker.

```bash
# 1. Lấy mã nguồn
git clone https://github.com/hoanganh8389/open-ketoan.git && cd open-ketoan

# 2. Cài và chạy (tự tạo .env với khoá bí mật ngẫu nhiên, build, chờ sẵn sàng)
bash scripts/cai-nhanh.sh                  # chỉ ứng dụng kế toán
bash scripts/cai-nhanh.sh --giam-sat       # hoặc: kèm Prometheus + Grafana + Loki

# 3. Mở http://localhost:8088 — đơn vị demo · admin@ketoan.local · Admin@123 (đổi mật khẩu ngay)
```

Script [`scripts/cai-nhanh.sh`](scripts/cai-nhanh.sh) **không ghi đè** `.env` đã có, tự nhận Docker Desktop để dùng tệp ghép phù hợp, và in ra mọi địa chỉ + nơi lấy mật khẩu khi xong. Lần đầu build mất vài phút. Đây là cách cài cho **máy thử / máy cá nhân**; máy chủ thật xem [trien-khai.md](docs/trien-khai.md).

<details>
<summary>Tự chạy từng lệnh thay cho script</summary>

```bash
cp .env.example .env                       # đổi JWT_SECRET (≥ 32 ký tự ngẫu nhiên), mật khẩu quản trị
docker compose up -d --build               # db + migration + api + web
```

</details>

Nạp cấu hình ngành và dữ liệu mẫu **hư cấu** (cần Node ≥ 22.12):

```bash
BIZCITY_PASSWORD='Admin@123' node scripts/cai-preset.mjs thuong-mai-ban-le \
  --api http://localhost:8088 --tenant demo --email admin@ketoan.local
```

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:8088 | Giao diện (đơn vị `demo`, `admin@ketoan.local` / `Admin@123`, **đổi mật khẩu ngay**) |
| http://localhost:8088/api/docs | Tài liệu API (OpenAPI, sinh từ zod), thử trực tiếp |
| `/api/v1/system/health` · `/health/ready` | Sống · sẵn sàng (migration, trigger bảo vệ sổ, CSDL ghi được) |
| `/api/v1/system/diagnostics` | Tự chẩn đoán toàn vẹn sổ |
| `/api/v1/system/capabilities` | Năng lực Standard của bản đang chạy |
| `POST /mcp` | Công cụ MCP cho trợ lý AI ([kết nối](#kết-nối-api-và-trợ-lý-ai-với-bizcity)) |
| http://127.0.0.1:3000 · :9090 | Grafana · Prometheus (khi cài `--giam-sat`, [xem dưới](#giám-sát-vận-hành-prometheus--grafana--loki)) |

### Tài liệu cài đặt

| Việc | Tài liệu |
|---|---|
| Triển khai lên máy chủ (Ubuntu, aaPanel, Docker, HTTPS) | [trien-khai.md](docs/trien-khai.md) |
| Chuẩn một bản cài: biến môi trường, cổng, bí mật, sao lưu | [ops/DEPLOY.md](docs/ops/DEPLOY.md) |
| Cài nhanh theo ngành, dữ liệu mẫu | [presets/README.md](presets/README.md) · [bizcity_preset@1](docs/contracts/BIZCITY-PRESET-v1.md) |
| Bật giám sát Prometheus / Grafana / Loki | [infrastructure/monitoring](infrastructure/monitoring/README.md) |
| Cơ sở dữ liệu, migration | [db/README.md](db/README.md) · [RULE-DATABASE](docs/rules/RULE-DATABASE.md) |

## Trụ cột đã có để anh em yên tâm
<!-- [2026-12-07 11:58 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 5: trụ cột đã có, trạng thái lấy từ bảng "Lộ trình và trạng thái dự án" (30/10 và 20/11/2026), không nâng dự kiến thành đã có -->

Những phần dưới đây anh em không phải tự viết lại. Trạng thái: ✅ có · 🟡 một phần · ⬜ dự kiến. Chi tiết từng phase ở [Lộ trình và trạng thái dự án](#lộ-trình-và-trạng-thái-dự-án).

| Trụ cột | Trạng thái | Xem |
|---|---|---|
| Kernel sổ cái: sổ chỉ thêm, Nợ / Có cân, bất biến kiểm bằng test trên PostgreSQL thật | ✅ có | [RULE-LEDGER](docs/rules/RULE-LEDGER.md) · [RULE-KERNEL](docs/rules/RULE-KERNEL.md) |
| Chứng từ và một cửa nạp chứng từ (POS, app, API gửi sự việc, Kernel ghi sổ) | ✅ có | [bizcity_ledger_intake@1](docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md) · [API nhận chứng từ](docs/api/README.md) |
| Định khoản do kế toán giữ, chính sách có phiên bản | ✅ có định khoản · 🟡 Policy Registry ~85% (thiếu Rule Contract mua hàng) | [RULE-POSTING](docs/rules/RULE-POSTING.md) · [gói định khoản](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md) |
| Khoá kỳ, đóng kỳ | 🟡 khoá kỳ ở CSDL, bảng điều kiện khoá sổ; lõi giá vốn FIFO / đích danh còn dự kiến | [Kỳ kế toán](docs/huong-dan/ky-ke-toan.md) · [PHASE-032](docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/README.md) |
| Truy vết chứng từ → sổ, lịch sử chứng từ | 🟡 ~40% | [PHASE-029](docs/phases/PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/README.md) |
| Phân quyền, Role Editor, phạm vi chi nhánh | 🟡 ~85% | [PHASE-028](docs/phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/README.md) |
| Bộ kiểm chuẩn `selfcheck` (bảng điểm, ma trận tuân thủ) | ✅ chạy được · ngày 08/12/2026 trên `main` (6946286b): 71 đạt, 0 không đạt, 24 nợ cũ còn ghi sổ | [CONFORMANCE](docs/standard/CONFORMANCE.md) · [tests/conformance](tests/conformance/README.md) |
| CLI `bizcity` (kiểm chứng từ, kiểm luồng, giải thích mã lỗi) và skill cho AI | ✅ có | [CLI](docs/ops/CLI.md) · [skills/](skills/README.md) |
| Công cụ MCP cho trợ lý AI | 🟡 có công cụ đọc · một số công cụ ghi / đề xuất còn dự kiến | [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md) |
| Giám sát Prometheus / Grafana / Loki (9 dashboard, 14 cảnh báo) | ✅ có · SLO còn dự kiến | [bộ giám sát](infrastructure/monitoring/README.md) |
| Cài nhanh 3 bước, dữ liệu mẫu theo ngành | ✅ cài nhanh · 🟡 thiết lập nhanh ~80% | [scripts/cai-nhanh.sh](scripts/cai-nhanh.sh) · [PHASE-036](docs/phases/PHASE-036-THIET-LAP-NHANH-DU-LIEU-MAU/README.md) |
| Transactional outbox, domain event runtime | ⬜ dự kiến | [Event Contract](docs/contracts/BIZCITY-EVENT-v1.md) |

## Skill đi kèm và cách dùng
<!-- [2026-12-07 11:58 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 6: skill của repo + skill hệ sinh thái, mỗi skill "dùng khi…" và một câu lệnh / prompt mẫu -->

Skill giúp AI coding agent (Claude Code, Codex, Cursor, Copilot…) làm đúng ngay từ đầu, nên anh em đỡ tốn token sửa đi sửa lại. Cài skill kế toán của repo này vào dự án của anh em:

```bash
npx bizcity skills install --to ../app-cua-toi     # chưa npm install thì: node packages/cli/bin/bizcity.mjs skills install --to ../app-cua-toi
```

| Skill | Dùng khi… | Prompt / lệnh mẫu |
|---|---|---|
| [open-ketoan-standard](skills/open-ketoan-standard/SKILL.md) | luôn đọc trước khi nối bất kỳ app nào vào sổ | *"App kho của tôi đã đạt sáu chuẩn kế toán chưa?"* |
| [build-business-app-with-open-ketoan](skills/build-business-app-with-open-ketoan/SKILL.md) | xây CRM, MRP, kho vật tư, tài sản, bán online, ERP ghi sổ qua open-ketoan | *"Nối CRM của tôi vào open-ketoan để ghi công nợ khách hàng."* |
| [build-pos-with-open-ketoan](skills/build-pos-with-open-ketoan/SKILL.md) | POS tại quầy muốn đẩy đơn sang kế toán | *"Nối POS của tôi vào open-ketoan, làm tới lúc thấy bút toán trong sổ."* |
| [validate-accounting-event](skills/validate-accounting-event/SKILL.md) | kiểm một chứng từ trước khi nộp, hoặc khi bị từ chối | `npx bizcity event check build/don-1.json` |
| [check-accounting-flow](skills/check-accounting-flow/SKILL.md) | kiểm một mặt hàng liền mạch mua → kho → bán → giá vốn → lãi lỗ | *"Kiểm luồng mã hàng SP001 tháng 11 tới lãi gộp."* |
| [explain-accounting-error](skills/explain-accounting-error/SKILL.md) | API trả mã lỗi, không biết sửa sao | `npx bizcity explain PERIOD_LOCKED` |
| [business-specification](skills/business-specification/SKILL.md) | cần tài liệu nghiệp vụ: hiện trạng, quy trình, mockup, yêu cầu, nghiệm thu, ra PDF | *"Tạo tài liệu nghiệp vụ chi phí chờ phân bổ, bôi đỏ phần cần bổ sung."* |
| [tu-duy-nguoc](skills/tu-duy-nguoc/SKILL.md) | làm hay sửa màn có Thêm, Sửa, Xoá, Lưu, Ghi sổ, Duyệt | *"Màn phiếu nhập này đã đủ tình huống lỗi chưa?"* |

Danh sách đủ mười skill và bảng sáu chuẩn: [skills/README.md](skills/README.md).

Skill của hệ sinh thái OpenSilk, dùng cùng open-ketoan khi anh em dựng app mới:

| Skill | Dùng khi… | Cài và prompt mẫu |
|---|---|---|
| [Clone Everything](https://github.com/hoanganh8389/clone-everything) | có một tài liệu nghiệp vụ, muốn ra một ứng dụng chạy được | `npx skills add hoanganh8389/clone-everything` rồi *"Dựng app từ tài liệu nghiep-vu.md này."* |
| [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) | đang quản lý bằng một file Excel, muốn thành app | `npx skills add hoanganh8389/excel-to-anything` rồi *"Biến ban-hang.xlsx thành app bán hàng."* |
| [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) | đang thuê một phần mềm, muốn dựng lại bản của mình từ ảnh chụp màn hình | `npx skills add hoanganh8389/screenshot-to-anything` rồi *"Dựng lại phần mềm này từ các ảnh trong thư mục chup/."* |
| [OpenSilk Skills](https://github.com/hoanganh8389/opensilk-skills) | bắt đầu một app doanh nghiệp mới trên OpenSilk, chưa biết chọn skill nào | `npx skills add hoanganh8389/opensilk-skills --skill opensilk-start` |

## Các repo liên quan
<!-- [2026-12-07 11:58 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 7: bảng tay (hồ sơ open-ketoan chưa có khối ecosystem tự sinh), chỉ repo công khai -->

| Repo | Vai trò |
|---|---|
| [open-silk](https://github.com/hoanganh8389/open-silk) | Lõi kỹ thuật `@bizcity/*`: chạy, phân quyền, dữ liệu gốc, chứng từ, đồng bộ (trục Technical Trust) |
| [open-cake](https://github.com/hoanganh8389/open-cake) | Khung khách hàng (CRM web) |
| [open-kiot](https://github.com/hoanganh8389/open-kiot) | POS bán lẻ cho chuỗi cửa hàng |
| [clone-everything](https://github.com/hoanganh8389/clone-everything) · [excel-to-anything](https://github.com/hoanganh8389/excel-to-anything) · [screenshot-to-anything](https://github.com/hoanganh8389/screenshot-to-anything) | Tài liệu nghiệp vụ, file Excel, ảnh chụp màn hình → ứng dụng |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | Danh mục Agent Skills và plugin cho Claude Code |
| [vibe-to-production](https://github.com/hoanganh8389/vibe-to-production) | Ứng dụng làm cùng AI → bằng chứng sẵn sàng đưa vào sử dụng |
| [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | Bằng chứng: benchmark token và chi phí tái lập được |
| [opensilk-growth](https://github.com/hoanganh8389/opensilk-growth) | Tuyên bố giá trị, từ khoá, chuẩn README |

## Giám sát vận hành: Prometheus · Grafana · Loki

<!-- [2026-11-01 03:01 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi: sáu lớp bảo đảm, span chỉ ở khớp nối Platform + cổng Kernel, thuộc tính theo danh sách cho phép, Tempo -->
<!-- [2026-11-01 04:13 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi (PHASE-018 W5): span ở khớp nối Platform + cổng Kernel, lọc thuộc tính, traceparent qua outbox -->
**Sáu lớp bảo đảm** của Bizcity Core ([ADR-0010](docs/adr/ADR-0010-opentelemetry-tu-loi.md)). Chỉ hai lớp đầu quyết định và lưu sự thật; bốn lớp sau chỉ quan sát, tắt hay hỏng cũng không ảnh hưởng sổ.

| Lớp | Bảo đảm |
|---|---|
| 1. **Accounting Kernel** | ghi sổ đúng |
| 2. **PostgreSQL + Audit Ledger** | lưu bằng chứng nghiệp vụ |
| 3. **OpenTelemetry** | theo dõi hành trình thực thi: yêu cầu đi qua module, action, Kernel, CSDL, sự kiện nào |
| 4. **Prometheus** | đo sức khoẻ và hiệu năng |
| 5. **Grafana + Tempo + Loki** | quan sát, điều tra lỗi |
| 6. **Alertmanager** | thông báo khi có bất thường |

Khi cộng đồng viết module VAT, công nợ, CRM, kho hay agent AI trên cùng Core, mỗi span đã mang sẵn tên module (`bizcity.module`). Một module lỗi thì hệ thống chỉ ra được **module nào, bước nào, ảnh hưởng tới luồng nào**, mà không cần sửa Accounting Kernel. Module không viết mã truy vết: span có sẵn ở HTTP, MCP, action, cổng Kernel, CSDL, sự kiện; chi tiết thêm thì dùng `ctx.trace.step(...)`. Thiết kế: [kiến trúc §7–§8](docs/architecture/README.md) · danh sách span và cách tra: [OBSERVABILITY §1.1](docs/ops/OBSERVABILITY.md).

Bộ giám sát **đi kèm trong repo, chạy bằng Docker, không phải cài riêng** và **không bắt buộc**: không bật thì phần mềm kế toán vẫn chạy bình thường. Bật bằng `bash scripts/cai-nhanh.sh --giam-sat`, hoặc ghép tệp compose:

```bash
# .env cần GRAFANA_ADMIN_PASSWORD (bắt buộc — thiếu thì docker compose dừng và báo)
docker compose -f docker-compose.yml -f infrastructure/monitoring/docker-compose.monitoring.yml up -d
# Docker Desktop (Windows / macOS): ghép thêm  -f infrastructure/monitoring/docker-compose.desktop.yml
```

| Thành phần | Việc | Địa chỉ |
|---|---|---|
| **Prometheus** | thu số đo `bizcity_*` từ `GET /metrics` của API, PostgreSQL, máy chủ, container; tính 14 luật cảnh báo | http://127.0.0.1:9090 |
| **Grafana** | 9 bảng điều khiển tự nạp (thư mục **Bizcity**), đăng nhập `admin` + `GRAFANA_ADMIN_PASSWORD` | http://127.0.0.1:3000 |
| **Loki + Promtail** | nhật ký JSON của API, tra theo mã yêu cầu `reqId` / mã lỗi | qua Grafana (bảng 06) |
| **Tempo + OTel Collector** | trace OpenTelemetry: một yêu cầu đi qua module, action, Kernel, CSDL, sự kiện nào; giữ mọi trace lỗi / chậm + 10% còn lại, 7 ngày | qua Grafana (Explore → Tempo) |
| **Alertmanager** | gom, lọc trùng, gửi cảnh báo (webhook, email…) — mặc định không gửi đi đâu | http://127.0.0.1:9093 |
| postgres-exporter · node-exporter · cAdvisor | số đo CSDL, máy chủ, container | — |

**Giám sát trả lời được gì:** dịch vụ có khoẻ không (01 Tổng quan, 02 API, 03 CSDL) · ghi sổ có trễ / lỗi không, tách **từ chối đúng luật** (kỳ khoá, không cân, thiếu cấu hình) khỏi **lỗi kỹ thuật** (04, 09 Toàn vẹn sổ) · sự kiện có dồn / chết không (07 Đường sự kiện) · lần đối soát sổ gần nhất là khi nào (09) · tải phân bố theo đơn vị mà không lộ đơn vị nào (08). Cảnh báo `LedgerIntegrityError`, `PostingBacklog`, `OutboxDeadLetter`, `ReconciliationStale`… kèm [sổ tay xử lý](docs/ops/RUNBOOK-CANH-BAO.md).

**Nguyên tắc:** giám sát **chỉ quan sát** — Prometheus không phải nguồn sự thật kế toán, cảnh báo không bao giờ tự sửa sổ; số đo không có nhãn đơn vị / chứng từ / người dùng; `/metrics`, Grafana, Prometheus chỉ mở trong máy (`127.0.0.1`), ra ngoài phải qua proxy có HTTPS + đăng nhập. Chi tiết: [infrastructure/monitoring](infrastructure/monitoring/README.md) · [OBSERVABILITY](docs/ops/OBSERVABILITY.md) · [PHASE-018](docs/phases/PHASE-018-GIAM-SAT-VAN-HANH/README.md).

## Kết nối API và trợ lý AI với Bizcity

Doanh nghiệp có thể nối phần mềm của mình và trợ lý AI vào open-ketoan để **ghi nhận sổ sách** (gửi chứng từ, lập phiếu nháp từ mô tả) và **đọc báo cáo kế toán, quản trị** (cân đối phát sinh, kết quả kinh doanh, công nợ, tiền) — dữ liệu vẫn nằm trong PostgreSQL của doanh nghiệp.

### Bước 1 — Tạo khoá API

Đăng nhập bằng tài khoản quản trị → **Hệ thống → Khoá API (HT02)** → *Tạo khoá API*, chọn quyền (`reports:read` để đọc báo cáo; `documents:write` để gửi chứng từ). Khoá dạng `kt_…` **chỉ hiện một lần** — lưu vào kho bí mật của bạn. Mỗi khoá gắn với một đơn vị; thu hồi bất cứ lúc nào ở cùng màn.

### Bước 2 — Chọn cách kết nối

| Cách | Dùng khi | Gọi | Trạng thái |
|---|---|---|---|
| **REST API** | POS, WooCommerce / WordPress, ERP, app riêng **gửi chứng từ** bán, mua, thu, chi, chuyển kho | `POST /api/v1/documents` với header `X-Api-Key` — [API tích hợp](docs/api-tich-hop.md), [JSON mẫu](docs/api/README.md), thử tại `/api/docs` | có |
| **MCP** (Model Context Protocol) | **Trợ lý AI** — Claude, ChatGPT, agent tự viết — hỏi báo cáo, lập phiếu nháp bằng lời | `POST /mcp` (JSON-RPC 2.0) với `X-Api-Key` hoặc phiên đăng nhập — [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md) | có — 17 công cụ |
| **Bizcity Cell** | trợ lý kế toán qua **Zalo / web chat** do bizcity.vn vận hành (AI, OCR hoá đơn), một khoá 1API `biz-…` | Cell gọi ngược MCP của Core — [CELL-CONNECT](docs/standard/CELL-CONNECT.md), [CELL-MCP](docs/standard/CELL-MCP.md) | **đang phát triển** ([PHASE-015](docs/phases/PHASE-015-CELL-WORDPRESS/README.md)) |

Ví dụ trợ lý AI đọc bảng cân đối số phát sinh tháng 10 qua MCP:

```bash
curl -s https://<máy-chủ>/mcp -H "X-Api-Key: kt_…" -H "Content-Type: application/json" -d '{
  "jsonrpc": "2.0", "id": 1, "method": "tools/call",
  "params": { "name": "accounting.report.trial_balance", "arguments": { "from": "2026-10-01", "to": "2026-10-31" } } }'
# "method": "tools/list" → danh sách công cụ đúng với bản đang chạy và quyền của khoá
```

**Công cụ MCP hiện có (bản 2026-11-01):**

| Nhóm | Công cụ |
|---|---|
| **Đọc báo cáo, số dư** | `accounting.report.trial_balance` (cân đối phát sinh) · `accounting.report.income_statement` (kết quả kinh doanh B02) · `accounting.balance.get` (số dư tài khoản tại một ngày) · `accounting.cash.balances` (tiền mặt, ngân hàng) · `accounting.debts.partner_balances` (công nợ theo đối tượng) |
| **Tra cứu, giải thích** | `accounting.posting.reason_suggest` (gợi ý lý do định khoản từ câu mô tả) · `accounting.policy.list` · `core.template.list` · `core.evidence.get` (kiểm biên nhận) |
| **Đề xuất ghi — luôn chờ duyệt** | `accounting.document.create_draft` (chứng từ nháp) · `accounting.journal.post` (phiếu kế toán nháp) · `accounting.entry.reverse` (đề xuất huỷ) · `quy.payment_request.create` / `.update` (yêu cầu thanh toán; `.list` / `.get` để đọc) |

**Luật an toàn khi cho AI ghi sổ:** công cụ ghi trả **bút toán xem trước** + `confirm_token`, người dùng xác nhận thì mới lập phiếu, và phiếu luôn ở trạng thái **chờ kế toán duyệt** tại màn ACC14. AI **không** tự duyệt, không vượt khoá kỳ, không đổi cấu hình, không ghi thẳng sổ cái. Mọi lần gọi ghi có bằng chứng (`audit_logs`, chuỗi băm) và quyền theo khoá — AI chỉ làm được những gì khoá cho phép.

### POS của bạn ghi sổ trong 4 bước (không cần biết kế toán)

```bash
bash scripts/cai-nhanh.sh                                          # ① chạy open-ketoan
export BIZCITY_SERVER=http://localhost:8088 BIZCITY_API_KEY=...    # ② khoá màn Khoá API (HT02)
node examples/pos-mini/pos-mini.mjs examples/pos-mini/don-mau.json --out build/don-1.json
npx bizcity event check build/don-1.json                           # ③ thấy bút toán Kernel dựng từ một đơn bán
npx bizcity event check build/don-1.json --submit                  # ④ vào sổ
```

Dùng AI coding agent? `npx bizcity skills install --to <dự án của bạn>` cài ba skill kế toán ([skills/](skills/README.md)): AI đọc hợp đồng, viết code tích hợp, chạy lệnh kiểm, và không tự đoán tài khoản hay luật thuế.

## Sử dụng

| Bạn là | Đọc |
|---|---|
| **Kế toán, người dùng mới** | [Bắt đầu sử dụng](docs/huong-dan/00-bat-dau.md): thứ tự thiết lập lần đầu, các màn làm việc chính |
| Kế toán trưởng, quản trị, thủ kho… | [Đào tạo theo vai trò](docs/huong-dan/dao-tao-theo-vai-tro.md) · hướng dẫn từng màn ở [docs/huong-dan/](docs/huong-dan/00-bat-dau.md) (mỗi màn có nút **Hướng dẫn** trong giao diện) |
| Cần biết chức năng dựa trên văn bản pháp luật nào | [Căn cứ pháp lý](docs/can-cu/00-cach-dung.md) |
| Câu hỏi thường gặp | [Hỏi đáp](docs/tro-ly/hoi-dap.md) |
| **Hệ thống bán hàng / POS / WordPress** gửi chứng từ sang | [API tích hợp](docs/api-tich-hop.md) · [API nhận chứng từ, kèm JSON mẫu](docs/api/README.md) · [Cổng kết nối](docs/cong-ket-noi.md) · [bizcity_ledger_intake@1](docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md) |
| **Kết nối trợ lý AI** (Claude, ChatGPT, Cell) | [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md) · [Cell MCP](docs/standard/CELL-MCP.md) |
| Đọc mã lỗi API trả về | [bizcity_errors@1](docs/contracts/BIZCITY-ERRORS-v1.md) |

## Phát triển và viết module

### Chạy máy dev

```bash
npm install                                # Node ≥ 22.12
cp .env.example .env
docker compose up -d db                    # PostgreSQL (127.0.0.1:5434)
npm run db:seed                            # migration + dữ liệu khởi tạo
npm run dev                                # API :4100 + giao diện :4180
```

Chạy theo phân hệ, chỉ chạy giao diện, lộ trình đọc 4 ngày cho người mới: [phat-trien.md](docs/phat-trien.md). Chưa học kế toán: đọc [Kế toán cho lập trình viên](docs/nghiep-vu/01-ke-toan-cho-lap-trinh-vien.md) trước.

### Viết module mới (người hoặc AI)

Module **không sửa Kernel, không sửa module khác**. Làm theo thứ tự:

1. **[Bizcity Framework Standard v1](docs/standard/README.md)**: 7 hợp đồng, bảng năng lực Core, luật `STD-*`.
2. **[Ca mẫu Hợp đồng](docs/standard/GOLDEN-CASE-HOP-DONG.md)**: một module đầy đủ từ manifest tới test; [manifest mẫu](docs/standard/examples/hop-dong.bizcity.module.json).
3. **Viết `bizcity.module.json` trước**, kiểm theo [schema](docs/contracts/BIZCITY-MODULE-v1.schema.json). Năng lực Core đang có: [bizcity-standard.json](docs/standard/bizcity-standard.json) (năng lực `planned` chưa dùng được).
4. Thao tác ghi viết bằng `defineAction` ([bizcity_action@1](docs/contracts/BIZCITY-ACTION-v1.md)); tiền vào sổ qua `ctx.ledger.submit` với `docType` + `reasonCode`, **không** viết số tài khoản ([gói định khoản](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md) §7). Khách hàng, mặt hàng, chi nhánh dùng [danh mục chuẩn](docs/contracts/BIZCITY-MASTER-DATA-v1.md).
5. Thiếu năng lực Core thì **dừng phần đó** và đề xuất theo [VERSIONING §5](docs/standard/VERSIONING.md), không tự vá Core.
6. **Tự kiểm:** `node tests/conformance/selfcheck.mjs --module <thư mục module>` phải ĐẠT ([CONFORMANCE](docs/standard/CONFORMANCE.md)).

| Muốn làm | Tài liệu |
|---|---|
| Ba cách mở rộng (module, add-in, kết nối ngoài): chọn cách nào | [framework/03-MO-RONG.md](docs/framework/03-MO-RONG.md) |
| Add-in nhỏ: báo cáo riêng, xuất số liệu | [add-in.md](docs/add-in.md) |
| Gói định khoản theo ngành (cho kế toán) | [bizcity_posting_template@1](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md) · [gói mẫu TT99 thương mại](docs/standard/examples/vn-tt99-thuong-mai.posting-pack.json) |
| API của `@bizcity/module-sdk` (bản nháp) | [packages/module-sdk/API.md](https://github.com/hoanganh8389/open-silk/tree/release/0.7/packages/module-sdk) |
| Ranh giới module, chiều import giữa các lớp | [RULE-MODULE-BOUNDARY](docs/rules/RULE-MODULE-BOUNDARY.md) |
| Đặt tên bảng, sự kiện, quyền, khoá cấu hình | [04-DAT-TEN-BIZCITY](docs/framework/04-DAT-TEN-BIZCITY.md) · [settings registry](docs/contracts/bizcity-settings.registry.json) |
| Cây thư mục đích sau khi tách gói | [TARGET-LAYOUT](docs/standard/TARGET-LAYOUT.md) |
| Dùng agent AI (Claude Code, Copilot, Cursor…) | [AGENTS.md](AGENTS.md): agent đọc tệp này đầu tiên |

### Kiểm trước khi mở PR

```bash
node tests/conformance/selfcheck.mjs       # bộ kiểm chuẩn + bảng điểm + ma trận tuân thủ (không cần npm install)
bash scripts/kiem-chuan.sh                 # ranh giới
npm run typecheck
npm test                                   # PostgreSQL thật, CSDL riêng ketoan_test (tự tạo; không chạy vào CSDL của bản cài); sau mỗi tệp tự kiểm bất biến sổ
```

## Vận hành

| Việc | Tài liệu |
|---|---|
| Log, trace, số đo `/metrics`, cảnh báo | [OBSERVABILITY](docs/ops/OBSERVABILITY.md) · [bộ giám sát](infrastructure/monitoring/README.md) |
| Xử lý từng cảnh báo (an toàn, không sửa sổ tay) | [RUNBOOK-CANH-BAO](docs/ops/RUNBOOK-CANH-BAO.md) |
| Tự chẩn đoán, khối bằng chứng khi báo lỗi | [DIAGNOSTICS](docs/ops/DIAGNOSTICS.md) |
| Sao lưu, thử khôi phục, PITR | [RULE-INFRASTRUCTURE](docs/rules/RULE-INFRASTRUCTURE.md) (R-BAK) · `scripts/kiem-khoi-phuc.sh` |
| Nâng cấp phiên bản, kiểm migration trên CSDL nâng cấp | [RELEASE](docs/ops/RELEASE.md) · `scripts/kiem-nang-cap.sh` |
| CI / CD | [CI-CD](docs/ops/CI-CD.md) |
| Dòng lệnh | [CLI](docs/ops/CLI.md) |
| Bảo mật, báo lỗ hổng | [SECURITY.md](SECURITY.md) · [RULE-SECURITY](docs/rules/RULE-SECURITY.md) |


## Ai có thể tham gia?

Chúng tôi chào đón developer TypeScript / PostgreSQL, kế toán viên, chuyên gia thuế, người làm POS / ERP / CRM, giảng viên và những người dùng AI để xây dựng ứng dụng doanh nghiệp.

Các đóng góp có giá trị bao gồm: kiểm thử nghiệp vụ thật; viết hoặc phản biện Domain Contract; phát triển module theo SDK; xây connectors; kiểm tra bảo mật, tenant isolation, backup và migration; viết hướng dẫn, ví dụ và bộ dữ liệu thử **không chứa thông tin thật của khách hàng**.

Quy tắc chung: **module tự do sáng tạo trong ranh giới của mình; Accounting Core chỉ thay đổi theo quy trình review, test và ADR được CANON quy định.** Quy trình PR, mức thay đổi Kernel và người duyệt: [CONTRIBUTING.md](CONTRIBUTING.md). Việc đang chờ người nhận: checklist G1–G3 ở [Bản công bố kiến trúc §6](docs/CONG-BO-KIEN-TRUC.md), nhận việc bằng [mẫu issue](.github/ISSUE_TEMPLATE/nhan-viec.yml). Báo lỗi: [mẫu báo lỗi](.github/ISSUE_TEMPLATE/bao-loi.yml).

## Lộ trình và trạng thái dự án
<!-- [2026-12-08 05:44 PM Johnny Chu - Chu Hoàng Anh] README-STANDARD — chủ 2026-12-08: lộ trình gọn thành "đã chạy / dự kiến", bỏ % từng phase và ghi chú nội bộ -->

**Đã chạy hôm nay:**

- Kernel sổ cái, chứng từ, định khoản trên PostgreSQL, với bất biến được kiểm thử tự động.
- HTTP API, đăng nhập JWT, báo cáo kế toán cơ bản.
- Domain Contract và Compliance Contract.
- Phân quyền theo đơn vị, bộ tính quyền, Role Editor, phạm vi chi nhánh.
- Policy Registry: chính sách có phiên bản, kiểm ngay ở cửa nạp.
- Lịch sử chứng từ, khoá kỳ ở cơ sở dữ liệu, 23 điều kiện khoá sổ.
- Công cụ MCP đọc số dư, tra cứu chứng từ.
- Giám sát Prometheus / Grafana / Loki: 9 dashboard, 14 cảnh báo.
- Thiết lập nhanh dữ liệu mẫu, sao lưu và khôi phục thử.
- CLI `bizcity` và bộ skill cho dev.

**Dự kiến tiếp theo:**

- Module SDK và các hợp đồng Action / Document / Data / Extension.
- Công cụ MCP lập nháp và đề xuất nghiệp vụ.
- Transactional outbox và domain event runtime.
- Giá vốn theo lớp (FIFO, đích danh).
- Combo, phân kho, khuyến mại.
- RLS, PITR cho multi-tenant.
- Kết nối một chạm với Bizcity Cell (Zalo, web chat).

Tiến độ chi tiết từng phase: [PHASES](docs/standard/PHASES.md) (máy đọc: `docs/standard/roadmap.json`) và [docs/phases/](docs/phases/README.md). Thay đổi theo phiên bản: [CHANGELOG.md](CHANGELOG.md).

## Bắt đầu từ đâu?

1. Đọc [Bản công bố kiến trúc](docs/CONG-BO-KIEN-TRUC.md) để hiểu các lớp và ranh giới.
2. Đọc [CANON](docs/00-CANON.md) để nắm những điều không được phá vỡ.
3. Đọc [Domain Contract](docs/contracts/BIZCITY-DOMAIN-v1.md) và [Event Contract](docs/contracts/BIZCITY-EVENT-v1.md) trước khi viết module chạm tới sổ kế toán.
4. Chạy môi trường thử nghiệm theo [Cài đặt](#cài-đặt) hoặc [máy dev](docs/phat-trien.md), rồi chạy bộ test.
5. Gửi issue / PR theo [quy trình đóng góp](CONTRIBUTING.md), kèm test và bằng chứng cho thay đổi nghiệp vụ.

<!-- opensilk:faq:start -->
## Câu hỏi thường gặp

### OpenSilk là gì?

OpenSilk là framework TypeScript mã nguồn mở để AI xây phần mềm doanh nghiệp liên thông kế toán. Anh em dùng lại nền móng, năng lực và tri thức nghiệp vụ đã có, agent tìm chúng qua Open Neuralese (chuẩn bản nháp), rồi kiểm chứng kết quả theo đúng phạm vi.

### Đây có phải ERP hay phần mềm kế toán không?

Không. OpenSilk là nền móng để anh em xây ứng dụng của chính mình. Việc ghi sổ thuộc Open-Kế Toán, một lõi riêng. Ứng dụng chạy độc lập hoặc kết nối qua hợp đồng.

### Ứng dụng nào cũng phải ghi sổ à?

Không. Chỉ nghiệp vụ có ảnh hưởng tài chính mới đi vào kế toán. CRM hay phê duyệt nêu rõ lúc nào phát sinh; công cụ không liên quan tài chính thì không cần sổ.

### Làm được phần mềm gì?

Cửa hàng và POS, bán hàng, mua hàng, kho và giá vốn, công nợ, CRM, phê duyệt, lương, tài sản: phần mềm mà số liệu cuối cùng vào sổ. Đăng nhập, phân quyền, tách dữ liệu theo công ty, dữ liệu gốc, chứng từ và đồng bộ đã có sẵn.

### Có thay Supabase không?

Không nhất thiết. Supabase là nền tảng backend phổ thông; OpenSilk tập trung vào nền móng nghiệp vụ và luồng liên thông kế toán. Chọn theo độ phù hợp. OpenSilk chưa công bố kết quả so sánh và chưa có adapter Supabase.

### Khác gì Odoo hay ERPNext?

Odoo và ERPNext là sản phẩm ERP hoàn chỉnh viết bằng Python: cài về rồi cấu hình, mở rộng bên trong nền tảng của chúng. OpenSilk là nền móng TypeScript để anh em cùng AI xây ứng dụng của chính mình; mã của ứng dụng là của anh em.

### Tiết kiệm được bao nhiêu token?

Chưa công bố kết quả Less Rebuilding, Less Rewriting hay Less Rediscovery. Cách đo và mọi lượt chạy nằm ở opensilk-benchmarks; một bài chỉ có kết quả khi mỗi nhánh đủ 5 lượt đạt.

### Business Silk là gì?

Một năng lực nghiệp vụ được ghi lại một lần: ý định, quy tắc, ngoại lệ và liên kết tới nguồn, test chống lưng. Nó là tri thức, không phải runtime, và chỉ chia sẻ khi chủ sở hữu đồng ý.

### Open Neuralese là gì?

Open Neuralese là chuẩn ngữ nghĩa mở của chúng tôi, giúp agent AI tìm, hiểu, dùng lại, kiểm chứng và phát triển tri thức, năng lực nghiệp vụ. Hiện là bản nháp (open_neuralese@1, 0.1.0-draft): phép chiếu tất định, có phiên bản, từ Business Silk, function và hợp đồng sang bản ghi có cấu trúc, mang định danh, nguồn gốc, phiên bản, trạng thái tin cậy và ngân sách token. Các loại tài sản còn lại đang ở kế hoạch. Đây không phải giao tiếp tiềm ẩn giữa các mô hình, cũng không phải một chuẩn quốc tế đã được công nhận.

### Có làm được kế toán Việt Nam không?

Có đường đi qua Open-Kế Toán, lõi kế toán Việt Nam mã nguồn mở (TT99) với sổ kép. Hãy kiểm phạm vi đã kiểm chứng của từng luồng trước khi dựa vào.

### Dùng được với trợ lý AI nào?

Claude Code, Cursor, Codex và Gemini CLI, qua bộ OpenSilk Agent Skills. AgentLess Skill dùng được cả khi không dùng OpenSilk và chọn đường ngắn nhất mà an toàn.

### Giá bao nhiêu, giấy phép gì?

Các thành phần mã nguồn mở theo GPL-2.0-or-later, không thu phí bản quyền. Hạ tầng, lượt AI, triển khai và hỗ trợ có thể phát sinh chi phí.
<!-- opensilk:faq:end -->

<!-- opensilk:scoreboard:start -->
## Tầm nhìn và bảng chỉ số cho ứng dụng doanh nghiệp do AI xây dựng

**Tầm nhìn:** Bất kỳ ai cũng có thể dùng AI để tự xây dựng và sở hữu phần mềm tin cậy.

**Sứ mệnh:** Dân chủ hoá quyền làm chủ công nghệ, dữ liệu và nghiệp vụ, để con người và AI xây, dùng, thay thế và nâng cấp ứng dụng độc lập như một hệ thống xuyên suốt, tin cậy, tự chủ.

**North Star:** Thời gian và chi phí để biến một ý định nghiệp vụ thành kết quả đúng, an toàn, kiểm chứng được và duy trì được, không phải số dòng code sinh ra.

| Chỉ số North Star | Mục tiêu D90 | Mục tiêu D365 |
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

<sub>Mục tiêu D90 và D365. Trạng thái sống, bằng chứng và cả 59 chỉ số: [Bảng chỉ số áp dụng OpenSilk](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.vi.md) · chiến lược: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

## Giấy phép và trách nhiệm

Mã nguồn và tài liệu trong repository được cấp phép **GNU GPL phiên bản 2 hoặc mới hơn (GPL-2.0-or-later)**, cùng giấy phép với `bizcity-twin-ai`. Bản quyền © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. <!-- [2026-12-08 07:59 PM Johnny Chu - Chu Hoàng Anh] GEO-2 — LICENSE giữ đúng văn bản GPL-2.0 để GitHub nhận diện; phạm vi, tác giả, nhãn hiệu chuyển sang NOTICE -->
Toàn văn: **[LICENSE](LICENSE)**. Phạm vi, ghi nhận tác giả và nhãn hiệu: **[NOTICE](NOTICE)**.

- Bạn được dùng, sửa, phân phối lại, kể cả cho mục đích thương mại, theo điều khoản GPL. Khi **phân phối** bản sửa đổi, bạn phải phân phối kèm mã nguồn theo cùng giấy phép và giữ nguyên ghi nhận tác giả.
- Dịch vụ Bizcity Cell chạy tại bizcity.vn và các module thương mại phân phối riêng **không** thuộc phạm vi giấy phép này ([NOTICE](NOTICE), mục *Note on scope*).
- GPL **không** cấp quyền nhãn hiệu. Tên và logo BizCity, Bizcity Core, Bizcity Cell: xem **[TRADEMARK.md](TRADEMARK.md)**. Định danh kỹ thuật như `bizcity.module.json`, `bizcity_*@N` được dùng tự do để tương thích.
- Phần mềm được cung cấp **không kèm bảo đảm**. Người triển khai tự chịu trách nhiệm đối chiếu chế độ kế toán, thuế và kiểm tra trước khi dùng cho sổ sách thật.

**open-ketoan là tên dự án. Bizcity là đơn vị khởi xướng và phát triển hệ sinh thái xung quanh dự án.** Kiến trúc do **Johnny Chu – Chu Hoàng Anh** thiết kế; tuyên bố tối thượng, bảy nguyên tắc kiến trúc và quy trình quản trị được ghi trong [Bản công bố kiến trúc](docs/CONG-BO-KIEN-TRUC.md):

> *Cộng đồng được tự do phát triển module, nhưng không được tự do thay đổi sự thật kế toán.*

---

### Tuyên ngôn open-ketoan

**Chúng tôi tin rằng doanh nghiệp Việt Nam cần có quyền sở hữu dữ liệu, quyền lựa chọn công nghệ và khả năng tự xây dựng phần mềm phù hợp với mình.**

**Chúng tôi mở đường cho cộng đồng sáng tạo ở phía trên, bằng cách giữ cho sổ cái ở phía dưới luôn nhất quán, minh bạch và có thể kiểm toán.**

*Không phải ai cũng cần tự viết phần mềm kế toán. Nhưng ai cũng nên có quyền xây dựng hệ thống của mình trên một lõi kế toán đáng tin cậy.*

<!-- bizcity:silk-value:start -->
## Nghiệp vụ và Silk Thread

Tri thức nghiệp vụ của repo được lập chỉ mục theo Silk ID: quy tắc, mã, test, bằng chứng.

| Chỉ số | Số |
|---|---:|
| Silk ID đã lập chỉ mục | 25 |
| Đã hiện thực (khai theo nguồn) | 6 |
| Hiện thực một phần | 17 |
| Mới có đặc tả | 2 |
| Có báo cáo kiểm thử (tài liệu ghi) | 8 |
| Kiểm chứng bằng run_id | 1 |
| Đã nghiệm thu | 0 |
| Đã giải quyết (kiểm chứng + nghiệm thu) | 0 |

| Silk ID | Nghiệp vụ | Mã | Kiểm | Nghiệm thu |
|---|---|---|---|---|
| [accounting.debt-reconciliation](docs/silk/accounting.debt-reconciliation.silk.md) | Đối trừ, đối chiếu và khớp công nợ | implemented | none | not-recorded |
| [accounting.document-adjustment](docs/silk/accounting.document-adjustment.silk.md) | Điều chỉnh và huỷ chứng từ đã ghi sổ (DIEUCHINH) | partial | none | not-recorded |
| [accounting.internal-unit-boundary](docs/silk/accounting.internal-unit-boundary.silk.md) | Ranh giới đơn vị công nợ nội bộ | partial | reported | not-recorded |
| [accounting.posting-traceability](docs/silk/accounting.posting-traceability.silk.md) | Hạch toán một cửa và truy vết chứng từ | partial | reported | not-recorded |
| [accounting.shared-cost-allocation](docs/silk/accounting.shared-cost-allocation.silk.md) | Phân bổ chi phí chung xuống shop (ACC11) | partial | none | not-recorded |
| [cash.internal-transfer](docs/silk/cash.internal-transfer.silk.md) | Chuyển tiền giữa chi nhánh, xác nhận nhận tiền, thu hộ và trả hộ | partial | reported | not-recorded |
| [catalog.combo-identity](docs/silk/catalog.combo-identity.silk.md) | Định danh combo và quà tặng | spec-only | none | not-recorded |
| [catalog.item-identity](docs/silk/catalog.item-identity.silk.md) | Định danh mặt hàng | partial | none | not-recorded |
| [hr.payroll](docs/silk/hr.payroll.silk.md) | Tính, duyệt, chi lương và nộp các khoản trích theo lương | partial | run | pending |
| [inventory.fefo-picking](docs/silk/inventory.fefo-picking.silk.md) | Chọn lô hết hạn trước (FEFO) | partial | none | not-recorded |
| [inventory.fifo-costing](docs/silk/inventory.fifo-costing.silk.md) | Giá vốn FIFO | spec-only | none | not-recorded |
| [inventory.fifo-picking](docs/silk/inventory.fifo-picking.silk.md) | Chọn lô nhập trước (FIFO) | partial | none | not-recorded |
| [inventory.opening-stock-import](docs/silk/inventory.opening-stock-import.silk.md) | Nhập tồn khởi đầu từ tệp tồn bán lẻ một lần, giữ mã nguồn | implemented | reported | not-recorded |
| [inventory.replenishment-transfer](docs/silk/inventory.replenishment-transfer.silk.md) | Phân tích chuyển kho theo tồn max (KHO13) | partial | none | not-recorded |
| [inventory.short-receipt-return](docs/silk/inventory.short-receipt-return.silk.md) | Nhận thiếu nhiều lần, trả hàng đã nhận và biên bản chênh lệch | implemented | reported | pending |
| [inventory.stock-transfer](docs/silk/inventory.stock-transfer.silk.md) | Chuyển kho (KHO01) | partial | reported | pending |
| [inventory.transfer-request](docs/silk/inventory.transfer-request.silk.md) | Đề nghị điều chuyển hàng hoá (KHO04) | implemented | reported | mixed |
| [loyalty.sale-doc-points](docs/silk/loyalty.sale-doc-points.silk.md) | Điểm thành viên trên phiếu bán BH10 / phiếu trả BH11 (NT-BH-130) | partial | none | not-recorded |
| [pricing.fixed-selling-price](docs/silk/pricing.fixed-selling-price.silk.md) | Giá bán cố định theo giá mua NCC hoặc giá vốn và tỷ lệ lãi (TU-DONG) | partial | none | pending |
| [purchasing.purchase-policy](docs/silk/purchasing.purchase-policy.silk.md) | Chính sách mua hàng có và ngoài hợp đồng (MH04) | implemented | none | not-recorded |
| [sales.manual-sale-doc](docs/silk/sales.manual-sale-doc.silk.md) | Phiếu bán nhập tay BH10: nhân viên bán, người mua, ship thu hộ, phát hành hoá đơn (NT-BH-130) | partial | none | not-recorded |
| [sales.no-invoice-lines](docs/silk/sales.no-invoice-lines.silk.md) | Dòng không lên hoá đơn: ô Xuất VAT, bill Z, thuế gộp doanh thu (NT-BH-127, NT-BH-128) | partial | none | not-recorded |
| [sales.pos-einvoice-hold-adjustment](docs/silk/sales.pos-einvoice-hold-adjustment.silk.md) | Hoá đơn chờ BH27: người mua từ quầy, chứng từ điều chỉnh khi sửa đơn (NT-BH-129, NT-BH-132) | partial | none | not-recorded |
| [sales.pos-line-money](docs/silk/sales.pos-line-money.silk.md) | Tiền một dòng bán tại quầy và tiền hoàn | implemented | none | not-recorded |
| [trust.action-authorization](docs/silk/trust.action-authorization.silk.md) | Action của open-ketoan thiếu quyền thì bị từ chối, không đổi dữ liệu | partial | reported | not-recorded |

[Danh mục đầy đủ](docs/silk/README.md) · [Index cho máy](docs/silk/index.json)

**Hiệu quả:** chưa đo. Không suy ra tiết kiệm token hay chi phí từ số sợi.
<!-- bizcity:silk-value:end -->

<!-- opensilk:footer:start -->
---

## [Bỏ SaaS chỉ trong 10 phút](https://github.com/hoanganh8389/awesome-kill-saas)

**90% đã xong, nếu bạn muốn.**

Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [OpenSilk](https://github.com/hoanganh8389/open-silk).

Bắt đầu với 90% đã làm sẵn. Hướng tới giảm đến 90% token AI.

Công cụ của chiến dịch: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by OpenSilk](https://github.com/hoanganh8389/open-silk).**

⭐ [Star OpenSilk trên GitHub](https://github.com/hoanganh8389/open-silk) · [Báo lỗi](https://github.com/hoanganh8389/open-ketoan/issues) — Được xây dựng công khai bởi nhóm OpenSilk.
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
**Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
