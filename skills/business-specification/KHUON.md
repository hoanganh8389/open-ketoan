# Khuôn tài liệu nghiệp vụ: chi tiết từng mục

<!-- [2026-12-14 09:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — tách khỏi SKILL.md: công cụ đọc web của AI tóm tắt trang dài, nên SKILL.md chỉ giữ một trang -->

Đi kèm [SKILL.md](SKILL.md). Đọc khi viết. Dùng cho mọi repo trong hệ OpenSilk: open-silk, open-ketoan, open-cake, open-kiot và app dựng từ chúng.

<!-- [2026-12-14 08:31 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC-CORE — chủ 2026-12-14: chuẩn xuất phát từ framework. Bản gốc ở open-silk/skills/business-specification; open-ketoan giữ bản chép y nguyên (opensilk-growth registry/skills.json kiểm). Đổi ở open-silk trước, đổi cùng lúc với TEMPLATE.md (tiếng Anh) -->

## Hai mươi mục, mỗi mục phải có gì

| # | Mục | Phải có |
|---|---|---|
| 1 | Tổng quan nghiệp vụ | Nửa trang, người bận đọc xong là hiểu: vấn đề, đề xuất, việc cần quyết |
| 2 | Hiện trạng | Đã có gì, ở màn nào, nguồn nào, commit nào |
| 3 | Mục tiêu và phạm vi | Trong phạm vi, ngoài phạm vi |
| 4 | Bản đồ tri thức Silk | Bảng ở dưới |
| 5 | Phần còn thiếu | Muốn · đã có · thiếu |
| 6 | Quy trình nghiệp vụ | Hình vẽ, và bảng bước: ai, ở đâu, làm gì, ra gì |
| 7 | Kết quả mong đợi | Người dùng mở màn thấy số nào |
| 8 | Mockup | Hình vẽ, dữ liệu mẫu cụ thể, khoanh đỏ có số; đủ ba ca: bình thường, **thiếu dữ liệu**, **không đủ quyền** |
| 9 | Quy tắc nghiệp vụ | Mã `BR01…`, nguồn, trạng thái: kế thừa hay đề xuất |
| 10 | Ví dụ số | Tính từng bước, kiểm tổng |
| 11 | Yêu cầu chức năng | `FR01…`, nối tới BR và mockup; viết đủ từng mã |
| 12 | Dữ liệu | Trường, kiểu, nguồn, bắt buộc, đã có hay thêm mới |
| 13 | Ảnh hưởng kế toán | Bút toán, kỳ, sổ và báo cáo bị ảnh hưởng; không ảnh hưởng thì nói rõ |
| 14 | Phân quyền | Vai trò × thao tác, kèm mã quyền đã có trong repo |
| 15 | Ngoại lệ và điều không được sai | Mã `EX…`, `INV…` |
| 16 | Nghiệm thu | `UAT01…`, nối tới FR; viết đủ từng mã |
| 17 | Bảng điểm sẵn sàng của tài liệu | Theo mẫu dưới |
| 18 | Bảng điểm Silk | Theo mẫu dưới |
| 19 | Điều cần quyết | Câu hỏi · **repo đã có gì** · phần còn phải chốt · đề xuất · hệ quả · ai quyết · có chặn không |
| 20 | Bàn giao Silk và nguồn | Khối bàn giao ở dưới, danh sách nguồn |

## Nguồn nằm ở repo nào

Link người dùng đưa là điểm bắt đầu, không phải giới hạn. Đọc repo đó, rồi đọc thêm repo giữ nghiệp vụ mà yêu cầu chạm tới:

| Nghiệp vụ | Repo | Mở |
|---|---|---|
| Kế toán, kho, mua hàng, giá vốn, giá bán, công nợ, quỹ, tài sản | open-ketoan | https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json (danh mục Silk) · https://github.com/hoanganh8389/open-ketoan/tree/main/docs/nghiep-vu · https://github.com/hoanganh8389/open-ketoan/tree/main/docs/huong-dan · https://github.com/hoanganh8389/open-ketoan/tree/main/docs/nghiem-thu |
| Khách hàng, hội thoại, kênh Zalo / Facebook, chăm sóc, chiến dịch | open-cake | https://github.com/hoanganh8389/open-cake/tree/main/docs/phases · https://github.com/hoanganh8389/open-cake/tree/main/docs/contracts |
| Bán tại quầy, ca bán, khuyến mại, trả hàng, sổ vận hành cửa hàng | open-kiot | https://raw.githubusercontent.com/hoanganh8389/open-kiot/main/docs/research/02-retail-business-canon.md · https://github.com/hoanganh8389/open-kiot/tree/main/docs/adr |
| Đăng nhập, quyền, danh mục dùng chung, chứng từ, quy trình duyệt, báo cáo | open-silk | https://raw.githubusercontent.com/hoanganh8389/open-silk/main/README.md (bảng năng lực) · https://github.com/hoanganh8389/open-silk/tree/main/docs/guides |

Yêu cầu có tiền, hàng hoặc công nợ thì **luôn đọc open-ketoan**, dù link là repo nào. Mục 2 ghi rõ từng thứ đang có ở repo nào, commit nào; mục 5 ghi phần thiếu thuộc repo nào. Repo chưa có màn hay chưa có Silk thì nói vậy, không mượn màn của repo khác làm hiện trạng.

## Tra repo trước khi đặt câu hỏi chặn (mục 19)

<!-- [2026-12-15 02:30 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — PDF đầu tiên từ phiên chat thật: ba trong bốn câu chặn đã có một phần đáp án trong repo -->

Mỗi câu định hỏi, tìm ở đây trước. Đường dẫn dưới đây theo open-ketoan; repo khác thì tìm chỗ tương ứng (`docs/00-CANON.md`, `docs/phases`, `docs/adr`, `docs/contracts`):

| Câu hỏi về | Tìm ở |
|---|---|
| Ai được xem, sửa, duyệt | `bizcity.authz.json` ở gốc repo, hoặc `bizcity.module.json` của phân hệ: mã quyền và vai trò được cấp |
| Công thức, giá vốn, làm tròn, hàng quà | `docs/huong-dan` của màn tính số đó, `docs/nghiep-vu` |
| Có lưu lịch sử, có bảng hay cột chưa | `db/migrations`, tìm theo tên bảng |
| Luật chung: khoá kỳ, sửa sổ, chặn hay chỉ nhắc | `docs/00-CANON.md`, `docs/rules` |
| Đã ai hỏi, ai chốt chưa | `docs/nghiem-thu`: mở **mọi phiếu cùng mã màn**, không chỉ phiếu đầu tiên. Phiếu sau thường sửa quyền hoặc luật của phiếu trước |
| Phần mềm mặc định gì khi người dùng chưa nhập | mã của màn trong `apps/web/src/phan-he`. Ô điền sẵn làm việc chưa làm trông như đã làm |
| Giới hạn quyền tới đâu: chi nhánh hay từng kho | mục "Chưa làm" của phiếu phân quyền. Đừng giả định có mức chi tiết hơn repo đang có |

Điều phiếu đã chốt mà mã chưa có thì ghi ở mục 2 là "đã chốt, chưa có mã" và dẫn phiếu; không trình bày như đề xuất mới. <!-- [2026-12-14 08:14 PM Johnny Chu - Chu Hoàng Anh] SILK-LOOP — ChatGPT thật, nghiệp vụ kiểm kê: bỏ sót phiếu sau cùng màn và hai điều phiếu cũ đã chốt -->

Rồi ghi vào cột "repo đã có gì":

| Tìm thấy | Viết |
|---|---|
| Đủ đáp án | Không hỏi nữa. Chuyển thành quy tắc BR, dẫn nguồn |
| Một phần | Nêu phần đã có, dẫn nguồn; chỉ hỏi phần còn lại. Ví dụ: "Đã có quyền `ke-toan:gia-von-xem`. Dùng lại quyền này cho cột giá trị không?" |
| Không thấy | Ghi `NOT_FOUND` và đã tìm ở đâu, rồi mới hỏi |
| Không mở được nguồn | Nói rõ chưa tra được. Không viết như thể repo chưa có |

## Đã có Silk: viết bản tiếp theo, không viết lại

<!-- [2026-12-14 08:07 PM Johnny Chu - Chu Hoàng Anh] SILK-LOOP — tài liệu sau đứng trên tài liệu trước: Silk là chỗ nối hai lần -->

Bước 3 thấy Silk cùng ý định thì tài liệu này là **bản tiếp theo** của nó (`decision: EVOLVE`). Người đọc phải thấy ngay cái gì giữ, cái gì đổi:

| Phần | Làm |
|---|---|
| Mục 1 | Một câu: "Bổ sung cho `<silk id>` <phiên bản>: thêm …, đổi …" |
| Mục 4, mục 9 | Quy tắc cũ giữ nguyên mã của Silk (`R01` vẫn là `R01`, không đổi thành `BR01`), ghi **kế thừa**, **sửa** hoặc **thay**. Sửa hay thay thì viết cả câu cũ, câu mới và lý do. Quy tắc mới lấy số kế tiếp (`R11`), không đánh lại từ đầu |
| Mục 8 | Vẽ tiếp từ mockup ở mục `Màn và mockup` của Silk: giữ mã màn (`M01`), tên cột, vị trí. Phần đã có mã vẽ như hiện trạng. Phần đề xuất từ lần trước mà chưa có mã vẽ nét đứt màu xám, ghi "đề xuất trước". **Chỉ phần mới của lần này tô đỏ** |
| Mục 10 | Dùng lại ví dụ số cũ để thấy quy tắc kế thừa không đổi kết quả, rồi thêm ca mới |
| Mục 11, mục 16 | Chỉ viết FR và UAT mới hoặc đổi, đánh số tiếp: Silk đã dùng tới `FR13` thì cái mới đầu tiên là `FR14`. Đánh lại từ `FR01` là hai yêu cầu khác nhau chung một mã. FR, UAT cũ dẫn bằng mã |
| Mục 19 | Câu ở `Chưa quyết` giữ nguyên mã (`Q4`) và nội dung; yêu cầu lần này trả lời được câu nào thì nói rõ, ghi là người yêu cầu đề xuất, chờ người có quyền chốt. Câu đã nằm ở `Quyết định` thì **không hỏi lại**. Câu mới lấy số kế tiếp |
| Mục 20 | `existing` ghi Silk gốc; `rules`, `requirements`, `uat` ghi cả mã kế thừa lẫn mã mới |

Silk không có mục `Màn và mockup` thì lấy màn từ `docs/huong-dan` và phiếu. Silk cùng ý định đã đủ, không có gì mới: nói vậy, dẫn Silk và tài liệu đã có, không viết tài liệu thứ hai (`REUSE`). Yêu cầu có ý định khác thì viết tài liệu mới (`CREATE`), vẫn kế thừa quy tắc dùng chung.

## Trình bày

- A4, nền trắng, chữ có dấu đầy đủ (Inter, Be Vietnam Pro, Noto Sans, DejaVu Sans, Arial), 10–11 pt. Đầu tài liệu có tên, ngày, phiên bản, trạng thái "Bản nháp". Mỗi trang có số trang.
- Chữ phải chọn và chép được. Không dán cả trang thành ảnh.
- Chữ trong ô bảng không tràn, không bị cắt; tiêu đề không nằm lẻ ở cuối trang. Xuất xong thì **mở lại từng trang để xem**.
- Mockup **vẽ thành hình** (HTML, SVG hoặc công cụ vẽ), không tả bằng lời. Dưới hình ghi: *"Mockup đề xuất, không phải ảnh chụp màn hình hiện tại"*. Chỉ ghi là ảnh hiện tại khi thật sự là ảnh chụp.
- **Màu đỏ chỉ có một nghĩa: phần cần bổ sung hoặc sửa.** Mỗi vùng đỏ có khung và số ①②③; ngay dưới hình là bảng: số, thay đổi gì, FR nào.
- **Mockup đủ ba ca**, vẽ riêng hoặc chung một hình: <!-- [2026-12-15 02:30 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC -->

| Ca | Phải thấy trên hình |
|---|---|
| Bình thường | Số liệu mẫu khớp mục 10 |
| Thiếu dữ liệu | Ô chưa có số ghi rõ chữ (ví dụ "Chưa có giá"), không hiện 0; dòng tổng ghi còn thiếu mấy dòng |
| Không đủ quyền | Người không có quyền thấy gì: cột nào ẩn, nút nào mất, câu báo ra sao. Xuất Excel cũng theo quyền đó |

  Nghiệp vụ không có ca nào thì ghi "Không áp dụng" và lý do. Mỗi ca có ít nhất một UAT.
- **Viết đủ từng mã:** `FR03, FR04, FR05`. Không viết `FR03/04/05`, `FR03–05`: người và máy tìm `FR04` sẽ không ra. Áp dụng cho BR, FR, UAT, EX, INV, Q.
- Mã và số không bị ngắt giữa chừng (`BR` / `01`, `FR0` / `4`, `69/10` / `0`): cột mã đặt không xuống dòng (`white-space: nowrap`), rộng ít nhất 14 mm. Không để trang trống quá nửa, trừ trang cuối: **mục mới viết tiếp trên cùng trang**, đừng cho mỗi mục một trang.
- **Chữ chép ra phải đọc được.** Xuất xong thì trích chữ từ PDF, nhất là khối `silk_handoff`, và so với bản Markdown: mã, dấu tiếng Việt phải y nguyên. Phông chữ đều (monospace) hay làm hỏng phần chép ra dù nhìn trên trang vẫn đúng; khi đó đặt khối bằng phông của thân bài. <!-- [2026-12-14 08:14 PM Johnny Chu - Chu Hoàng Anh] SILK-LOOP — PDF thật: nhìn đúng, chép ra thành ký tự lạ -->
- Quy tắc quan trọng nằm trong hình thì phải lặp lại bằng chữ hoặc bảng, để AI và người làm đọc được.

## Bản đồ tri thức Silk (mục 4)

| Silk (ID, phiên bản) | Repo, commit | Dùng thật không | Trạng thái của Silk | Quy tắc kế thừa |
|---|---|---|---|---|

Dưới bảng ghi: điều `NOT_FOUND` và đã tìm ở đâu · tri thức mới · ứng viên · mâu thuẫn giữa các nguồn. **Không bịa ID, phiên bản, commit, tên hàm hay bằng chứng.**

## Bảng điểm sẵn sàng (mục 17)

Điểm mỗi dòng = trọng số × mức. Mức: **Đã kiểm chứng** 100% (có bằng chứng dẫn được: mã + test, hoặc người phụ trách xác nhận) · **Đã đặc tả** 70% · **Đang chờ** 30% · **Thiếu** 0 · **Không áp dụng** bỏ khỏi mẫu số. Không có bằng chứng thì cao nhất là "Đã đặc tả".

| Tiêu chí | Trọng số | "Đã đặc tả" nghĩa là |
|---|---|---|
| Xác minh hiện trạng | 10 | đã đọc tài liệu; "Đã kiểm chứng" đòi đọc cả mã hoặc test ở commit ghi rõ |
| Mục tiêu và phạm vi | 10 | có cả phần ngoài phạm vi |
| Quy trình | 10 | có hình, có nhánh lỗi |
| Mockup và kết quả mong đợi | 10 | có dữ liệu mẫu, mọi vùng đỏ nối FR |
| Quy tắc và ví dụ | 15 | mỗi công thức có ví dụ tính lại được |
| Yêu cầu chức năng | 10 | mỗi FR có ít nhất một UAT |
| Kế toán và toàn vẹn dữ liệu | 10 | bút toán cân, nêu xử lý kỳ khoá |
| Ngoại lệ và phân quyền | 10 | có vai trò × thao tác |
| Nghiệm thu | 10 | có ca sai; "Đã kiểm chứng" đòi đã chạy |
| Truy vết và Silk | 5 | Silk → BR → FR → mockup → UAT không đứt |

Ngay dưới bảng là **điều kiện chặn**, tính riêng với tổng điểm: điều sai kế toán, pháp luật hoặc dữ liệu nếu chưa quyết. Còn một điều kiện chặn thì kết luận là "Chưa sẵn sàng triển khai", dù tổng điểm bao nhiêu.

## Bảng điểm Silk (mục 18)

Ghi số đếm và dẫn chứng, không chấm cảm tính: **Discovery** (đã tìm ở đâu, thấy mấy) · **Reuse** (số quy tắc kế thừa / tổng quy tắc) · **Coverage** (phần nào của nghiệp vụ đã có Silk) · **Delta** (số quy tắc mới hoặc đổi) · **Traceability** (số FR có đủ nguồn và UAT / tổng) · **Continuity** (REUSE / EVOLVE / CREATE / NO-OP) · **Handoff Readiness** (đủ khối bàn giao chưa) · **Rediscovery Cost Saved**: ghi "Chưa đo" trừ khi có phép đo thật.

## Khối bàn giao Silk (mục 20)

Để dạng chữ, chép được:

```yaml
silk_handoff:
  intent: <một câu>
  decision: REUSE | EVOLVE | CREATE | NO-OP
  existing: [{id: , version: , repo: , commit: }]      # chỉ ID có thật; không có thì []
  candidate: <id đề xuất, hoặc null>                   # chưa tạo
  base_commit: <commit đã đọc, hoặc "main, ngày đọc">
  rules: [BR01, …]
  invariants: [INV01, …]
  exceptions: [EX01, …]
  requirements: [FR01, …]
  uat: [UAT01, …]
  confirmed: [<điều người có thẩm quyền đã chốt>]
  open_decisions: [Q1, …]
  blocking: [Q…]
  sources: [<đường dẫn hoặc tên tài liệu>]
  contributors: [<người yêu cầu, chỉ khi họ cho ghi>]
  sharing: private                                     # mặc định; chỉ đổi khi chủ tài liệu đồng ý
```

Câu kết của tài liệu: "Đưa tệp PDF này cho Claude, Codex hoặc Cursor đang mở repo và nói: *Triển khai nghiệp vụ này.*"

## Công cụ

- Chat trên web (ChatGPT, Claude): dùng công cụ tạo tệp sẵn có, đưa cả PDF lẫn Markdown. Người làm nên nhận **cả hai tệp**: PDF để đọc, Markdown để AI lấy mã và khối bàn giao.
- Trợ lý chạy được lệnh trên máy: viết Markdown, hình để ở tệp `.svg`, rồi chạy `node skills/business-specification/xuat-pdf.mjs <tài-liệu>.md` trong bản sao open-ketoan đã `npm ci`. Lệnh ra PDF cạnh tệp Markdown và báo phần còn thiếu so với khuôn này; bổ sung tới khi báo đủ. `--kiem` chỉ kiểm, không cần Chrome. Không có repo trên máy thì dựng trang HTML và in bằng Chrome headless. <!-- [2026-12-14 11:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — lệnh xuất và kiểm khuôn -->
- Môi trường không tạo được PDF hoặc không đọc được repo: **nói thẳng giới hạn đó**, đưa đủ nội dung hai mươi mục dạng Markdown. Không nói đã tạo tệp khi chưa có tệp.
