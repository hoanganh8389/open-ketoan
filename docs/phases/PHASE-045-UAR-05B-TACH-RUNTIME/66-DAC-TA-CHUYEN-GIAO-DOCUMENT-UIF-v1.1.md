# PHASE-045 · 66 — Đặc tả chuyển giao Document Framework & UIF về lõi, bản 1.1 (nguyên văn)
<!-- [2026-12-10 08:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án gửi đặc tả BIZCITY-DOCUMENT-UIF-CORE-TRANSFER-v1.1 ngày 2026-12-10; lưu nguyên văn để tài liệu 70 và open-silk PHASE-005 · 33 có đường dẫn (Q-70-1) -->

> **Nguyên văn**, chỉ hạ tiêu đề gốc một cấp. Phân tích và đề xuất ở [70 §10](70-PHAN-TICH-CHI-DAO-045-046.md#10-bổ-sung-1012-sáng--chỉ-đạo-thêm-của-chủ-dự-án). Phía lõi: open-silk `docs/phases/PHASE-005-KHUNG-UNG-DUNG-KHAI-BAO/33-CHUYEN-GIAO-DOCUMENT-UIF.md`, `docs/adr/ADR-0017-item-serial.md`. Bản chủ có thể chuyển sang bizcity-platform `docs/standard/` khi chủ dự án chốt.

## ĐẶC TẢ TRIỂN KHAI — DOCUMENT FRAMEWORK & UNIVERSAL ITEM FRAMEWORK

**Core Ownership · Zero Core Duplication · End-to-End Continuity**  
Ngày: 09/12/2026 | Bản 1.1 — bổ sung Item Serial | Trạng thái: đề xuất yêu cầu triển khai, trình chủ dự án duyệt  
Phạm vi: `bizcity-platform` → `open-silk` → `open-ketoan`  
Đối tượng: agent kiến trúc, lane phụ trách lõi, nhóm nghiệp vụ và kiểm thử.

## 1. Chỉ đạo và mục tiêu

Document Framework và UIF phải trở thành **hai năng lực nền tảng hoàn chỉnh do OpenSilk sở hữu**, được sử dụng qua UAR và Module SDK. Open-Kế toán là ứng dụng nghiệp vụ tham chiếu, sử dụng bản phát hành của OpenSilk, không duy trì bản framework riêng.

Không chỉ chuyển file, đổi import hoặc khai thêm manifest. Phải chuyển giao đến tận **quyền sở hữu hợp đồng, mã thực thi, migration, điểm ghi dữ liệu, registry, công cụ kiểm chuẩn và bằng chứng**. Sau chuyển giao, ứng dụng mới có thể tạo loại chứng từ, loại vật phẩm và quy trình từ khai báo, tái sử dụng các năng lực đã có, không sửa lõi và không dựng lại hệ thống định danh hay lifecycle.

**One Document Identity. One Item Master. One Identity per Physical Unit. Continuous Lifecycle. Small Core. Unlimited Business.**

Mục tiêu đồng thời:

- Technical Trust: OpenSilk bảo đảm định danh, version, workflow, quyền, transaction, idempotency, liên kết, audit và công cụ chẩn đoán.
- Business/Financial Trust: Open-Kế toán bảo đảm nghiệp vụ mua, bán, tồn, giá vốn, thuế, công nợ, tài sản, khóa kỳ và sổ cái chính xác.
- Không làm phình lõi để bao phủ nghiệp vụ đặc thù; không tạo thêm framework song song.
- Không thay đổi dữ liệu sản xuất, số dư hoặc quy tắc định khoản ngoài phạm vi đã được duyệt.

## 2. Căn cứ và khoảng trống cần xác minh

| Căn cứ đọc được trên repo | Ý nghĩa đối với đề bài |
|---|---|
| `bizcity-platform/docs/standard/BIZCITY-DOCUMENT-v1.md`, bản 1.5.0-draft | Bản chủ hợp đồng chứng từ; thay chuẩn ở platform trước, không tự sửa bản sao app. |
| `open-ketoan/docs/rules/RULE-DOCUMENT-CONTINUITY.md`, ADR-0038, Phase 040 | Đã định nghĩa bốn bảng Document Kernel, sáu nhóm trạng thái, chín vai liên kết, `doc_ref` bất biến; có đường trigger `bizcity_doc_put`/`bizcity_doc_link` và yêu cầu `ctx.documents.*`. Cần làm rõ chủ sở hữu và thống nhất cơ chế ghi. |
| `open-silk/packages/platform/src/core/documents.ts` | Đã có cấp số, version, link, attachment, chữ ký và nhận transaction người gọi. Không dựng Document Engine thứ hai. Cần kiểm tra đủ phần registry, tạo bản ghi chung và lifecycle. |
| `bizcity-platform/docs/standard/BIZCITY-ITEM-LIFECYCLE-v1.md`, bản 1.3.0; golden profiles 1.2.0 | Đã có canon UIF, capability, sáu hồ sơ vàng, bốn nguyên tắc master và chuẩn máy đọc. |
| `open-silk/packages/platform/src/core/item-types.ts` | Đã có registry tiến trình, `defineItemType`, `assertItemCapability`, `itemTransition`, version; cần kiểm chứng persistence, boot/upgrade và đường thực thi thật. |
| `open-silk/tools/kiem-uif-ung-dung.mjs` | Đã có cổng tĩnh AC và sổ nợ, không thay thế test runtime thật. |
| `open-ketoan/docs/uif/10-THIET-KE-KT-2-3-4.md`, `bizcity.item-lifecycle.json` | Thiết kế KT-2/3/4 đã có; manifest có bảy ánh xạ DM20, còn ghi thiếu raw_material và test đường vàng. Phải đo lại trạng thái code mới nhất, không coi tài liệu cũ là bằng chứng chưa làm hoặc đã làm. |
| `open-ketoan/docs/nghiep-vu/48-mot-dinh-danh-seri-item-id.md` | Đã đề xuất `seri_item_id`, `item_serials`, liên kết dòng chứng từ và kế hoạch nâng cấp assets; migration 0223 được báo local, không mặc định đã merge. Phải hợp nhất hướng này với UIF ở OpenSilk; không bê nguyên bảng tài sản có cột kế toán vào lõi. |
| Phase 045–046 Open-Kế toán | UAR và Thin App đang chuyển giao dần; phải phối hợp CLAIMS, không giẫm file, không đảo chủ bảng nền khi chưa qua cổng an toàn. |

Đây là baseline đọc mã/tài liệu, không phải kết quả audit toàn bộ nhánh dev. Agent phải chụp SHA, phiên bản lõi ghim, schema thực tế, các đường ghi, migration hooks và test trước khi triển khai. Mọi đề xuất bổ sung dưới đây phải đối chiếu canon; nếu tên API hoặc cột đã tồn tại thì dùng lại, không tạo tên mới chỉ để khớp tài liệu này.

## 3. Ma trận quyền sở hữu bắt buộc

| Năng lực | Bizcity Platform — chuẩn | OpenSilk — hiện thực | Open-Kế toán — extension |
|---|---|---|---|
| Document identity, type, schema, version | Contract, vectors | Registry, cấp/resolve ID, validate, lưu lịch sử | Khai loại và mapping chứng từ nghiệp vụ |
| Document header, version, link, attachment | Schema/semantics | Chủ schema/migration chung, SDK, access control | Cột/bảng nghiệp vụ thực sự cần, adapter dữ liệu cũ |
| Workflow | Nhóm trạng thái, transition contract | Engine, guard, policy, actor, audit | Điều kiện duyệt, hạn mức, phân quyền nghiệp vụ, điểm nộp sổ |
| Numbering, signature | Hợp đồng | Cơ chế chung, numbering theo scope và chữ ký/audit | Dãy số và yêu cầu pháp lý kế toán |
| Item identity/master | Chuẩn định danh, ownership/feed | Entity Registry/Common Catalog, API, resolver generic | Chủ dữ liệu master của phạm vi được giao, mapping DM20, chính sách mã |
| Type/capability/lifecycle | Golden profiles, schema, acceptance | Registry, kế thừa, validate, version, runtime | Khai cấu hình loại, mục đích và handler miền |
| Item Serial / Unit Identity | Contract định danh đơn vị và quan hệ 1:N | Chủ schema/migration `item_serials`, SDK, cấp/resolve ID, uniqueness, quyền, trace | Khai tracking policy, nghiệp vụ mua/nhập/bán/cấp phát/tài sản; không cấp identity cạnh tranh |
| Item quantity, custody, lot | Contract và semantics | Guard, trace, primitive/port tái sử dụng khi có căn cứ | Kho, giữ tài sản, nghiệp vụ số lượng và định giá theo miền; chủ dữ liệu giao dịch |
| Ledger và kế toán VN | Hợp đồng tích hợp | Port runtime generic, không định khoản | Accounting Kernel, valuation FIFO/FEFO theo chính sách, tax, ledger, rulepacks, kỳ |
| Kiểm chuẩn | Canon + golden vectors | Checker/runtime guard/SDK/template | Test nghiệp vụ thật, đối soát tài chính |

Phân biệt ba khái niệm: **chủ schema/migration** (framework), **chủ bản ghi nghiệp vụ** (app được giao quyền) và **chủ dữ liệu liên app** (theo SPINE). Không suy ra rằng mọi app phải dùng chung database. Không nhập logic kế toán vào `@bizcity/platform`.

## 4. Workstream D — Document Framework

### D0. Audit quyền sở hữu và đường ghi (P0)

Lập `document-ownership-matrix` theo từng bảng, migration, trigger/function, repo/service, endpoint/action, import, module, workflow, quyền và test. Quét cả main/dev, code SQL, trigger, Excel/POS/MCP, worker, lịch sử sổ. Mỗi loại chứng từ có: nguồn bản ghi, `doc_ref`, version, source link, trạng thái, điểm ghi sổ, đường sửa/hủy, chủ schema, chủ dữ liệu, đường ghi trực tiếp, đối tượng sử dụng. Dựa trên Phase 040 ma trận chứng từ hiện có; không khởi tạo bảng việc trùng.

Phân loại KEEP (nghiệp vụ), MOVE (generic), REUSE (lõi đã có), ADAPTER (tương thích tạm), REMOVE (trùng lặp), BLOCKED (thiếu quyết định). Phải chỉ ra đường ghi bypass và số LOC, số tệp, số loại chứng từ đã áp dụng, tỷ lệ bản ghi mồ côi. Không được mặc định bốn bảng hiện đã hoàn toàn do OpenSilk sở hữu.

### D1. Document Identity và registry

- Giữ `doc_ref` theo canonical `<module>.<loại>:<id>` cùng tenant; bảo toàn identity đã phát hành. `business_document_id` là khái niệm định danh bản ghi chứng từ chung: dùng PK hiện có và ánh xạ 1–1 ổn định với `doc_ref`; không tự thêm UUID hoặc một ID cạnh tranh nếu canon/schema chưa yêu cầu. Với tích hợp liên app dùng namespace/authority theo SPINE, không lấy số hiển thị làm identity.
- Mỗi chứng từ độc lập có identity riêng; hợp đồng, PO, phiếu nhập, hóa đơn, thanh toán không dùng một ID chung. Xuyên suốt bằng graph liên kết và ID dòng ổn định; correlation/root chỉ là chỉ mục tra cứu, không thay identity hoặc graph.
- Registry loại chứng từ (tên API đề xuất, kiểm tên hiện hữu) mô tả key, version, schema đầu/dòng, workflow, quyền, numbering, quan hệ, trường bắt buộc và hook/port miền. Khai qua manifest/module/Business Spec. Thêm loại mới tổ hợp năng lực sẵn có không cần sửa core hay DDL framework.
- Số chứng từ có thể đổi theo chính sách được phép, không đổi ID. Trùng số, trùng ref, đồng thời, khác tenant phải có test.

### D2. Một Document Kernel, một điểm ghi có thẩm quyền

OpenSilk sở hữu phần generic của `business_documents`, `document_versions`, `document_links`, `document_attachments` và các primitive chữ ký/cấp số đã có. Audit và chuyển quyền schema/migration cho từng bảng; reuse `documents.ts`, workflow, Action Runtime và Entity Registry hiện hữu.

Thống nhất write boundary: SDK/action gọi primitive lõi trong transaction; trigger legacy `bizcity_doc_put`/`bizcity_doc_link` chỉ là bridge tương thích do framework quản lý hoặc gọi primitive SQL chung, không tồn tại hai bộ quy tắc đồng bộ. Không bỏ trigger trước khi chứng minh mọi nguồn ghi đều qua cổng thay thế. Bảng nguồn nghiệp vụ vẫn có thể tồn tại với khóa/constraint riêng; chỉ một nguồn có thẩm quyền cho từng trường, không dual-write độc lập. Khi có projection, cập nhật transactionally hoặc bằng outbox có đối soát và SLA rõ.

`ctx.documents` phải đủ khả năng tạo/resolve, đọc, lưu version, transition, link, attachment, numbering và lịch sử (tên/chữ ký thực tế xác định ở D0). Module chỉ import từ `@bizcity/module-sdk`/public contract, không ghi SQL trực tiếp vào bảng nền ngoại trừ implementation/adapter được duyệt có test.

### D3. Lifecycle, quan hệ và điểm nộp sổ

- Dùng sáu nhóm hiện có: `draft`, `pending`, `approved`, `in_progress`, `done`, `cancelled`; trạng thái riêng ánh xạ qua workflow khai báo. Lưu nghiệp vụ, vết trao đổi tách riêng, trạng thái kế toán suy từ receipt/ledger. `done` không đồng nghĩa đã ghi sổ.
- Nội dung thay đổi tăng version + hash; chỉ đổi trạng thái không tăng content version. Concurrent update dùng expected version hoặc guard tương đương; lỗi có mã, audit, actor, request ID.
- Dùng đúng chín vai: `source`, `applies`, `uses`, `ledger`, `settles`, `reverses`, `replaces`, `attachesTo`, `adjusts`. Kiểm đối tượng nguồn/đích, quyền, tenant, cardinality theo loại; không có vòng lặp nguồn trái quy tắc. Không chặn hợp lệ các quan hệ có chiều ngược chỉ vì graph tổng thể có chu trình.
- Khi split/merge nhiều PO/phiếu/hóa đơn: bảo toàn phân bổ dòng, số lượng/giá trị; dùng cơ chế allocation typed hiện có, chỉ bổ sung sau ADR nếu thật sự thiếu. Không dùng `meta` để lưu số tiền quyết định sổ. Cho phép giao/nhận từng phần, trả hàng một phần, nhiều hóa đơn, thanh toán nhiều lần, sửa/đảo có liên kết.
- OpenSilk không ghi sổ. Chỉ gọi accounting port đã đăng ký khi workflow app yêu cầu; Open-Kế toán dùng conformance, khóa kỳ, posting, đảo/điều chỉnh và trả receipt. Đã ghi sổ không sửa đè nội dung lịch sử.
- File gốc lưu hash, quyền tải, archive; file thay là bản mới. Rà soát orphan file khi rollback transaction; dùng cơ chế dọn an toàn có dry-run, không xóa bằng chứng đã tham chiếu.

### D4. Adopt và xóa bản trùng trong Open-Kế toán

Lượt 1: hợp đồng → PO → nhận/nhập → hóa đơn → trả hàng/thanh toán → thanh lý. Lượt 2: bán/POS → xuất → giao → hóa đơn → thu tiền → trả/hoàn. Lượt 3: kho, kiểm kê, điều chuyển, cấp phát, tài sản/CCDC, quỹ, chứng từ kế toán và các loại còn lại theo ma trận Phase 040.

Giữ quy định hợp đồng xuyên suốt (số hợp đồng, `applies` hoặc ngoại lệ có lý do và người cho phép) của R-DOC-CONT, không biến mọi loại chứng từ thành phải có hợp đồng. Với từng lượt: chụp API trước, nối SDK lõi, đổi đường ghi, backfill, đối soát, test hai runtime, xóa bản generic cũ khi không còn caller; ghi PR và evidence.

## 5. Workstream I — Universal Item Framework

### I0. Audit Item Master và UIF

Chụp ma trận `items`, `item_codes`, phân loại theo hiệu lực, DM20/ACC41, danh mục UOM, lot/serial, movement, tài sản/custody, dịch vụ, nguồn mua, ledger; tìm mọi chỗ sinh ID, ghi trạng thái, ghi tồn và dùng enum/cột type để quyết định nghiệp vụ. Đối chiếu `bizcity.item-lifecycle.json`, `bizcity.uif-no.json`, AC-1…AC-6 (và các check hiện hành), KT-2/3/4, golden profiles. Mỗi đường ghi phải chỉ rõ capability, transition, policy, ID nguồn, receipt, điểm kiểm số lượng và quyền.

### I1. Item Master duy nhất và registry có phiên bản

- `item_id` bất biến; mã, tên, barcode, mục đích, nhóm, phân loại hạch toán thay đổi không sinh mặt hàng mới. Variant vật lý khác theo chuẩn Item Master mới có ID khác. Một laptop có thể bán, cấp phát, trưng bày hoặc ghi tăng theo chính sách, không tạo bốn master trùng.
- Type, category, purpose, capability, lifecycle state, accounting classification là sáu chiều độc lập. Một mặt hàng có thể có nhiều mục đích/instance; không áp đặt một trạng thái vòng đời duy nhất cho toàn bộ SKU đang ở nhiều kho/lô/người giữ.
- Tận dụng `item-types.ts`, Common Catalog, Entity Registry và contract golden profiles; OpenSilk sở hữu generic type registry, capability registry, policy/transition validation, kế thừa, giới hạn độ sâu, chống vòng lặp, custom fields typed và version/effective date. Chỉ đăng ký capability mới bằng extension có hợp đồng/test, không nhúng SQL/tài khoản/mã tùy ý trong config.
- Registry boot phải xác định được bản version cũ sau restart, upgrade, restore, disable module; không dùng version latest để diễn giải chứng từ lịch sử. Nếu cần persistence cho loại do người dùng khai qua UI, dùng Common Catalog/config có version đã có hoặc ADR; không tạo registry DB cạnh tranh.
- Master data liên app: nguồn chủ phát changefeed; app nhận projection/đề nghị qua API. Không đồng bộ bằng shared DB hoặc cấp item_id lại cho cùng đối tượng. Mapping external ID có scope/source rõ ràng.

### I2. Lifecycle Runtime thực thi thật

Dùng `loadItemTypes`, `assertItemCapability`, `itemTransition`, `recordItemSteps` và `registerItemStepEvent` theo API đã phát hành/được kiểm chứng. Nếu thiếu export hoặc hành vi, bổ sung tối thiểu tại OpenSilk và chụp public API. Không tạo engine UIF ở Open-Kế toán.

Mọi đường ghi nghiệp vụ vật phẩm đi qua action runtime → kiểm quyền/tenant → resolve item/type version → kiểm capability/transition/policy → handler nghiệp vụ → ghi chứng từ/link/movement hoặc receipt trong cùng transaction → outbox khi cần. Sự kiện `<module>.item.stepped` sau commit được nhận idempotent; không ghi nhận bước hai lần khi retry. Không tuyên bố ghi sổ đồng bộ giữa hai database; giao tiếp liên app phải có outbox/inbox, trạng thái chờ/receipt, đối soát.

Bản ghi vòng đời phải có `tenant`, `item_id`, `type_version`, `purpose`, `doc_ref`, `qty`, `uom` theo canon; xác định type key/phiên bản từ tham chiếu ổn định, bổ sung định danh dòng, location, lot, serial, holder, asset_id, acceptance_ref hoặc production_order theo capability. Cột có kiểu và constraint cho số lượng/giá trị; không gom tất cả vào JSONB. Không sinh bảng `gold_items`, `tool_items`, `service_items` chỉ vì thêm loại. Bảng nghiệp vụ có invariant riêng vẫn được giữ khi cần và có ADR.

### I3. Sáu hồ sơ vàng và mapping nghiệp vụ

Canon hiện dùng `goods`, `raw_material`, `consumable`, `tool`, `fixed_asset`, `service`. “Khác” nếu cần là nhóm/loại khai báo có capability cụ thể, không thay thế raw_material trong bộ test vàng.

| Hồ sơ | Đường kiểm chứng | Invariant đặc thù |
|---|---|---|
| Goods | Mua → nhận → tồn → bán/điều chuyển → khách trả/nhập lại → trả NCC | Bảo toàn lượng theo lô/kho, giá vốn theo rule app |
| Raw material | Mua → nhận → tồn → xuất sản xuất → thành phẩm/hao hụt theo policy | Trace nguồn và lệnh sản xuất; nếu app chưa có sản xuất ghi BLOCKED/N/A có căn cứ, không giả PASS hoặc ép thêm nghiệp vụ sản xuất vào core |
| Consumable | Mua → nhận → tồn → cấp/tiêu hao → điều chuyển/hoàn nếu policy có | Không tồn âm trái policy; phân biệt cấp phát và tiêu hao |
| Tool/CCDC | Mua → nhận → cấp phát → giao người giữ → bàn giao → thu hồi → thanh lý | Trace đơn vị vật lý/người giữ; phân bổ ở app |
| Fixed asset | Mua → nghiệm thu → ghi tăng → sử dụng → điều chuyển → khấu hao → thanh lý | `asset_id`, serial, holder; bảo toàn nguyên giá; kế toán app |
| Service | Mua/bán dịch vụ → nghiệm thu từng phần → sử dụng/cung ứng → điều chỉnh | `acceptance_ref`, không sinh kho/lô giả; ghi nhận theo chính sách |

Phải bám chuyển hợp lệ của từng golden profile/version, không coi bảng minh họa là máy trạng thái mới. OpenSilk test toàn bộ sáu hồ sơ trong framework fixture; Open-Kế toán test những hồ sơ đã hỗ trợ trên DB thật và báo coverage/gap theo chuẩn. App không được tự tuyên bố đạt đủ sáu nếu raw_material còn thiếu.

### I4. Chuyển triệt để Open-Kế toán

Tiếp tục KT-2/3/4 thay vì mở lại thiết kế đã chốt. Đăng ký loại khi boot, nối sự kiện bước và test đường vàng qua cổng ghi thật. Rà từng dòng nợ tĩnh để thay ghi trực tiếp trạng thái bằng SDK; không giảm sổ nợ bằng sửa regex hoặc chuyển file sang chỗ checker không đọc.

Áp dụng thiết kế `assets.source_unit_seq` nếu chưa hoàn thành: một dòng mua nhiều đơn vị có thể sinh nhiều thẻ, unique theo tenant/source event/source line/seq; retry/concurrency không sinh đôi. Chia tiền bằng `allocate`, bảo toàn số lượng và giá trị; giữ nguyên thẻ cũ nhiều đơn vị nếu chưa được duyệt tách, không tự tách khi đã khấu hao. Ghim type version, truy source line mua/nhập và receipt; giá vốn thay đổi sau ghi tăng xử lý bằng chứng từ điều chỉnh theo policy app.

### I5. Item Serial Framework — định danh từng vật phẩm, bảng con của Item Master (P0)

**Yêu cầu bắt buộc:** UIF có bảng phụ `item_serials` thuộc OpenSilk, quan hệ một `item_id` với nhiều `seri_item_id`. `item_id` định danh SKU/model/loại vật phẩm; `seri_item_id` định danh từng đơn vị vật lý cần quản lý độc lập. Dùng chính tên `seri_item_id` theo tài liệu 48 hiện hữu, trừ khi ADR canonical quyết khác; không tạo đồng thời `serial_id`, `seri_item_id` và `asset_id` làm các định danh vật lý cạnh tranh. `asset_id` cũ có thể tồn tại dưới vai trò khóa bản ghi nghiệp vụ tài sản, liên kết với serial, không định danh một vật phẩm thứ hai.

```text
items (Item Master, item_id bất biến)
  1 ── N item_serials (seri_item_id bất biến)
              ├─ chứng từ + dòng nguồn (doc_ref, line_key)
              ├─ nghiệp vụ kho / bán / bàn giao / bảo hành
              └─ hồ sơ tài sản / CCDC của Open-Kế toán (khi áp dụng)
```

**I5.1. Schema ownership và dữ liệu tối thiểu** (tên/kiểu thực tế chốt sau audit schema hiện có và ADR; không tạo bảng trùng):

| Trường / nhóm | Ý nghĩa và ràng buộc |
|---|---|
| `tenant_id` / scope chuẩn | Cùng phạm vi với Item Master; FK composite hoặc guard + constraint tương đương ngăn tham chiếu chéo tenant. |
| `seri_item_id` | ID nội bộ bất biến, ưu tiên ULID theo thiết kế tài liệu 48 nếu tương thích chuẩn. PK/unique theo scope chuẩn. Không sinh lại khi đổi vai trò, mã, kho, người giữ, sửa chữa hoặc bán/trả. |
| `item_id` | FK đến master, bắt buộc đối với vật phẩm mới; một item có 0..N serial. Không chuyển serial sang item khác bằng UPDATE tùy tiện; lỗi ghép mã cần action điều chỉnh có duyệt và audit. |
| `serial_no` | Serial/IMEI/số khung của nhà sản xuất (nullable nếu chưa có); lưu nguyên bản và chuẩn hóa theo quy tắc loại; khác ID nội bộ. Uniqueness theo namespace thích hợp (tenant + nguồn/nhà sản xuất + item hoặc scope loại); không mặc định serial hãng duy nhất toàn cầu. |
| `code` | Mã tem/QR nội bộ dùng tra cứu; cố định theo quyết định tài liệu 48; không đổi khi điều chuyển. Không coi barcode SKU là serial từng chiếc. |
| Nguồn phát sinh | Tham chiếu chứng từ, dòng nguồn, ordinal đơn vị hoặc khóa idempotency; bảo đảm retry/đồng thời không sinh serial đúp. Nếu đã có hệ thống quan hệ dòng chuẩn, reuse thay vì lặp trường. |
| Audit / version | Actor, thời điểm và version/concurrency guard theo cơ chế chung; lịch sử qua document/event runtime. Trạng thái/vị trí hiện tại nếu lưu là projection có authority rõ, không ghi độc lập với movement. |

`item_serials` chỉ giữ định danh và thuộc tính generic thật sự cần dùng chung. Không chứa TK 211/242, nguyên giá, khấu hao, thời gian phân bổ, thuế hoặc quy tắc kế toán VN. Hồ sơ ghi tăng, khấu hao, phân bổ, giá vốn, custody nghiệp vụ và dữ liệu kho thuộc domain thích hợp; dùng port/projection có kiểm chuẩn. Chủ schema không đồng nghĩa mọi ứng dụng dùng chung CSDL; authority và đồng bộ theo SPINE.

**I5.2. Tracking policy:** tách tracking (không theo từng chiếc / theo lô / theo từng chiếc; có thể phối hợp lot + unit khi hợp đồng cho phép), stock mode, item type, mục đích sử dụng, phân loại hạch toán và trạng thái. Không sinh serial giả cho hàng quản lý số lượng, dịch vụ, chi phí trả trước hay CCDC gộp. Một serial chế độ unit luôn biểu diễn đúng một đơn vị; khi số lượng nhập 10, yêu cầu đủ 10 identity riêng trước duyệt/hoàn tất phiếu nhập theo policy đã chốt. Cấp ID qua core ngay khi nhận/nhập kho hoặc lúc đăng ký trực tiếp đối tượng không qua kho; không ép thời điểm ghi sổ cho mọi app. Nếu serial hãng chưa có, cấp ID/tem nội bộ theo policy, không giả mạo số hãng. Một vật phẩm có thể đổi mục đích hàng bán → trưng bày → CCDC → tài sản nếu nghiệp vụ cho phép, giữ nguyên `seri_item_id`; lịch sử vai trò, người giữ, vị trí và giá trị truy được.

**I5.3. SDK và Document continuity:** OpenSilk cung cấp primitive qua public SDK (tên đề xuất: register/resolve/lookup serial, bind-to-document-line, validate unit tracking); gọi trong Action Runtime với tenant, permission, transaction và idempotency. Dùng `recordItemSteps`/Document SDK hiện hữu; mỗi quan hệ đơn vị–dòng chứng từ mang `seri_item_id`, `item_id`, `doc_ref`, `line_key`, step/role và nguồn. Không nhét mảng serial vào chuỗi hoặc JSONB làm nguồn có thẩm quyền. Reuse bảng liên kết dòng/movement/lifecycle đang có; chỉ khi audit chứng minh thiếu mới đề xuất bảng nối generic (ví dụ `item_serial_events`) với ADR, không tạo sổ nhật ký song song với Document Links hay `asset_events`. Có index tra hai chiều theo serial và dòng chứng từ, batch lookup để không N+1. Không dùng một `doc_ref` hoặc serial thay cho định danh dòng.

**I5.4. Chuyển giao assets và dữ liệu cũ:** đối chiếu tài liệu 48, migration 0223, `assets`, `asset_events`, `asset_depreciations`, `asset_allocations`, kho, lot/serial hiện hữu, các khóa cũ và KT-3/4. Thiết kế migration chung của OpenSilk cho cài mới; đối với app hiện hữu, additive backfill giữ ID đã cấp, mapping 1:1 cho thẻ quản lý từng chiếc; tách định danh chung khỏi hồ sơ tài chính, chuyển tham chiếu theo `seri_item_id`. Không bê toàn bộ `assets` sang core bằng đổi tên cơ học; không tạo hai bảng có cùng thẩm quyền định danh. CSDL chưa gắn item phải quarantine/backfill có căn cứ, không ghép chỉ theo tên khi có nguy cơ nhầm model. CCDC gộp/chi phí trả trước giữ cấu trúc nghiệp vụ, không sinh unit serial giả. Chỉ giữ bridge khóa cũ có thời hạn; đối soát tài sản, nguyên giá, khấu hao, phân bổ, HT18 và sổ trước/sau. Tài liệu 48 có quyết định xóa dữ liệu tài sản cũ trong bối cảnh riêng; **đặc tả này không cấp phép xóa bất kỳ dữ liệu thực hoặc lịch sử kế toán nào**. Agent phải xin duyệt riêng nếu cần reset dữ liệu thử nghiệm; migration mặc định bảo toàn dữ liệu.

**I5.5. Test và điều kiện hoàn thành:** (1) một model 100 chiếc, 100 serial riêng, không thêm master; (2) hàng thường 100 đơn vị không sinh serial; hàng theo lô không sinh serial nếu không bật unit; (3) hai thiết bị trùng serial hãng trong phạm vi không hợp lệ bị chặn, scope hợp lệ không bị chặn nhầm; (4) nhập thiếu/thừa/trùng serial, sai item, sai tenant bị từ chối atomic; (5) nhận từng phần, điều chuyển, bán, trả hàng, bảo hành, cấp phát, ghi tăng, thu hồi, thanh lý cùng identity, trace hai chiều qua từng dòng; (6) retry, hai phiên nhập đồng thời, rollback, outbox replay không sinh đôi hoặc bán hai lần; (7) 10 chiếc cùng dòng mua tách thẻ đúng, tổng lượng/giá trị không đổi, khấu hao/phân bổ không đúp; (8) đổi purpose/type/holder/kho không sinh ID mới; (9) nâng cấp và restore giữ ID, 0 orphan, 0 lệch sổ; (10) app ngoài kế toán dùng bảng và SDK từ release OpenSilk, không import kế toán. Checker bắt ghi tắt và identity cạnh tranh. Mọi kết quả lưu Evidence Ledger; test chưa chạy = UNKNOWN.

## 6. Workstream X — Document × UIF × Accounting Continuity

Đây là cổng quan trọng nhất. Hai framework không được phát triển như hai silo.

```text
Module / UI / API / MCP / Import / POS
              ↓ same action
OpenSilk UAR + Action Runtime
  ├─ Document identity / version / workflow / links
  ├─ UIF master / serial unit identity / type / capability / transition
  └─ transaction / guard / outbox / audit
              ↓ registered domain handler / accounting port
Open-Kế toán: kho, tài sản, thuế, giá vốn, Accounting Kernel
              ↓ receipt + link
Document graph + item journey + ledger trace (đọc hai chiều)
```

Từ bút toán/receipt hoặc movement truy về chứng từ, phiên bản, dòng nguồn, item, type version, lô/serial/người giữ; từ hợp đồng hoặc item truy được các chứng từ con, movement, phần giá trị đã ghi, còn lại, điều chỉnh và chứng từ thanh lý. Không ghi graph riêng cho UIF nếu `document_links` đã đáp ứng; không suy lại giá lịch sử từ master hiện tại.

**Kịch bản nghiệm thu liên framework:** mua 100 laptop cùng model, 60 để bán, 20 cấp phát, 10 trưng bày, 10 ghi tăng. Một `item_id`, 100 `seri_item_id` riêng nếu fixture bật quản lý từng chiếc, các chứng từ và dòng riêng, số lượng phân bổ đúng, loại/mục đích có version; hồ sơ tài sản/CCDC tham chiếu cùng serial khi cần. Nhận từng phần, điều chuyển giữa hai shop, bán và trả một phần, bàn giao nhân viên, thu hồi, thanh lý; kiểm trace hai chiều, giá trị theo rule app và không trùng posting. Chạy thử replay, hai actor đồng thời, lỗi trước commit, lỗi sau commit trước publish, khóa kỳ và sai tenant. Đây là fixture đề xuất, không áp đặt tất cả laptop đều thỏa điều kiện ghi nhận tài sản kế toán.

## 7. Migration và chuyển quyền sở hữu schema

1. Chụp inventory bảng/cột/constraint/RLS/index/trigger/function, migration checksum, owner, quyền và dữ liệu trước chuyển; ghi mapping migration nguồn core/app/module. Không sửa migration đã áp.
2. Lõi nhận DDL generic cho cài mới. App legacy nhận migration additive hoặc đánh dấu đã có qua cơ chế `CORE_COVERED_BY_KETOAN`/migration hooks hiện hành chỉ sau khi kiểm schema tương đương. Không đánh dấu đã chạy khi cấu trúc thiếu. Cấm tạo bảng song song để dễ chuyển.
3. Backfill idempotent theo lô, checkpoint, dry-run và báo mismatch. Dữ liệu không map được đưa vào danh sách xử lý, không tự bịa ID, type, source, receipt. Không ghi lại sổ đã khóa.
4. Kiểm thử DB mới, DB nâng cấp từ bản phát hành cũ, bản sao dữ liệu đã ẩn danh, backup/restore, chạy migration hai lần và lock/concurrency. Kiểm số dư, số lượng, số chứng từ, hash/version/link, nguyên giá/khấu hao trước/sau bằng digest có chuẩn hóa và allowlist trường kỹ thuật.
5. Chuyển đường ghi có kiểm soát: chỉ một authority tại một thời điểm; bridge legacy có deadline và điều kiện gỡ, rollback tương thích; không hai dispatcher hoặc writer độc lập. Khi đạt cổng, xóa bản app generic, giữ adapter mỏng nếu còn caller hợp lệ. Sau cutover không tự rollback về writer cũ nếu không đối soát.
6. Phối hợp S046-10 (26 bảng nền), Phase 045 B4/G4/B6 và release pin. Chỉ chủ dự án duyệt lịch cutover production; không dùng tài liệu này làm quyền chạy migration production.

## 8. Master Checklist đề xuất (không tự chiếm số Phase)

| ID | Việc | Chủ trì | Cổng nghiệm thu |
|---|---|---|---|
| DU-00 P0 | Audit và baseline ownership/diff/DB/test | Cả 3 repo | Ma trận đầy đủ, SHA, gap, blocker, CLAIMS |
| DU-D1 P0 | Chuẩn hóa Document identity/registry, public contract | Platform + Silk | ADR, schema/vectors, fixture loại mới |
| DU-D2 P0 | Một write boundary + migration ownership | Silk + Ketoan | Không hai writer; diễn tập DB mới/cũ |
| DU-D3 P0 | Version, workflow, link, trace, posting port | Silk + Ketoan | Negative/concurrency/rollback + test hợp đồng |
| DU-I1 P0 | Type/capability/policy registry + version persistence | Silk | Load/upgrade/restore, khai loại mới không sửa lõi |
| DU-I5 P0 | Item Serial: schema ownership, SDK, liên kết dòng và tracking policy | Platform + Silk + Ketoan | 1:N, unit/lot/quantity, chống trùng, trace, migration không lệch sổ |
| DU-I2 P0 | Lifecycle SDK, event, document link và guard | Silk | Sáu fixture vàng + test bypass/failure |
| DU-A1 P0 | Adopt mua/kho/bán/POS vào hai framework | Ketoan | Golden end-to-end, ledger digest, giảm nợ |
| DU-A2 P1 | Adopt tài sản/CCDC/vật tư/dịch vụ và loại còn lại | Ketoan | KT-2/3/4, coverage theo hồ sơ, trace |
| DU-X1 P0 | Integrated continuity + UAR parity | Cả hai | B4a/b/c, zero regression mới, không lệch sổ |
| DU-X2 P1 | App tham chiếu ngoài kế toán + template | Silk + app thứ hai | Dùng package phát hành, không import kế toán |
| DU-R P0 | Xóa code trùng, chốt public API, evidence, release | Cả 3 | Checker strict, owner map, release gate |

Thứ tự: DU-00 → thiết kế/ADR → framework test → release OpenSilk → pin một version tại app → adopt từng slice → parity/digest → xóa bản trùng → evidence. DU-I5 phải chốt schema/identity trước khi adopt các luồng quản lý từng chiếc DU-A1/A2; phối hợp KT-3/4 và tài liệu 48. D và I có thể song song khi không đụng cùng schema/CLAIMS; ưu tiên vertical slice chạy được sớm. Không chờ hoàn thành UI mới để chạy headless tests. Việc đã có trong Phase 040, UIF-KT, Phase 045–046 phải liên kết hoặc mở rộng task cũ, không tạo hai roadmap cạnh tranh.

## 9. Cổng nghiệm thu và thước đo bắt buộc

| Gate | Thước đo | Điều kiện đạt mục tiêu |
|---|---|---|
| G-DOC1 | Loại chứng từ đã onboard / toàn bộ loại trong inventory | 100% phạm vi đã duyệt; loại loại trừ có ADR |
| G-DOC2 | Bản ghi có identity ổn định, version/link hợp lệ | 100%; zero orphan bất hợp lệ và zero duplicate |
| G-DOC3 | Đường ghi bypass / bản generic trùng | 0 ngoài adapter tạm được duyệt; khi kết thúc 0 adapter dư |
| G-UIF1 | Action vật phẩm qua SDK / toàn bộ action thuộc phạm vi | 100%; không chỉ kiểm UI |
| G-UIF2 | Golden profile test runtime | Core 6/6; app báo số thực theo hồ sơ, không gọi đủ nếu thiếu |
| G-SERIAL1 | Serial có item master hợp lệ; ID ổn định; uniqueness và đúng số đơn vị theo policy | 100% phạm vi unit đã duyệt; 0 orphan, 0 ID cạnh tranh, 0 serial giả |
| G-SERIAL2 | Trace từng chiếc qua dòng chứng từ, movement, custody và hồ sơ tài chính nếu áp dụng | 100% fixture; 0 sinh đúp/chiếm dụng đúp; 0 lệch lượng, giá trị hoặc lịch sử |
| G-UIF3 | Vi phạm AC và `bizcity.uif-no.json` | Không tăng từng PR; cuối kỳ strict zero trong phạm vi đã duyệt, không bỏ check |
| G-X1 | Tỷ lệ trace hai chiều đến nguồn và receipt (khi phải ghi sổ) | 100% mẫu golden và tập audit đã định nghĩa |
| G-X2 | Digest CSDL trước/sau & old/UAR | 0 lệch bất biến tài chính, số lượng; 0 hồi quy mới; ghi rõ test chưa đi qua UAR |
| G-CORE | Quyền sở hữu generic, bản sao, public API | 100% ownership rõ, 0 bản framework song song, 0 import private trái chuẩn |
| G-NEW | Loại chứng từ/vật phẩm mới từ capability hiện có | 0 sửa mã lõi, 0 DDL framework, chạy từ app độc lập bằng release đã ghim |
| G-TRUST | Evidence Ledger, failure ledger, release matrix | Không blocker chưa xử lý ở phạm vi phát hành; SKIP/UNKNOWN không PASS |

Mẫu số được đóng băng tại DU-00, cập nhật có lý do khi thêm nghiệp vụ. Chấm tách: framework implementation, app adoption, data ownership, runtime evidence. Không lấy trung bình để che blocker. Không dùng % LOC đơn thuần làm điểm hoàn thành.

Test bắt buộc: tenant/branch scope; quyền API/MCP; version cũ; idempotency; retry và concurrency; invalid transition; thiếu link nguồn; duplicate receipt; split/merge; partial receipt/return; đổi mã hàng; đổi type/purpose; khóa kỳ; migration lỗi; rollback; backup/restore; crash trước/sau commit; module disable; outbox/inbox replay. Thử mutation hoặc negative fixture chứng minh checker bắt được đường ghi tắt. Kiểm full suite UAR và đường cũ khi còn song song; không nới tiêu chí B4.

Chạy checker hiện có `node tools/item-lifecycle-check.mjs` của platform theo tham số repo; `node tools/kiem-uif-ung-dung.mjs --app <path> --strict` của OpenSilk với `BIZCITY_PLATFORM_DIR` khi cần; selfcheck --strict, public API check, compatibility matrix, script `do-app-mong.mjs`, B4 parity. Agent kiểm help/script thật trước khi chạy. Nếu thiếu CI, lưu local evidence nhưng không coi là CI pass. Không thay đổi baseline để che fail.

Đo tải cho vertical slice: throughput, p50/p95/p99, error rate, thời gian lock, retry, outbox lag, DB/storage footprint, query trace; chạy workload mô phỏng nhiều site/tenant và kịch bản 100.000 đơn/ngày với burst và mix thực tế do chủ dự án duyệt. Không tuyên bố đạt năng lực đó nếu chỉ có benchmark đơn lẻ hoặc load trung bình.

## 10. Evidence Ledger và sản phẩm bàn giao

Tận dụng đường dẫn/cấu trúc ledger hiện hữu. Mỗi PR ghi SHA core/app/platform, phiên bản package, schema hash, config/fixture hash, môi trường, câu lệnh, thời gian, số pass/fail/skip, danh sách case, diff ownership, LOC N/L/C/T/G, migration/digest, rollback, lỗi và hướng xử lý. Lưu report JSON thô + tóm tắt đọc được; không đưa dữ liệu khách hàng hoặc secrets lên GitHub.

Bàn giao: ownership matrix và quyết định ADR; canonical contract diff (nếu cần); migration map; public SDK contract và ví dụ tối thiểu; bảng adoption từng phân hệ; báo cáo test/golden/negative/parity; danh sách nợ/bypass trước sau; evidence/release matrix; hướng dẫn cho app mới và AGENTS.md theo canon. Với mọi API đề xuất phải ghi tên thực tế, version, đường import và ví dụ chạy được, không chỉ pseudocode.

Mỗi PR chỉ làm một slice có claim, phụ thuộc và cổng nghiệm thu; không push --no-verify, không sửa canon riêng tại app. Không kết luận DONE khi chỉ merge tài liệu, core có code nhưng app chưa dùng, migration chưa chạy trên DB nâng cấp, hoặc chưa có evidence.

## 11. Chỉ đạo trực tiếp cho agent

> UIF bắt buộc có `item_serials` do OpenSilk sở hữu, bảng con của Item Master; dùng `seri_item_id` xuyên suốt hàng hóa, CCDC và tài sản, không đưa nghiệp vụ khấu hao/định khoản vào lõi. Hãy nghiên cứu đầy đủ ba repo và xác định hiện trạng theo SHA mới nhất. Mục tiêu là chuyển giao triệt để hai framework từ Open-Kế toán về OpenSilk nhưng giữ nguyên nghiệp vụ, tính đúng của sổ và dữ liệu lịch sử. Trước khi code, lập ownership matrix, xác định điểm ghi duy nhất, phân loại MOVE/KEEP/REUSE/ADAPTER/REMOVE/BLOCKED, đối chiếu canon và CLAIMS. Hãy đề xuất ADR cho mọi thay đổi chuẩn hoặc schema ownership có tác động; không dựng framework, bảng, package hoặc registry thứ hai nếu năng lực hiện tại đáp ứng được. Thực hiện bằng các PR nhỏ, release lõi rồi adopt app, chứng minh bằng test thật, đối soát và evidence. Chỉ xóa bản triển khai cũ khi không còn caller và đã qua cổng parity. Tôn trọng Phase 040, UIF-KT, Phase 045–046, không tự đặt số phase mới. Nghiệp vụ và Accounting Kernel ở Open-Kế toán; cơ chế dùng chung ở OpenSilk; luật và thước đo ở Bizcity Platform. Cuối mỗi slice công bố số đo thực, blocker, nợ còn lại và bước kế tiếp. Không giả PASS.

## 12. Nguồn tham chiếu trực tiếp

- [Bizcity Platform — Document Contract](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-DOCUMENT-v1.md)
- [Bizcity Platform — UIF Standard](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-ITEM-LIFECYCLE-v1.md)
- [OpenSilk — Document runtime](https://github.com/hoanganh8389/open-silk/blob/main/packages/platform/src/core/documents.ts)
- [OpenSilk — Item Type Registry](https://github.com/hoanganh8389/open-silk/blob/main/packages/platform/src/core/item-types.ts)
- [OpenSilk — Module SDK](https://github.com/hoanganh8389/open-silk/blob/main/packages/module-sdk/src/index.ts)
- [OpenSilk — UIF checker](https://github.com/hoanganh8389/open-silk/blob/main/tools/kiem-uif-ung-dung.mjs)
- [Open-Kế toán — Document Continuity Rule](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/rules/RULE-DOCUMENT-CONTINUITY.md)
- [Open-Kế toán — Phase 040](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md)
- [Open-Kế toán — UIF KT-2/3/4](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/uif/10-THIET-KE-KT-2-3-4.md)
- [Open-Kế toán — Tài liệu 48: item_id + seri_item_id](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/nghiep-vu/48-mot-dinh-danh-seri-item-id.md)
- [Open-Kế toán — UIF declaration](https://github.com/hoanganh8389/open-ketoan/blob/main/bizcity.item-lifecycle.json)
- [Open-Kế toán — Phase 046](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md)
- [Open-Kế toán — B4 Parity](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B4-PARITY.md)

**Kết luận:** Chuyển giao thành công khi một app nghiệp vụ mới chỉ cần khai loại, capability, policy, workflow và handler của mình; còn định danh, vòng đời, phiên bản, liên kết và khả năng kiểm chứng được thừa hưởng từ OpenSilk. Đối với kế toán, mọi con số vẫn được bảo vệ bởi Accounting Kernel duy nhất.
