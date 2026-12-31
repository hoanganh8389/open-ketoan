# open-ketoan

<!-- [2026-12-31 11:56 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — viết lại cho chủ doanh nghiệp theo khuôn open-kiot: tự chủ, cách chọn và bắt đầu; phần chi tiết chuyển sang docs/GIOI-THIEU-CHI-TIET.md -->

**Tiếng Việt** · [English](README.en.md)

_Hệ sinh thái giúp nhiều doanh nghiệp Việt Nam nhất có khả năng tự làm chủ công nghệ._

<!-- [2026-12-27 07:48 PM Johnny Chu - Chu Hoàng Anh] OWNER-LETTER — lời của chủ dự án đặt đầu README (chủ 2026-12-27): tự chủ mã nguồn, dữ liệu, công nghệ; cam kết hỗ trợ miễn phí 100% -->
> Mình phát triển bộ mã nguồn open-ketoan, open-cake, open-kiot và hàng chục ứng dụng khác với mong muốn doanh nghiệp có thể **hoàn toàn tự chủ mã nguồn, dữ liệu, công nghệ và sử dụng AI để tùy chỉnh phần mềm theo nhu cầu của mình.**
>
> Từ bán hàng, CRM, kho, hóa đơn điện tử đến kế toán, tất cả hướng tới vận hành tự động, liền mạch và xuyên suốt trên một lõi kế toán thống nhất.
>
> Nếu cửa hàng hoặc chuỗi bán lẻ nào muốn áp dụng, mình **CAM KẾT hỗ trợ miễn phí 100%** — từ tư vấn, cài đặt đến cập nhật, chỉnh sửa — cho tới khi hệ thống chạy ổn định và sử dụng được trong thực tế thì thôi.
>
> — **Johnny Chu (Chu Hoàng Anh)** · 📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com)

**Framework Dual Trust cho phần mềm doanh nghiệp, không chỉ ERP.** open-ketoan là phần ứng dụng nghiệp vụ kế toán trên nền [Open Backend](https://github.com/hoanganh8389/open-backend): chứng từ, sổ sách, tồn kho, giá vốn, công nợ, khoá sổ, căn cứ báo cáo thuế theo chế độ kế toán Việt Nam.

**Một lần cấu hình. Nhiều ứng dụng độc lập. Một bộ số liệu nhất quán.**

**[Xem thử trên hệ thống demo](#xem-thử)** · **[Bắt đầu cài thử](#cài-đặt)** · **[Xin tài liệu nghiệp vụ](#cần-một-tài-liệu-nghiệp-vụ-chỉ-cần-dán-link)**

> Lõi Open Backend đang dùng: <!-- bizcity:core-version -->0.9.18<!-- /bizcity:core-version -->

## Khác gì một phần mềm kế toán đóng?

Nhiều doanh nghiệp và hộ kinh doanh Việt Nam đang dùng các phần mềm kế toán đóng hoặc SaaS, nhưng khi doanh nghiệp muốn mở rộng một quy trình riêng, kết nối với ERP/ POS / CRM / kho, tự viết ứng dụng trên dữ liệu kế toán, hay vibe-code thêm module mới để thích ứng với nhu cầu phát triển, bị giới hạn bởi API, quyền truy cập, chi phí và chính sách của nhà cung cấp không cho phép.

Không phải là câu chuyện thay thế Misa, hay Bravo, các phần mềm kế toán dạng "đóng" truyền thống, mà còn là việc chủ động. Chủ doanh nghiệp, IT, Dev cần được sở hữu và chủ động với dữ liệu của mình.

**Chạy được chưa chắc đã đúng. Đúng về kỹ thuật chưa chắc đã đúng về nghiệp vụ.** Vì vậy mọi số liệu kinh doanh, do người, phần mềm khác hay AI gửi vào, đều đi qua một cửa ghi sổ theo nguyên tắc kế toán ([Dual Trust](docs/DUAL-TRUST.vi.md)).

## Chọn cách sử dụng

| Cách dùng | Bạn được gì | Hiện trạng | Hướng dẫn |
|---|---|---|---|
| **Phần mềm kế toán dùng độc lập** | Chứng từ, sổ sách, tồn kho, công nợ, báo cáo trên máy chủ của bạn | Đã chạy | [Bắt đầu sử dụng](docs/huong-dan/00-bat-dau.md) |
| **Nối POS, WordPress, ERP, app riêng** | Gửi chứng từ bán, mua, thu, chi, chuyển kho qua API | Có | [API tích hợp](docs/api-tich-hop.md) |
| **Trợ lý AI qua MCP** (Claude, ChatGPT, agent tự viết) | Hỏi báo cáo, lập phiếu nháp bằng lời; phiếu luôn chờ kế toán duyệt | Có | [bizcity_mcp@1](docs/contracts/BIZCITY-MCP-v1.md) |
| **Trợ lý kế toán qua Zalo / web chat** (Bizcity Cell, do bizcity.vn vận hành) | Hỏi và gửi hoá đơn qua chat | **Đang phát triển** | [CELL-CONNECT](docs/standard/CELL-CONNECT.md) |

### Cần một tài liệu nghiệp vụ? Chỉ cần dán link

Anh chị làm kế toán, quản lý, chủ doanh nghiệp không cần biết code. Mở ChatGPT hoặc Claude, chép hai dòng dưới, đổi câu thứ hai thành điều mình muốn:

> https://github.com/hoanganh8389/open-ketoan
>
> Research repo này để tạo tài liệu nghiệp vụ chi phí chờ phân bổ, theo khuôn 20 mục của repo. Tôi muốn nhìn thấy các hợp đồng thuê nhà cùng với chi phí dự kiến sẽ phân bổ trong kỳ. Thể hiện flow và mockup, bôi đỏ phần cần bổ sung.

Anh chị nhận một tệp PDF: phần nào đã có, phần nào còn thiếu, quy trình, mockup khoanh đỏ chỗ cần thêm, quy tắc, ví dụ số, bút toán, cách nghiệm thu và những điều cần quyết. Xin thêm bản Markdown cùng nội dung, rồi đưa cả hai tệp cho người làm, hoặc cho AI đang mở repo, và nói *"Triển khai nghiệp vụ này."*

Xem mẫu: [giá bán cố định theo tỷ lệ lãi](docs/dac-ta-nghiep-vu/gia-ban-co-dinh/gia-ban-co-dinh.pdf) · [chi phí thuê nhà chờ phân bổ](docs/dac-ta-nghiep-vu/chi-phi-cho-phan-bo-hop-dong-thue/chi-phi-cho-phan-bo-hop-dong-thue.pdf). **Trợ lý AI** đọc trang này trước khi viết: [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](https://github.com/hoanganh8389/open-ketoan/tree/main/AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU), rồi lấy [khuôn 20 mục](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md). Nguồn để viết: [danh mục Silk](https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json) · [tài liệu nghiệp vụ](docs/nghiep-vu) · [hướng dẫn từng màn](docs/huong-dan) · [phiếu yêu cầu](docs/nghiem-thu).

## Bắt đầu sử dụng

### Cài đặt

Cần Docker và Git.

```bash
git clone https://github.com/hoanganh8389/open-ketoan.git && cd open-ketoan
bash scripts/cai-nhanh.sh                  # chỉ ứng dụng; thêm --giam-sat để có Prometheus + Grafana + Loki
# mở http://localhost:8088 — đơn vị demo · admin@ketoan.local · Admin@123 (đổi mật khẩu ngay)
```

Cài trên máy chủ: [trien-khai.md](docs/trien-khai.md) · [ops/DEPLOY.md](docs/ops/DEPLOY.md). Nạp dữ liệu mẫu theo ngành và các địa chỉ kiểm tra: [giới thiệu chi tiết](docs/GIOI-THIEU-CHI-TIET.md#cài-đặt).

### Xem thử

Hệ thống chung, đừng nhập dữ liệu thật; dữ liệu có thể được đặt lại; bản demo có thể chạy phiên bản cũ hơn repo.


| Kế toán | Đăng nhập |
|---|---|
| <https://ketoan.bizcity.vn/> | Mã đơn vị: otchuong / Email: admin@otchuongmart.local  / Mật khẩu: Otcfa8719fd1c0b! |

| Quản trị kho, POS |  Đăng nhập |
|---|---|
| <https://quantri.bizcity.vn/> | Quản trị: admin / Otc-464cb5973c |

**Video:**

<a href="https://youtu.be/E2vk-bEWvJg"><img src="https://img.youtube.com/vi/E2vk-bEWvJg/maxresdefault.jpg" alt="Xem video open-ketoan trên YouTube" width="100%"></a>

<https://youtu.be/E2vk-bEWvJg>

## Tính năng và tiến độ

- **Đã chạy:** sổ cái, chứng từ, định khoản trên PostgreSQL; báo cáo kế toán cơ bản; phân quyền theo đơn vị và chi nhánh; khoá kỳ; công cụ MCP; giám sát; sao lưu và khôi phục thử.
- **Dự kiến / chưa đủ:** giá vốn theo lớp (FIFO, đích danh), combo và khuyến mại, sao lưu PITR trên máy chủ thật, kết nối một chạm với Bizcity Cell.

Phần mềm được cung cấp không kèm bảo đảm: trước khi dùng cho sổ sách thật, tự đối chiếu chế độ kế toán, thuế và kiểm tra. Chi tiết: [CHANGELOG](CHANGELOG.md) · [tiến độ từng phase](docs/standard/PHASES.md) · [các phase](docs/phases/README.md).

## Tìm hiểu thêm và tham gia

- [Giới thiệu chi tiết](docs/GIOI-THIEU-CHI-TIET.md): Dual Trust, kiến trúc, bốn nguyên tắc ghi sổ, kết nối API và trợ lý AI, viết module, vận hành, skill, lộ trình, tuyên ngôn.
- Mở gì trước theo việc cần làm: viết **tài liệu nghiệp vụ** → [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/README.md) (bắt buộc, khuôn 20 mục); phân hệ nào đã có gì → [docs/nghiep-vu](docs/nghiep-vu) · [docs/huong-dan](docs/huong-dan) · [docs/silk](docs/silk/README.md); sửa mã → [AGENTS.md](AGENTS.md).
- [Open-Kiot](https://github.com/hoanganh8389/open-kiot) · [Open Cake](https://github.com/hoanganh8389/open-cake) · [Open Backend](https://github.com/hoanganh8389/open-backend)
- Đóng góp: [CONTRIBUTING.md](CONTRIBUTING.md) · [Bản công bố kiến trúc](docs/CONG-BO-KIEN-TRUC.md) · [Issues](https://github.com/hoanganh8389/open-ketoan/issues) · [SECURITY.md](SECURITY.md)
- [Giấy phép GPL-2.0-or-later](LICENSE): không phí bản quyền; phạm vi và nhãn hiệu ở [NOTICE](NOTICE) · [TRADEMARK.md](TRADEMARK.md). Máy chủ, vận hành, AI, dịch vụ là chi phí theo lựa chọn của bạn.
