<!-- [2026-12-19 10:57 AM kiennt] NT-KHO-020 — kiểm kê bằng điện thoại + Dashboard kiểm soát nội bộ theo bản thiết kế "Demo Kiểm kê và Dashboard KSNB" (đóng góp) -->
# NT-KHO-020 — Kiểm kê bằng điện thoại và Dashboard kiểm soát nội bộ

**Trạng thái:** Nháp — đổi yêu cầu 22/12/2026 (mục 2a, 2b, 2c), chờ chốt lại trước khi code tiếp · **Module:** `kiem-ke-ksnb` (`modules/kiem-ke-ksnb`, schema `mod_kiem_ke_ksnb`) · **Nhánh:** `feat/ksnb-kiem-ke-dashboard`

Làm theo bản thiết kế bấm được "Demo Kiểm kê và Dashboard KSNB" (12 màn KK-01→07, DB-01→05). Module riêng, không sửa bảng / mã của lõi;
chênh lệch được ghi sổ bằng **biên bản kiểm kê KHO02 sẵn có** (module chỉ lập biên bản nháp, kế toán ghi nhận như cũ).

## 1. Phạm vi

| Mã màn | Màn | Ai dùng | Đường dẫn |
|---|---|---|---|
| KK01 | Kế hoạch kiểm kê | Cửa hàng trưởng, KSNB (xem) | `/app/kiem-ke-ksnb/ke-hoach` |
| KK02 | Tạo / sửa nhiệm vụ kiểm kê | Cửa hàng trưởng | (mở từ KK01) |
| KK03–05 | Nhiệm vụ của tôi · Quét và đếm · Đếm lần hai (điện thoại: một cột; máy tính ≥ 900px: bảng / hai cột) | Nhân viên kiểm kê | `/app/kiem-ke-ksnb/dem` |
| KK06 | Chốt và đối chiếu | Cửa hàng trưởng, KSNB (xem) | (mở từ KK01) |
| KK07 | Giải trình chênh lệch (đầu vào cho biên bản xác minh của KHO02 — mục 2b) | Cửa hàng trưởng; KSNB, Ban điều hành xem | (mở từ KK01 / KK06) |
| KSNB01 | Tổng quan kiểm soát nội bộ | Ban điều hành, KSNB | `/app/kiem-ke-ksnb/ksnb` |
| KSNB02 | Chi tiết cửa hàng | Ban điều hành, KSNB | (bấm cột / dòng cửa hàng) |
| KSNB02 · thẻ **Xuất huỷ / dùng nội bộ** <!-- [2026-12-22 09:35 AM kiennt] NT-KHO-020 — bổ sung kiểm soát xuất huỷ và xuất dùng nội bộ (mục 2a) (đóng góp) --> | Phiếu xuất điều chỉnh (BH06) của cửa hàng theo nhóm lý do, định mức dùng nội bộ | Ban điều hành, KSNB | (thẻ trong KSNB02) |
| KSNB03 | Giao dịch gốc theo mặt hàng | Ban điều hành, KSNB | (bấm SKU) |
| KSNB04 | Chứng từ và nhật ký | Ban điều hành, KSNB | (bấm số chứng từ) |
| KSNB05 | Xử lý cảnh báo kiểm soát | KSNB | `/app/kiem-ke-ksnb/canh-bao` |
| KSNB06 | Giải trình cảnh báo <!-- [2026-12-22 04:29 PM kiennt] NT-KHO-020 — lối vào cho cửa hàng (đóng góp) --> | Cửa hàng trưởng | `/app/kiem-ke-ksnb/giai-trinh` |

### Quyền (HT12)

| Quyền | Việc | Vị trí mặc định (`modules/phan-quyen/vai-tro-nen.json`) — chờ chốt |
|---|---|---|
| `kiem-ke-ksnb:count-task-read` | Xem nhiệm vụ, đối chiếu, biên bản | Quản lý shop, Thủ kho, Kế toán hàng hoá, Kế toán tổng hợp, Kế toán trưởng, Kiểm soát nội bộ, Giám đốc chi nhánh |
| `kiem-ke-ksnb:count-task-manage` | Tạo / giao / huỷ nhiệm vụ, chọn người đếm lần hai, trả lại, chốt, lập và gửi biên bản | Quản lý shop, Thủ kho, Kế toán hàng hoá, Kế toán trưởng |
| `kiem-ke-ksnb:count-entry-create` | Đếm (chỉ nhiệm vụ được giao cho mình) | Thu ngân / Nhân viên bán hàng, Quản lý shop, Thủ kho |
| `kiem-ke-ksnb:control-read` | Dashboard KSNB01–04, danh sách cảnh báo | Kiểm soát nội bộ, Kế toán trưởng, Giám đốc chi nhánh, Giám đốc kinh doanh |
| `kiem-ke-ksnb:alert-handle` | Nhận xử lý, yêu cầu giải trình, kết luận, tạo cảnh báo thủ công, quét cảnh báo | Kiểm soát nội bộ, Kế toán trưởng |
| `kiem-ke-ksnb:alert-explain` | Xem cảnh báo chờ giải trình của chi nhánh mình, gửi giải trình | Quản lý shop, Thủ kho |

Chủ đơn vị có mọi quyền. Mọi danh sách lọc theo phạm vi chi nhánh của người dùng (vai trò gán theo chi nhánh); lệnh xem một nhiệm vụ, cảnh báo, cửa hàng, chứng từ nhận `branchCode` và từ chối khi mã đó khác chi nhánh của bản ghi.

## 2. Quy tắc nghiệp vụ (chốt mặc định, đổi được sau)

| Mã | Quy tắc |
|---|---|
| BR-01 | Nhiệm vụ luôn **kiểm kê mù**: màn đếm không bao giờ trả tồn sổ sách, số đếm lần một (khi đếm lần hai) hay giá trị. Người còn đang đếm nhiệm vụ thì ở **mọi màn của module** chỉ thấy tiến độ, kể cả khi có quyền lập nhiệm vụ hoặc kiểm soát nội bộ; nộp xong lần đếm của mình mới thấy số. <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> |
| GĐ-01 | Dòng **vượt ngưỡng** khi \|chênh lệch\| ≥ 5% tồn sổ **hoặc** \|chênh lệch\| × giá vốn ≥ 500.000 đ. Dòng vượt ngưỡng phải đếm lần hai bởi **người khác** (không phải người đã đếm lần một). |
| GĐ-02 | Tồn sổ sách **chụp ở lần quét đầu** của từng SKU (tồn hiện có của chi nhánh × phân kho lúc đó, **đã trừ đơn máy bán đang chờ chốt ngày** — nghiep-vu/68); đối chiếu theo số đã chụp. <!-- [2026-12-23 01:44 PM kiennt] NT-KHO-020 — trừ đơn chờ chốt ngày (đóng góp) --> **Đếm lần hai chụp lại** tồn ở lần ghi đầu của mã (cửa hàng vẫn bán giữa hai lần đếm), nhật ký ghi số trước → sau. Số đếm gửi muộn quá 1 phút vì mất mạng: tồn tính lùi về **lúc đếm** theo giờ trên máy. Đếm lại trong cùng lượt không chụp lại. <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> |
| GĐ-03 | Đề xuất SKU theo rủi ro: nhóm A = 20% mã có giá trị tồn cao nhất hoặc từng lệch trong 90 ngày (chu kỳ 7 ngày), B = 30% kế tiếp (14 ngày), C = còn lại (30 ngày). Ưu tiên mã đến hạn chu kỳ, nhóm A trước; tối đa 120 SKU. |
| — | Một SKU không nằm trong hai nhiệm vụ đang mở cùng chi nhánh (MSG-KK-02). |
| FR-06 | Không ai sửa được số đếm trên web. Cửa hàng trưởng chỉ **chốt** hoặc **trả lại đếm bổ sung** (ghi lý do; dòng trả lại xoá số đếm, nhiệm vụ về Đang đếm). |
| KK-05 | Đếm lần hai bắt buộc **ít nhất 1 ảnh** vị trí hàng trên kệ. |
| GĐ-10 | Mất mạng vẫn đếm được: số đếm lưu trên máy, có mạng thì gửi lại; mỗi lần đếm có mã máy, máy chủ ghi **một lần** dù gửi lặp. Nộp kết quả cần có mạng. Gửi xong chỉ bỏ lần đếm đã gửi; máy đầy bộ nhớ thì báo số đếm mới chỉ giữ ở trang đang mở. <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> |
| KK-07 | **Thay bằng CH-03, CH-04 (mục 2b).** Mỗi dòng chênh lệch có nguyên nhân dự kiến theo bộ nguyên nhân của KHO02 và giải trình; gửi = lập **biên bản kiểm kê KHO02 nháp** — tồn chỉ đổi khi kế toán ghi nhận ở KHO02. |
| AC4 | Mỗi dòng giải trình có đánh dấu **Nghi thất thoát** (CH-03) sinh một **cảnh báo mức Cao** cho KSNB. Chỉ dòng **thiếu** mới chọn được "Nghi thất thoát". Trước khi Hoàn thành, máy chủ đọc lại biên bản KHO02: phải còn nháp, đúng chi nhánh, đúng nhiệm vụ, khớp số sổ và số đếm từng mã, chưa gắn nhiệm vụ khác. <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> |
| GĐ-08 | Cảnh báo tự sinh: (1) tỷ lệ chênh lệch kiểm kê của cửa hàng trong tháng > 1,0% khi chốt (Cao); (2) "Nghi thất thoát" từ biên bản (Cao); (3) có lô còn ≤ 7 ngày hết hạn (Trung bình, khi bấm **Quét cảnh báo**); (4) KSNB tạo thủ công; (5) **huỷ nhiệm vụ đã đếm ra chênh lệch**, kèm lý do huỷ (Cao khi có dòng vượt ngưỡng, còn lại Trung bình). Cảnh báo cùng nguồn đang mở không sinh lặp; cảnh báo (1) chỉ sinh khi nhiệm vụ vừa chốt có lệch giá trị. <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> |
| SLA | Cao 24 giờ · Trung bình 72 giờ · Rà soát 7 ngày, tính từ lúc phát sinh. |
| GĐ-06 | Cảnh báo đi: Mới → (Nhận xử lý) Đang xác minh → (Yêu cầu giải trình) Chờ giải trình → (cửa hàng trưởng gửi giải trình) Đang xác minh → (Kết luận) Đã kết luận. Kết luận **bắt buộc lý do** (MSG-DB-01): Có vi phạm / thất thoát · Không vi phạm · Lỗi quy trình. Kết luận "Có vi phạm / thất thoát" của cảnh báo từ biên bản tính vào KPI-01. |
| NFR-02 | Mọi thao tác trên nhiệm vụ / dòng / cảnh báo ghi nhật ký: lúc, người, việc, giá trị trước → sau, thiết bị. |

### Chỉ số (KSNB01, theo kỳ đang chọn)

| Mã | Chỉ số | Cách tính | Nguồn |
|---|---|---|---|
| KPI-01 | Tỷ lệ thất thoát | giá trị thiếu của dòng có cảnh báo kết luận "Có vi phạm / thất thoát" ÷ giá trị sổ các dòng đã kiểm | module |
| KPI-02 | Độ chính xác tồn kho | dòng khớp ÷ dòng đã đếm (nhiệm vụ đã chốt) | module |
| KPI-03 | Tỷ lệ chênh lệch kiểm kê | Σ \|giá trị chênh lệch\| ÷ Σ giá trị sổ (ngưỡng 1,0%) | module |
| KPI-04 | Tỷ lệ huỷ hoá đơn | — | **chưa có nguồn** (hiện "—") |
| KPI-05 | Lô cận hạn chưa xử lý | số lô còn tồn, hạn dùng ≤ hôm nay + 7 | tồn theo lô |
| KPI-06 | Điều chỉnh tồn chờ duyệt | biên bản đã gửi đề xuất trong kỳ (xem trạng thái ghi nhận ở KHO02) | module |
| KPI-07 | Chênh lệch nhận hàng NCC | — | **chưa có nguồn** |
| KPI-08 | Hoàn thành kiểm kê | nhiệm vụ chốt trước hạn ÷ nhiệm vụ có hạn trong kỳ đã tới hạn hoặc đã chốt (không tính nháp, đã huỷ) <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> | module |
| KPI-09 | Tỷ lệ dòng phải đếm lần hai | dòng vượt ngưỡng ÷ dòng đã đếm | module |
| KPI-10 | Cảnh báo xử lý đúng hạn | cảnh báo kết luận trước hạn SLA ÷ cảnh báo đã kết luận | module |
| KPI-11 | Tỷ lệ xuất huỷ | giá trị xuất nhóm **Huỷ** ÷ giá vốn hàng bán trong kỳ (cùng cách tính giá trị ở XH-02) | sổ kho (mục 2a) |
| KPI-12 | Dùng nội bộ so với định mức | giá trị xuất nhóm **Dùng nội bộ** trong tháng ÷ định mức tháng của cửa hàng; chưa khai định mức thì hiện "—" | sổ kho + định mức (mục 2a) |

<!-- [2026-12-22 09:35 AM kiennt] NT-KHO-020 — bổ sung kiểm soát xuất huỷ và xuất dùng nội bộ (đóng góp) -->
## 2a. Bổ sung: kiểm soát xuất huỷ và xuất dùng nội bộ

Phiếu xuất hàng không bán **đã có**: lập ở BH06 (module `xuat-dieu-chinh`, số `XDC-<CN>-<yyMM>-<số>`), ghi sổ ngay khi Lưu, mỗi phiếu
một mã lý do. Phần này **không lập phiếu mới, không sửa module `xuat-dieu-chinh`**: KSNB chỉ **đọc** dòng sổ kho của các phiếu đó qua
`bizcity_read.stock_moves` (đã khai trong `reads`, có `reason_code`, `source_type = export_adjust`, `doc_key`, `doc_no`) để tính chỉ số,
sinh cảnh báo và truy vết. Không thêm khung nhìn mới của lõi.

| Mã | Quy tắc |
|---|---|
| XH-01 | Nhóm lý do (bảng trong module, đổi được): **Huỷ** = `XHH01` (huỷ hàng hỏng), `XHH02` (mất, thất thoát) · **Dùng nội bộ** = `XSD1`, `XSD2`, `XDT_641`, `XTA3`, `XTA_64118` · **Tặng / dùng thử / ngoại giao** = `XMKT1`, `XTA1.4`, `XTA2` · lý do khác → **Khác**. Chỉ tính phiếu đã ghi sổ; phiếu đã huỷ ở BH06 không tính (bút toán đảo triệt tiêu). |
| XH-02 | Giá trị một dòng = số lượng × giá vốn tháng của mặt hàng (`monthly_unit_costs`, như KK06). Thẻ và chỉ số theo quyền `control-read` như KSNB01–04. |
| XH-03 | **Định mức dùng nội bộ**: tiền / tháng / cửa hàng, người có quyền `alert-handle` khai ở thẻ Xuất huỷ / dùng nội bộ; ghi nhật ký (NFR-02). |
| XH-04 | Cảnh báo tự sinh khi bấm **Quét cảnh báo** (cùng nút với cảnh báo cận hạn), mỗi cửa hàng × tháng × loại chỉ sinh một cảnh báo đang mở: <br>(5) **Huỷ vượt ngưỡng**: KPI-11 của cửa hàng trong tháng > 0,5% **hoặc** > 2 lần trung bình chuỗi — Trung bình; > 1,0% — Cao. <br>(6) **Huỷ / ghi mất mặt hàng vừa kiểm kê lệch thiếu**: phiếu nhóm Huỷ có mặt hàng mà nhiệm vụ kiểm kê đã chốt của cùng cửa hàng trong 30 ngày trước đó có dòng lệch thiếu — Cao (dấu hiệu dùng phiếu huỷ che chênh lệch kiểm kê). <br>(7) **Dùng nội bộ vượt định mức**: KPI-12 > 100% — Trung bình. <br>(8) **Ghi mất hàng ngoài kiểm kê**: mỗi phiếu có lý do `XHH02` — Rà soát (mất hàng nên đi qua kiểm kê và biên bản KK07). |
| XH-05 | Cảnh báo (5)–(8) đi cùng vòng xử lý GĐ-06, SLA như các cảnh báo khác; truy vết mở KSNB02 thẻ Xuất huỷ / dùng nội bộ, hoặc KSNB04 với phiếu XDC. |
| XH-06 | Thẻ Xuất huỷ / dùng nội bộ ở KSNB02: ô tổng theo nhóm (số phiếu, giá trị, so với kỳ trước), bảng phiếu (ngày, số phiếu, lý do, số dòng, giá trị), top mặt hàng huỷ nhiều. Bấm số phiếu → KSNB04 (dòng phiếu, chứng từ liên kết); KSNB03 hiện tên lý do của dòng XDC thay cho "Xuất điều chỉnh". |

<!-- [2026-12-22 03:10 PM kiennt] NT-KHO-020 — chuẩn hoá luồng chứng từ theo NT-KHO-002, RULE-INVENTORY, bizcity_document@1 (mục 2b) (đóng góp) -->
## 2b. Chuẩn hoá luồng chứng từ và lưu dữ liệu (rà soát 22/12/2026)

Rà theo tài liệu dự án: NT-KHO-002 (kiểm kê kho: biên bản kiểm kê → ghi nhận chênh lệch → biên bản xác minh → quyết định xử lý),
NT-KHO-007 (Không đủ chất lượng), NT-KHO-008 (thêm dòng ngoài sổ), RULE-INVENTORY (IN-INV-010, CT-INV-004), RULE-WORKFLOW (R-WF-8),
hợp đồng `bizcity_document@1` (STD-DOC-2, -7, §5.2, DOC-05), `docs/kien-truc.md` §6 (tên bảng / cột tiếng Anh) và mẫu bàn giao của
module `de-nghi-dieu-chuyen` (prepare / record / abort). Phần này **thay** những chỗ trái ở mục 1–2; chưa push nên sửa thẳng migration `0001`.

**Luồng sau chuẩn hoá:** Nhiệm vụ (KK01/02) → Đếm lần một / lần hai (KK03–05) → Chốt (KK06) → **Giải trình chênh lệch** (KK07) →
**Biên bản kiểm kê KHO02 nháp** (lập bằng phiên người lập, có liên kết về nhiệm vụ) → kế toán làm tiếp ở KHO02 như NT-KHO-002:
ghi nhận chênh lệch → xác minh → quyết định xử lý. Module **không** ghi sổ, không sửa biên bản sau khi đã lập.

### Nghiệp vụ

| Mã | Quy tắc |
|---|---|
| CH-01 | **Đếm theo lô.** Mặt hàng có tồn theo lô ở chi nhánh × phân kho (`bizcity_read.lot_on_hand`): lần quét đầu chụp tồn **từng lô** (số lô, HSD, số theo sổ). Màn đếm hiện danh sách lô của mã vừa quét (số lô, HSD — **không** hiện số tồn, giữ BR-01), nhập số theo lô; lô có trên kệ mà sổ không có → **Thêm lô** (số lô, HSD; dòng lô mới, theo sổ = 0). Mặt hàng không theo dõi lô đếm như cũ. Ngưỡng GĐ-01 và đếm lần hai xét trên **tổng mã hàng**; chênh lệch gửi KHO02 **theo từng lô** (thừa lô này, thiếu lô kia vẫn ghi đủ). |
| CH-02 | **Không đủ chất lượng.** Mỗi lần đếm có thêm ô *Không đủ chất lượng* (≤ số đếm của dòng / lô), cùng nghĩa với NT-KHO-007. Gửi KHO02 vào `poorQty` (`lostQty = 0`); khi ghi nhận, KHO02 chuyển phần này sang **kho cách ly**, không ghi giảm 156 (NT-KHO-002 dòng 19). Bỏ nguyên nhân "Hàng hỏng/hủy chưa lập biên bản" + "Điều chỉnh giảm". |
| CH-03 | **KK07 = Giải trình chênh lệch**, không còn "hướng xử lý" (quyết định xử lý là việc của KHO02). Mỗi dòng lệch: **nguyên nhân dự kiến** theo đúng bộ của KHO02 — *Chưa rõ · Cá nhân bồi thường · Hao hụt tính vào chi phí* (chỉ cho thiếu) · *Thừa thuộc doanh nghiệp · Do ghi thiếu phiếu nhập* (chỉ cho thừa, kèm số phiếu nhập nếu biết) — kiểm chiều thừa / thiếu như KHO02; ô **Nghi thất thoát** (đánh dấu, chỉ cho thiếu); **giải trình** bắt buộc khi *Chưa rõ* hoặc có đánh dấu Nghi thất thoát. Dòng chỉ do đếm sót / để chỗ khác phải **trả lại đếm bổ sung** trước khi chốt (FR-06), không giải trình. |
| CH-04 | Giải trình đi sang KHO02 ở ô ghi chú từng dòng: `Đề xuất: <nguyên nhân dự kiến>[ · Nghi thất thoát] · <giải trình>` — kế toán dùng làm căn cứ khi lập biên bản xác minh; KHO02 không tự điền xác minh. |
| CH-05 | **Hàng ngoài danh sách** (KK04 "Hàng ngoài danh sách"): ở KK06, cửa hàng trưởng chọn từng dòng *Đưa vào biên bản* / *Bỏ qua* (lý do) trước khi chốt. Dòng có mã trong danh mục được đưa vào KHO02 là **dòng thêm** (theo sổ = 0; hàng theo lô thì có số lô / HSD, dòng lô mới — NT-KHO-008). Mã lạ (không có trong danh mục) không đưa được: liệt kê ở phần kết luận của KHO02 để kế toán tạo mã rồi thêm tay. |
| CH-06 | **Trạng thái kế toán suy ra, không lưu** (`bizcity_document@1` §5.2). Nhiệm vụ vẫn *Hoàn thành* khi đã lập KHO02 (xong việc nghiệp vụ). KK01, KK06 thêm cột / dòng **Biên bản KHO02**: số biên bản + *Nháp* / *Đã ghi nhận chênh lệch* / *Đã xử lý* (đọc dòng sổ kho của biên bản qua `bizcity_read.stock_moves` theo mã biên bản; chưa có dòng sổ = Nháp). KPI-06 đếm biên bản chưa ghi nhận. |

### Bàn giao sang KHO02 và lưu chứng từ

| Mã | Quy tắc |
|---|---|
| CH-07 | **Gửi không sinh trùng biên bản** — theo mẫu `de-nghi-dieu-chuyen`: **prepare** (khoá nhiệm vụ, kiểm đủ giải trình, giữ chỗ "đang lập biên bản", trả khuôn KHO02) → màn gọi `POST /api/v1/kho/kiem-ke` bằng phiên người lập → **record** (ghi id + số biên bản; gửi lặp cùng biên bản không ghi hai lần) hoặc **abort** (KHO02 từ chối: bỏ chỗ, nhiệm vụ giữ *Đã lập giải trình*). Số biên bản KHO02 **đặt sẵn = mã nhiệm vụ** (`KK-<CN>-<yyMMdd>-NN`); KHO02 chặn số trùng, nên bấm lại sau khi lỗi mạng sẽ tìm thấy biên bản đã lập và chỉ chạy record. |
| CH-08 | **Liên kết chứng từ** (DOC-05, R-WF-8): khi record, nối nhiệm vụ `kiem-ke-ksnb.nhiem-vu:<id>` ↔ biên bản `kho.kiem-ke:<id>` bằng `ctx.documents.link` (vai trò trong `DOC_LINK_ROLES`); cảnh báo sinh từ nhiệm vụ nối về nhiệm vụ. KSNB04 mở được qua lại. Khai năng lực `documents.links`. |
| CH-09 | **Ảnh dùng đính kèm chung** (STD-DOC-7): ảnh đếm lần hai, ảnh hàng ngoài danh sách lưu bằng `ctx.documents.attach` vào nhiệm vụ (loại `anh-ke-hang`, ghi mã hàng / lô ở ghi chú); bỏ bảng ảnh riêng. Khai năng lực `documents.attachments`. Ảnh vẫn thu nhỏ ở máy trước khi gửi (≤ 400 KB). |
| CH-10 | **Phiên bản giải trình** (STD-DOC-2): mỗi lần lưu giải trình chụp một phiên bản bằng `ctx.documents.saveVersion` (ai, khi nào, nội dung); KK07 có nút xem các lần lưu. Khai năng lực `documents.versions`. |
| CH-11 | **Tên bảng / cột tiếng Anh** (`kien-truc.md` §6), vẫn trong schema `mod_kiem_ke_ksnb`, COMMENT tiếng Việt như cũ. **Đã đổi tên 9 bảng và chỉ mục (22/12/2026)**; các cột ở cột Ghi chú và hai dòng cuối bảng dưới chưa làm: |

| Hiện tại | Đổi thành | Ghi chú |
|---|---|---|
| `nhiem_vu` | `count_tasks` | |
| `dong` | `count_lines` | thêm `lot_no`, `exp_date`, `new_lot`, `poor_qty`; khoá duy nhất `(task_id, sku, lot_no)`; `c1/c2` → `count1_qty/count2_qty` (kèm `_by`, `_at`); `over` → `over_threshold` |
| `hang_ngoai` | `outside_items` | thêm `sku` (khi khớp danh mục), `lot_no`, `exp_date`, `decision` (đưa vào / bỏ qua), `decision_note` |
| `anh` | `count_photos` | tên tạm cho đến khi làm CH-09 (đính kèm chung) thì bỏ bảng |
| `nhat_ky` | `count_logs` | |
| `nguoi_dem` | `counters` | |
| `canh_bao` | `alerts` | |
| `canh_bao_ls` | `alert_history` | |
| `code_counters` | giữ nguyên | |
| `count_tasks.report` | `count_tasks.explanations` | json `{rows: {<lineKey>: {cause, suspectedLoss, explanation, receiptNo}}}` |
| `count_tasks.proposal` | `count_tasks.stock_count` | `{id, docNo}`; thêm `handoff` (chỗ "đang lập" của CH-07) |

Dữ liệu kiểm kê mẫu ở CSDL local (`ketoan_otchuong`, `ketoan_test_ksnb`) xoá và nạp lại sau khi đổi; không có bản cài nào khác đã chạy migration này.

<!-- [2026-12-22 03:20 PM kiennt] NT-KHO-020 — kết quả rà soát tài liệu / luật dự án (mục 2c); trạng thái về Nháp chờ chốt lại (đóng góp) -->
## 2c. Kết quả rà soát tài liệu / luật dự án (22/12/2026)

Rà mã nguồn module (bản `cc80ff8ef`) theo `docs/rules/*`, `docs/contracts/*`, `docs/00-CANON.md`, `docs/HUONG-DAN-LAM-VIEC.md`,
`docs/nghiem-thu/README.md` + `_MAU.md`, `docs/ERP_GLOSSARY.md`, `docs/cap-nhat-ux/16-thuat-ngu-va-giao-dien-chuan.md`, chuẩn màn danh sách
(NT-MH-051, PHASE-047 80 / 70). Chỉ ghi lệch **chưa có** ở mục 2b. Mức: **chặn** = luật Tier 0/1 hoặc điều bắt buộc của hợp đồng · **nhắc** =
quy ước, người duyệt nhắc · **ghi chú** = cần quyết. Thứ tự sửa: A → B (cùng đợt sửa migration, CH-11) → C → D → E.

### A. Phải sửa trước khi đẩy code

| Mã | Lệch | Căn cứ | Mức | Sửa |
|---|---|---|---|---|
| RS-01 | **(Đã chặn 22/12/2026: chưa chốt thì chỉ `count-task-manage`, `control-read` thấy số; 30/12/2026: quyền giao theo vị trí, người chỉ đếm không có `count-task-read`)** **Kiểm kê mù bị lộ qua API**: quyền `count-task-read` gán cả vai `staff`, `viewer`; `nhiem-vu.get` / `nhiem-vu.list` trả tồn sổ, số đếm lần một, chênh lệch, giá trị cho mọi người có `count-task-read` — người đếm gọi thẳng API là thấy. Test hiện gán cả `count-task-read` + `count-entry-create` cho nhân viên nên không bắt được | BR-01, R-TEN-3 | chặn | Bỏ `staff`, `viewer` khỏi `count-task-read`; thêm: người không có `count-task-manage` thì API không trả tồn sổ / lần một / chênh lệch / giá trị khi nhiệm vụ chưa chốt. Thêm test nhân viên chỉ có `count-entry-create` + `count-task-read` gọi `nhiem-vu.get` |
| RS-02 | **(Đã sửa 22/12/2026; phần đính kèm chung làm cùng CH-09)** **Ảnh không kiểm loại**: chỉ kiểm chuỗi bắt đầu `data:image/` (nhận cả SVG / dữ liệu bất kỳ), rồi mở bằng liên kết trên KK06. Giới hạn cỡ lệch ba nơi (700 KB ở khuôn nhập, 600 KB ở xử lý, 400 KB ở chú thích bảng) | R-SEC-4 | chặn | Chỉ nhận JPEG / PNG, giải mã và kiểm byte đầu tệp, một hằng cỡ duy nhất; làm cùng CH-09 (đính kèm chung) |
| RS-03 | **(Đã sửa 22/12/2026: cửa hàng đọc bằng lệnh riêng `canh-bao-cua-toi/:code`, không có ghi chú / kết luận; danh sách cảnh báo ở KSNB01–03 cũng bỏ ghi chú, kết luận, lý do)** **Cảnh báo đọc bằng quyền thấp**: `canh-bao.get` dùng `count-task-read` (nhân viên, người xem) và mở cho trợ lý (`ai: 'read'`) → đọc được kết luận điều tra về nhân viên; route `/canh-bao` đặt `count-task-read` trong khi menu dùng `control-read` | R-TEN-3, STD-MOD (một thao tác một quyền) | chặn | `canh-bao.get` / `list`: `control-read`, hoặc `giai-trinh` khi đúng chi nhánh mình; `ai: 'deny'`; route cùng quyền với menu |
| RS-04 | Chưa có dòng giữ chỗ trong `docs/phases/CLAIMS.md`; mã cũ NT-KHO-018 trùng phiếu nhập tồn khởi đầu — đã đổi sang NT-KHO-020 (30/12/2026), còn thiếu dòng giữ chỗ | R-FLOW-1, R-FLOW-3 | chặn | PR tài liệu giữ chỗ (đổi mã phiếu nếu cần), liệt kê đủ đường dẫn chạm tới, gộp vào `main` trước khi đẩy code |
| RS-05 | Trạng thái phiếu không đúng danh sách (đã ghi "Đang sửa"); mục lục ghi "Chờ nghiệm thu" khi chưa có Kết quả chạy và mục 2a chưa có mã | `docs/nghiem-thu/README.md` §trạng thái | chặn | **Đã sửa ở bản này**: Nháp (phiếu + mục lục), chốt lại 2a / 2b / 2c rồi mới code |

### B. Dữ liệu (làm cùng đợt sửa migration CH-11)

| Mã | Lệch | Căn cứ | Mức | Sửa |
|---|---|---|---|---|
| RS-06 | Chỉ lưu `sku`, không lưu `item_id` (`dong`, ảnh, `canh_bao`, hàng ngoài danh sách, khoá giải trình) — đổi mã hàng khi nhiệm vụ đang mở thì quét / tra tồn trượt | STD-DATA-6, R-ITEM-0, ADR-0028 D028-4 | nhắc | Thêm `item_id` (lấy từ `bizcity_read.products` khi lập nhiệm vụ); tra tồn, giá vốn theo `item_id`; `sku`, `name` giữ làm ảnh chụp |
| RS-07 | Chỉ mục / khoá duy nhất không bắt đầu bằng `tenant_id` (`UNIQUE (task_id, sku)`, chỉ mục của hàng ngoài, ảnh, nhật ký, lịch sử cảnh báo); khoá ngoại một cột `REFERENCES nhiem_vu (id)` — module khác đều đúng | STD-DATA-4, CONF-MIG-3 | nhắc | `tenant_id` đứng đầu mọi chỉ mục; khoá ngoại ghép `(tenant_id, task_id)` → `(tenant_id, id)` |
| RS-08 | Thiếu cột chuẩn `created_at / created_by / updated_at / updated_by` ở `dong`, `canh_bao`; `nguoi_dem` không có `id` | STD-DATA-4, R-DB-8 | nhắc | Thêm cho bảng chính; bảng nhật ký chỉ thêm (log, lịch sử) ghi rõ ngoại lệ trong COMMENT |
| RS-09 | Ngày: tra mã hàng theo **hôm nay** (`valid_to > current_date`, không xét `valid_from`) thay vì ngày kiểm; giá vốn lấy **tháng mới nhất** không giới hạn tháng kiểm; SQL dùng `current_date`, `::date` theo múi giờ máy chủ | R-ITEM-0 (mã có hiệu lực theo ngày), R-INV | nhắc | Tra mã theo `count_date` (`valid_from ≤ ngày < valid_to`); giá vốn tháng ≤ tháng kiểm; truyền ngày VN từ mã hoặc `AT TIME ZONE 'Asia/Ho_Chi_Minh'` |
| RS-10 | Ngưỡng viết cứng: vượt ngưỡng 5% / 500.000 đ, tỷ lệ cửa hàng 1%, cận hạn 7 ngày, tối đa 120 mã, hạn xử lý 24 / 72 / 168 giờ, chu kỳ 7 / 14 / 30 ngày, nhóm A / B 20% / 50%, mục tiêu KPI | R-MATRIX-1/2/8 (ngưỡng vận hành nhóm B) | nhắc | Khai khoá cài đặt `bizcity.kiem_ke_ksnb.*` (registry), đọc `ctx.settings.get`, số hiện tại làm mặc định — như module `pos` |
| RS-11 | Quy đổi thùng ↔ lẻ đọc từ bảng giá chi nhánh (`branch_prices`), không từ đơn vị quy đổi của mặt hàng (chưa có khung nhìn `product_units`) — mã không có giá theo thùng thì mất quy cách | R-REV-13 | ghi chú | Ghi trong README module; xin lõi khung nhìn đọc đơn vị quy đổi |

### C. API và hợp đồng

| Mã | Lệch | Căn cứ | Mức | Sửa |
|---|---|---|---|---|
| RS-12 | Mã lỗi / finding không theo chuẩn: `KK_*`, `MSG-KK-11`, `MSG-DB-01`; `Errors.conflict` không có `details.reason`; ngoài phạm vi chi nhánh thiếu `reason: 'BRANCH_OUT_OF_SCOPE'`; finding không có `fix` | R-ERR-6, STD-ACT-5, ACTION §4, FINDINGS §2 | nhắc | `KIEM_KE_KSNB_*` (UPPER_SNAKE), có `reason`, `fix` |
| RS-13 | Tên người đếm đi trong dữ liệu gửi lên (`counters`, `counter`) → nằm trong nhật ký kiểm toán | R-SEC-10, R-TEN-8, STD-EVD-5 | nhắc | Chỉ nhận `id`, máy chủ tra tên; cột tên đánh dấu dữ liệu cá nhân |
| RS-14 | Danh sách nhiệm vụ (giới hạn cứng 2000) và cảnh báo không phân trang, không trả `meta {page, pageSize, total}` | R-API-10 | nhắc | Phân trang theo khuôn API |
| RS-15 | `canh-bao.quet` ghi cảnh báo nhiều chi nhánh mà không có bằng chứng (`evidence`); mọi action ghi khai `sideEffects: ['documents']` trong khi chỉ ghi bảng module | STD-ACT-9, STD-EVD | ghi chú | Thêm `evidence`; `sideEffects` đúng thực tế |
| RS-16 | Biên bản KHO02 lập từ trình duyệt qua route nội bộ `POST /api/v1/kho/kiem-ke`; action chủ `kho.stock-count.create` có sẵn (module `de-nghi-dieu-chuyen` làm cùng cách) | R-API-8, DATA §3 | ghi chú | Cần quyết chung của dự án; giữ cách hiện tại kèm CH-07 |

### D. Quy trình, tài liệu

| Mã | Lệch | Căn cứ | Mức | Sửa |
|---|---|---|---|---|
| RS-17 | `CHANGELOG.md` chưa có dòng cho module mới và đổi tên KHO12 | R-REL-2 | nhắc | Thêm dưới `## [Chưa phát hành]` (Thêm / Đổi) |
| RS-18 | Phiếu chưa theo khuôn `_MAU.md`: thiếu bảng đầu (Phân hệ, Màn hình, Bộ phận yêu cầu, Ngày tạo, Trạng thái, **Trụ cột / tiêu chí**); thiếu Mục đích quản trị, Khai báo trước, Số liệu đầu vào, Kết quả mong đợi (bút toán qua KHO02), Trường hợp lệch chuẩn (từ các `*.failure-map.json`), Kết quả chạy, Biên bản; ca nghiệm thu ít số liệu thật; tiêu đề "—" thay "·", dòng chữ ký đặt trên tiêu đề | `docs/nghiem-thu/README.md`, `_MAU.md` | nhắc | Dựng lại theo khuôn, nội dung hiện tại thành phụ lục; mục "Lịch sử thay đổi" đã thêm ở bản này |
| RS-19 | Commit kèm **70 dòng quyền `nhan-su` + 2 dòng `phieu-ban`** trong `bizcity.authz.json` (tệp được sinh lại) | R-FLOW (một PR một việc) | nhắc | Tách PR riêng hoặc ghi rõ trong mô tả PR |
| RS-20 | Nhánh sống khoảng 3 ngày (19 → 22/12) | R-FLOW-4 (≤ 1 ngày làm việc) | nhắc | Ghi lý do trong PR |
| RS-21 | Chữ ký: `scripts/moi-truong-dev.mjs` là tệp khung — cần chữ ký người duyệt; bảng tên màn (nay là `apps/web/src/i18n/man.ts`) nối thêm vào dòng chữ ký cũ; `docs/huong-dan/kho-van-hanh.md` đổi tiêu đề không chữ ký | R-SIG-3, R-SIG-7 | nhắc | Chữ ký mới trên dòng riêng; người duyệt thêm chữ ký khi duyệt PR |

### E. Giao diện, thuật ngữ

| Mã | Lệch | Căn cứ | Mức | Sửa |
|---|---|---|---|---|
| RS-22 | Xưng hô / chữ tắt / tiếng Anh trên màn: "Nhiệm vụ **của tôi**", "Việc của tôi", "**Bạn** chưa có…", "cửa hàng của bạn"; "**SKU**" (màn đếm, KK02, cả câu báo lỗi của API và kết luận gửi KHO02); "**SLA**"; mã "**KPI-01…**" làm tiêu đề cột / chú thích ô; "**KSNB**", "**Dashboard**" trong tên nhóm menu và tên quyền (hiện ở HT12); "ĐẾM LẦN HAI" viết hoa; nút hiện "`KK:<mã>`", đường dẫn "`<mã> @ <CN>`" | ERP_GLOSSARY §1.1, §1.4, §1.9; 16-thuat-ngu A5 | nhắc | "Nhiệm vụ được giao", "Lần đếm", "mã hàng / mặt hàng", "thời hạn xử lý", tên chỉ số (mã để ở chú thích khi rê chuột), "kiểm soát nội bộ", "Tổng quan"; viết thường + nhãn; mã nhiệm vụ trơn |
| RS-23 | Hướng dẫn `docs/huong-dan/kiem-ke-ksnb.md` lệch màn: "bấm **Thêm**" (nút là "Tạo nhiệm vụ"), đề mục ghi "Kế toán" (phiếu ghi Cửa hàng trưởng), "phiếu kiểm kê kho" (màn ghi biên bản kiểm kê nháp), "tra thêm SKU"; thiếu Tạo cảnh báo, Quét cảnh báo, lưu ý không bấm *Lấy lại số tồn* ở KHO02 | HUONG-DAN-LAM-VIEC (hướng dẫn khớp màn) | nhắc | Viết lại sau khi xong 2b / 2c |
| RS-24 | Màu viết cứng (`#c62828`, `#00796b`…), biểu đồ cột dựng bằng nút có style riêng; KSNB01 thiếu nút Làm mới, bảng chưa `gon` | PHASE-047 80 / SC-UI-4 (không chặn) | ghi chú | Dùng lớp / biến màu của khung; thêm `lamMoi`, `gon` |

**Thực tế chung của dự án, không sửa riêng ở module này:** không có khoá ngoại `tenant_id → tenants`; lưu `branch_code` thay `branch_id`;
SQL viết tay thay Kysely; bảng module không khai trong `schema-catalog.ts`; khuôn trả về `z.record`; vai `staff` chưa có trong bảng vai R-TEN §2.

**Đã đạt khi rà:** RLS bật + ép buộc mọi bảng, COMMENT tiếng Việt đủ bảng / cột; chỉ đọc lõi qua `bizcity_read` (khai đủ 8 khung nhìn), không ghi
bảng lõi, không ghi sổ; SQL tham số hoá; tiền `numeric(18,2)` + làm tròn; mọi action có quyền, action ghi có khoá chống ghi trùng; kiểm phạm vi
chi nhánh; không dùng hộp xác nhận / thông báo của trình duyệt, màn danh sách theo khuôn `ThanhDanhSach` + `DataGrid gon`; mỗi hộp thoại có
`*.failure-map.json`; đủ chữ ký người đóng góp; không nhắc phần mềm khác.

## 3. Ngoài phạm vi đợt này

- Cảnh báo "Huỷ hoá đơn bất thường" (thu ngân), KPI-04, KPI-07: chưa có khung nhìn đọc dữ liệu bán / nhận hàng NCC cho module — để đợt sau.
- Thẻ Nhập hàng / Điều chỉnh tồn / Cận hạn / Thu ngân ở KSNB02: "Giai đoạn sau" như bản thiết kế.
- Giao cảnh báo cho người khác (chỉ Trưởng KSNB): nút có, đang khoá như bản thiết kế.
- Xuất PDF biên bản: dùng in của KHO02.
- Phiếu xuất điều chỉnh chưa có ảnh đính kèm, bước duyệt, hay người lập trên sổ kho: chưa làm cảnh báo "huỷ không có ảnh / biên bản" và "người lập tự duyệt"; KSNB04 không hiện người lập phiếu XDC (mở BH06 để xem). Cần module `xuat-dieu-chinh` bổ sung trước. <!-- [2026-12-22 09:35 AM kiennt] NT-KHO-020 — giới hạn phần xuất huỷ (đóng góp) -->
- Giao cho: **Cửa hàng** (mặc định — ai có quyền đếm ở cửa hàng cũng thấy trên máy bán và cùng đếm; lần hai do người chưa đếm lần một nhận khi ghi được số đầu tiên) hoặc **Người đếm cụ thể**.
- Người đếm cụ thể: chọn trong những người **đang có quyền** `count-entry-create` tại chi nhánh theo HT12 (vai trò toàn đơn vị, hoặc gán tại chi nhánh / vùng; trừ người bị Cấm, tài khoản đã khoá), không cần họ mở màn Đếm trước. Module không đọc bảng tài khoản của lõi, chỉ hỏi qua lệnh nội bộ `access.permission.people`. Giao nhiệm vụ và giao đếm lần hai đều kiểm lại quyền. <!-- [2027-01-02 09:25 AM kiennt] NT-KHO-020 — thay danh sách người đã mở màn Đếm (đóng góp) -->
- Chuẩn chứng từ chưa làm ở đợt này (các module khác cũng chưa làm): khai trạng thái bằng workflow YAML ánh xạ 6 nhóm (STD-DOC-3, -4), cấp số bằng `nextNumber` thay `code_counters` (STD-DOC-6). <!-- [2026-12-22 03:10 PM kiennt] NT-KHO-020 — ngoài phạm vi chuẩn hoá (đóng góp) -->
- KHO02 chưa có trường nguồn trên biên bản (mở được nhiệm vụ từ chính màn KHO02) và chưa giữ khoá kho trong lúc đếm (R-WF-12): cần phiếu riêng của phân hệ Kho. Nút *Lấy số tồn* ở KHO02 giữ nguyên các dòng do nhiệm vụ gửi sang (tồn đã chụp và số đếm).

## 4. Ca nghiệm thu

| # | Ca | Kết quả mong đợi |
|---|---|---|
| 1 | CHT tạo nhiệm vụ, bấm Đề xuất theo rủi ro, chọn người đếm, Giao | Mã KK-<CN>-<yyMMdd>-NN; trạng thái Đã giao; nhật ký "Giao nhiệm vụ" |
| 2 | Thêm SKU đang ở nhiệm vụ mở khác | Báo "SKU … đang nằm trong nhiệm vụ …, không thể thêm." |
| 3 | Chọn Người đếm cụ thể, giao khi chưa chọn ai | Báo "Vui lòng chọn ít nhất một người đếm." |
| 4 | NV mở Đếm, quét mã, nhập 2 thùng 3 lẻ (thùng 12) | Lưu 27; màn không có số tồn sổ; nhiệm vụ Đang đếm |
| 5 | Quét lại mã đã đếm → Cộng thêm / Đếm lại | Số mới = cộng / thay; nhật ký ghi rõ lựa chọn |
| 6 | Mất mạng, đếm 3 mã, có mạng | Báo "Đã lưu trên máy…"; có mạng gửi 3 dòng; gửi lặp không ghi hai lần |
| 7 | Nộp khi còn mã chưa đếm | Chặn, báo còn N SKU; đánh dấu "Không tìm thấy hàng" = đếm 0 |
| 8 | Nộp có dòng vượt ngưỡng | Chờ đếm lần hai; CHT chọn người đếm lần hai (không có người đếm lần một trong danh sách) |
| 9 | Người đếm lần hai lưu không ảnh | Chặn "Vui lòng chụp ảnh vị trí hàng trên kệ trước khi lưu." |
| 10 | Người đếm lần hai không thấy số sổ / số lần một | API đếm không trả các số đó |
| 11 | CHT ở KK06 bấm vào ô số đếm | Không sửa được; trả lại dòng có lý do → Đang đếm |
| 12 | CHT chốt | Khoá số đếm; có lệch → Đã chốt, không lệch → Hoàn thành; tỷ lệ lệch tháng > 1% → cảnh báo Cao |
| 13 | KK07 gửi khi thiếu nguyên nhân / giải trình | Chặn MSG-KK-11 / AC2 |
| 14 | KK07 gửi đủ | Lập biên bản KHO02 nháp, nhiệm vụ Hoàn thành; mỗi dòng "Nghi thất thoát" sinh cảnh báo Cao |
| 15 | KSNB nhận xử lý → yêu cầu giải trình → CHT giải trình → kết luận không lý do | Chặn MSG-DB-01; có lý do thì Đã kết luận, lịch sử đủ bước |
| 16 | KSNB01 → bấm cửa hàng → SKU → chứng từ | Đi tới KSNB02 → 03 → 04 trong 3 lần bấm; KSNB04 có nhật ký thao tác |
| 17 | Quét cảnh báo khi có lô còn ≤ 7 ngày | Một cảnh báo Trung bình cho mỗi cửa hàng; quét lại không sinh lặp |
| 18 | Lập 2 phiếu BH06 lý do `XHH01` và 1 phiếu `XSD1` ở CH, mở KSNB02 thẻ Xuất huỷ / dùng nội bộ <!-- [2026-12-22 09:35 AM kiennt] NT-KHO-020 — ca xuất huỷ (đóng góp) --> | Nhóm Huỷ 2 phiếu, Dùng nội bộ 1 phiếu, giá trị = Σ số lượng × giá vốn tháng; KPI-11 ở KSNB01 khớp |
| 19 | Huỷ một phiếu `XHH01` ở BH06, mở lại thẻ | Phiếu đã huỷ không còn tính; KPI-11 giảm tương ứng |
| 20 | Tỷ lệ huỷ tháng của CH > 0,5%, bấm Quét cảnh báo hai lần | Một cảnh báo "Huỷ vượt ngưỡng" mức Trung bình (> 1,0% thì Cao); lần quét thứ hai không sinh thêm |
| 21 | Chốt kiểm kê có dòng Sữa tươi lệch thiếu, sau đó lập phiếu huỷ Sữa tươi, Quét cảnh báo | Cảnh báo Cao "Huỷ / ghi mất mặt hàng vừa kiểm kê lệch thiếu", truy vết tới phiếu XDC và nhiệm vụ kiểm kê |
| 22 | Khai định mức dùng nội bộ 1.000.000 đ / tháng, xuất dùng nội bộ 1.200.000 đ, Quét cảnh báo | KPI-12 = 120%; cảnh báo Trung bình "Dùng nội bộ vượt định mức"; đổi định mức có ghi nhật ký |
| 23 | Lập phiếu lý do `XHH02`, Quét cảnh báo | Cảnh báo Rà soát "Ghi mất hàng ngoài kiểm kê" cho đúng phiếu đó |
| 24 | Người không có quyền `control-read` (vd. nhân viên kiểm kê) gọi API thẻ Xuất huỷ / dùng nội bộ; người có quyền nhưng phạm vi chỉ CH01 | Bị từ chối; người phạm vi CH01 chỉ thấy phiếu CH01 |
| 25 | Nhiệm vụ có mặt hàng theo lô (2 lô có tồn) — NV quét mã <!-- [2026-12-22 03:10 PM kiennt] NT-KHO-020 — ca chuẩn hoá (đóng góp) --> | Màn đếm hiện 2 lô (số lô, HSD), không hiện tồn; nhập số từng lô; tồn sổ chụp theo lô |
| 26 | Đếm thấy lô thứ ba không có trên sổ, bấm Thêm lô | Dòng lô mới, theo sổ = 0; KHO02 nhận dòng `newLot` |
| 27 | Lô A thiếu 2, lô B thừa 2 (tổng mã khớp) | Không phải đếm lần hai (GĐ-01 theo tổng); KHO02 có 2 dòng lô: A −2, B +2 |
| 28 | Nhập Không đủ chất lượng 3 trên dòng đếm 10 | KHO02 dòng đó `poorQty` 3; nhập 11 > 10 bị chặn |
| 29 | KK07 chọn "Thừa thuộc doanh nghiệp" cho dòng thiếu | Chặn như KHO02 (sai chiều) |
| 30 | KK07 chọn "Chưa rõ" không giải trình; đánh dấu Nghi thất thoát không giải trình | Chặn cả hai; đủ thì lưu, mỗi lần lưu có một phiên bản xem lại được |
| 31 | Gửi, lỗi mạng sau khi KHO02 đã lập, bấm Gửi lại | Không sinh KHO02 thứ hai; nhiệm vụ ghi đúng biên bản đã lập (số = mã nhiệm vụ), Hoàn thành |
| 32 | KHO02 từ chối khi gửi (vd. kỳ khoá) | Nhiệm vụ không đổi (Đã lập giải trình), báo lỗi của KHO02; sửa rồi gửi lại được |
| 33 | Hàng ngoài danh sách: 1 mã có trong danh mục (Đưa vào biên bản), 1 mã lạ | KHO02 có dòng thêm cho mã có danh mục (theo sổ 0); mã lạ nằm ở kết luận; chọn Bỏ qua thì phải có lý do |
| 34 | Mở KSNB04 của nhiệm vụ đã gửi | Có liên kết tới biên bản KHO02 và ngược lại (`documents.links`); ảnh đếm lần hai xem ở đính kèm |
| 35 | Kế toán ghi nhận chênh lệch ở KHO02, mở lại KK01 | Cột Biên bản KHO02 đổi Nháp → Đã ghi nhận chênh lệch; KPI-06 giảm |
| 36 | Kiểm tra CSDL sau khi chạy migration | Bảng tiếng Anh như CH-11, không còn bảng ảnh riêng; mọi bảng / cột có COMMENT tiếng Việt, `tenant_id`, RLS |
| 37 | Người chỉ có quyền `giai-trinh`, gán CH01, mở menu Kho → Kiểm soát nội bộ | Chỉ thấy KSNB06, không thấy KSNB01 / KSNB05; danh sách chỉ có cảnh báo CH01 đang chờ hoặc đã gửi giải trình; không thấy ghi chú xác minh, kết luận; gửi xong cảnh báo về Đang xác minh ở KSNB05 |
| 38 | Giao cho Cửa hàng, hai người cùng đếm trên máy bán | Cả cửa hàng thấy nhiệm vụ, cửa hàng khác không thấy; số người khác vừa đếm không bị đè (phải chọn Cộng thêm hoặc Đếm lại); người đã đếm dòng lệch nhiều không đếm được lần hai; biên bản ghi tên những người đã đếm |
| 39 | Máy bán bán 2 hộp, chưa chốt ngày; cửa hàng đếm đúng số còn trên kệ <!-- [2026-12-23 01:46 PM kiennt] NT-KHO-020 (đóng góp) --> | Không báo thiếu: tồn sổ đã trừ 2 hộp chờ chốt ngày. Đơn đã huỷ, đơn của kho / cửa hàng khác không tính. Chốt ngày sau đó không làm lệch lại |
| 40 | KHO02 → **Lấy số tồn** khi còn đơn máy bán chờ chốt ngày <!-- [2026-12-23 02:24 PM kiennt] NT-KHO-020 (đóng góp) --> | *Theo sổ* đã trừ đơn chờ, đúng lô sẽ xuất khi chốt; thông báo ghi số chứng từ đã tính. Chốt ngày xong lấy lại: số không đổi. Dòng do nhiệm vụ kiểm kê gửi sang giữ nguyên tồn chụp và số đếm |
| 42 | Người lập tự đếm nhiệm vụ của mình, mở đối chiếu khi đang đếm <!-- [2026-12-30 09:43 AM kiennt] NT-KHO-020 — rà soát lô-gic (đóng góp) --> | Chỉ thấy tiến độ; nộp xong thấy tồn sổ và chênh lệch. Kiểm soát nội bộ không đếm thì thấy số |
| 43 | Huỷ nhiệm vụ: chưa đếm; đếm khớp; đếm thiếu | Hai trường hợp đầu không báo; đếm thiếu sinh cảnh báo kèm lý do huỷ |
| 44 | Gửi biên bản không có trong Kho, sai số chứng từ, hoặc số đếm khác số đã chốt | Chặn, nhiệm vụ giữ Đã lập biên bản; biên bản đúng thì Hoàn thành |
| 45 | Kết luận cảnh báo tháng rồi chốt nhiệm vụ khớp | Không sinh lại cảnh báo; chốt nhiệm vụ có lệch thì sinh |
| 46 | Dòng thừa chọn Nghi thất thoát | Màn không cho chọn, máy chủ chặn |
| 47 | KPI-08 khi có nhiệm vụ nháp, chưa tới hạn, quá hạn chưa chốt | Hai loại đầu không tính; quá hạn chưa chốt kéo tỷ lệ xuống |
| 48 | Người được gán hai chi nhánh mở KK01, KSNB01, KSNB05 | Thấy cả hai chi nhánh; chi nhánh ngoài phạm vi bị chặn |
| 49 | Cửa hàng bán 5 hộp giữa hai lần đếm | Lần hai so với tồn lúc đếm lần hai, không báo thiếu 5 |
| 50 | Đếm lúc mất mạng, cửa hàng bán 4 hộp rồi máy mới gửi | So với tồn ở lúc đếm, không báo thừa 4 |
| 51 | Kiểm soát nội bộ mở KSNB01, tab Phiếu kiểm kê <!-- [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê (đóng góp) --> | Thấy mọi phiếu trong kỳ và từng dòng đếm (người, lúc, thiết bị, hai lượt đếm, hàng ngoài danh sách); lọc cửa hàng, xuất được; nhấp đúp xem ảnh và nhật ký, không có nút xử lý. Phiếu mình đang đếm không hiện số; quá 5.000 dòng thì báo bảng chưa đủ |
| 52 | Mở KSNB01, lọc theo khu vực rồi theo nhóm hàng <!-- [2026-12-30 03:51 PM kiennt] NT-KHO-020 — màn đếm và KSNB01 theo ảnh thiết kế (đóng góp) --> | Ô chỉ số, biểu đồ cửa hàng, cảnh báo và mặt hàng lệch đổi theo bộ lọc. Khu vực lấy theo đơn vị cấp trên của cửa hàng. Lọc theo nhóm hàng thì KPI-06, KPI-08, KPI-10 để trống vì không tính được theo nhóm |
| 53 | Mở KK02, chọn chi nhánh, chọn Người đếm cụ thể <!-- [2027-01-02 09:25 AM kiennt] NT-KHO-020 — người đếm theo HT12 (đóng góp) --> | Hiện mọi người đang có quyền đếm tại chi nhánh kèm vai trò, kể cả người chưa mở màn Đếm; không có người của chi nhánh khác, người không có quyền, tài khoản đã khoá. Chưa chọn chi nhánh thì nhắc "Chọn chi nhánh trước." |
| 54 | Giao nhiệm vụ cho người không có (hoặc vừa mất) quyền đếm tại chi nhánh | Không giao, báo tên người đó ở ô Người đếm; người đã chọn mà mất quyền vẫn hiện kèm "không còn quyền đếm" để bỏ tích. Lưu nháp vẫn được |
| 55 | Chọn người đếm lần hai không có quyền đếm tại chi nhánh | Không giao, báo ở ô Người đếm lần hai |

## 5. Kết quả

(điền khi nghiệm thu)

## 6. Lịch sử thay đổi
<!-- [2026-12-22 03:20 PM kiennt] NT-KHO-020 — lịch sử thay đổi phiếu (đóng góp) -->

| Ngày | Thay đổi |
|---|---|
| 19/12/2026 | Tạo phiếu theo bản thiết kế "Demo Kiểm kê và Dashboard KSNB"; code module `kiem-ke-ksnb` |
| 22/12/2026 | Đổi tên màn: KSNB01 "Tổng quan kiểm soát nội bộ", KSNB05 "Xử lý cảnh báo kiểm soát" (KHO12 "Kiểm soát vận hành kho"); menu Kho → Báo cáo có nhóm riêng "Kiểm soát nội bộ" |
| 22/12/2026 | Thêm mục 2a — kiểm soát xuất huỷ / dùng nội bộ (KPI-11, KPI-12, XH-01..06, ca 18–24) |
| 22/12/2026 | Thêm mục 2b — chuẩn hoá luồng chứng từ và lưu dữ liệu (CH-01..11, ca 25–36); KK07 thành Giải trình chênh lệch |
| 22/12/2026 | Thêm mục 2c — kết quả rà soát tài liệu / luật dự án (RS-01..24); trạng thái về Nháp, chờ chốt lại |
| 22/12/2026 | CH-11: đổi tên 9 bảng và chỉ mục sang tiếng Anh trong migration `0001` (chưa phát hành); bảng ảnh tạm tên `count_photos` |
| 22/12/2026 | Sửa lỗi khi test trên trình duyệt: RS-01 (nhiệm vụ chưa chốt chỉ hiện tiến độ với người không lập / không kiểm soát), hỏi xác nhận khi nộp kết quả đếm, bố cục hộp Hàng ngoài danh sách, nút Lưu không nhảy khi gõ số, KK01 chuyển sang đường dẫn `/app/kiem-ke-ksnb/ke-hoach` để thẻ đúng tên màn |
| 22/12/2026 | Sửa RS-02 (ảnh chỉ nhận JPEG / PNG thật, một trần 450 KB) và RS-03 (xem cảnh báo cần `ksnb-xem`, không mở cho trợ lý; cửa hàng có lệnh đọc riêng theo quyền `giai-trinh`) |
| 22/12/2026 | Thêm KSNB06 Giải trình cảnh báo — lối vào riêng cho cửa hàng (quyền `giai-trinh`), ca 37; bỏ nhánh cửa hàng khỏi KSNB05 |
| 22/12/2026 | Sửa hai lỗi sắp xếp theo chữ thay vì theo số: thứ tự dòng hàng của nhiệm vụ khi id qua mốc 1000, 10000…; quy cách đếm thùng lấy nhầm quy cách nhỏ (6 thay vì 24) |
| 23/12/2026 | Merge dev: quyền khai ở `modules/phan-quyen/permissions/kiem-ke-ksnb.json`, mã đổi sang tiếng Anh (`kk-xem` → `count-task-read`, `kk-lap` → `count-task-manage`, `kk-dem` → `count-entry-create`, `ksnb-xem` → `control-read`, `ksnb-xu-ly` → `alert-handle`, `giai-trinh` → `alert-explain`); màn khai ở `apps/web/src/screens/kho.ts`. |
| 23/12/2026 | Sửa 4 lỗi khi test màn quản lý: đếm lần hai luôn phải có ảnh mới (không tính ảnh lần một hay ảnh trước khi trả lại); thẻ Đã đếm lần hai hiện đúng số dòng đã đếm; số nhóm A / B / C khớp số SKU đề xuất; chữ báo lỗi ở KK02 mất khi đã sửa ô |
| 23/12/2026 | KK03 đổi tên thành "Đếm kiểm kê", quyền `count-entry-create` thành "Kiểm kê — đếm (nhiệm vụ được giao)" (bỏ chữ điện thoại) |
| 23/12/2026 | Sửa 6 điểm ở màn đếm (KK03–KK05): báo kết quả sau khi nộp; hàng ngoài danh sách bắt buộc số lượng lớn hơn 0 và người đếm xem lại được các dòng đã ghi; nhiệm vụ bị trả lại hiện lý do và mã phải đếm lại (không hiện số cũ); nhiệm vụ quá hạn hiện "Trễ"; nhật ký ghi đúng thiết bị người đếm dùng |
| 23/12/2026 | Thêm cách giao **Cửa hàng** ở KK02 để đếm trên máy bán (ca 38, không đổi bảng dữ liệu); KK01, KK06 ghi "Cửa hàng <mã>" ở cột Người đếm. Màn trên máy bán: phiếu NT-KHO-001 của kho mã POS |
| 30/12/2026 | Gộp `dev`; đổi số phiếu NT-KHO-018 → NT-KHO-020 (số cũ đã dùng cho phiếu nhập tồn khởi đầu); quyền giao theo vị trí; lệnh ghi khai ghế làm việc |
| 30/12/2026 | Sửa lỗi người chỉ được gán một chi nhánh không mở được chi tiết nhiệm vụ, cảnh báo, cửa hàng, chứng từ; chặn dùng quyền ở chi nhánh này để đọc bản ghi chi nhánh khác (ca 41) |
| 30/12/2026 | Rà soát lô-gic, sửa 9 lỗi (ca 42–50): kiểm kê mù với người vừa lập vừa đếm; cảnh báo khi huỷ nhiệm vụ đã đếm lệch; đối chiếu biên bản KHO02 trước khi Hoàn thành; dòng thừa không là thất thoát; KPI-08; cảnh báo tháng lặp; người nhiều chi nhánh; tồn sổ của lần hai và của số gửi muộn; hàng đợi khi mất mạng. Migration `0002`, module 0.2.0 |
| 30/12/2026 | KSNB01 thêm tab Phiếu kiểm kê: kiểm soát nội bộ xem lại mọi phiếu và số đếm của các cửa hàng (ca 51) |
| 30/12/2026 | Màn đếm trên điện thoại và KSNB01 dựng lại theo ảnh thiết kế; KSNB01 thêm lọc khu vực, nhóm hàng (ca 52) |
| 02/01/2027 | Ô Người đếm và người đếm lần hai lấy theo quyền HT12 thay cho danh sách người đã mở màn Đếm; kiểm lại quyền khi giao (ca 53–55). Module 0.5.0, không đổi bảng dữ liệu |
