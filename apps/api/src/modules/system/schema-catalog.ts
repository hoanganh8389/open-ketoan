// @bizcity-layer P module-sdk
// [2026-11-08 06:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-19 đợt 1: thêm entity_attributes (0087) và giải thích sáu hàm trigger thuộc tính / tên lúc ghi.
// [2026-11-08 04:07 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-4: thêm entity_codes (0085) và giải thích bốn hàm trigger mã thực thể.
// [2026-11-02 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — thêm accounting_profiles (0049).
// [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — thêm conformance_runs (0051).
// [2026-11-02 05:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — ADR-0016: thêm rulepack_approvals (0053).
// [2026-11-02 02:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — đổi số migration hồ sơ kế toán 0049 → 0050 (main đã có 0049_khoa_dau_but_toan từ PR #18).
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 10:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — tự chẩn đoán L1 / L3, diagnostic_runs, khoá kỳ chặn khi sổ lỗi (PHASES 2.10).
// [2026-10-30 11:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — runtime action defineAction, idempotency, dry-run (PHASES 2.5).
// [2026-10-30 11:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — MCP cho trợ lý AI: POST /mcp, công cụ sinh từ action, xác nhận trước khi ghi (PHASES 2.11, 2.12).
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — chính sách kế toán có phiên bản + ngày hiệu lực (ADR-0009).
// [2026-10-30 10:11 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — gói định khoản cài / xem trước / gỡ: bảng config_packs, cài = phát hành một bản chính sách (ADR-0009 Q-5).
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — danh mục bảng: document_versions, document_links, document_attachments (0045); document_sequences là bộ đếm chung
/**
 * Danh mục bảng: nhóm, tên tiếng Việt, thuật ngữ kế toán, vai trò.
 * Màn "Kiến trúc & Nghiệp vụ" ghép danh mục này với cấu trúc đọc thật từ cơ sở dữ liệu
 * (cột, chú thích, khoá ngoại, trigger). Thêm bảng mới thì khai báo ở đây; bảng chưa khai báo
 * vẫn hiện trong nhóm "Khác".
 */

export interface SchemaGroup {
  key: string;
  label: string;
  /** Vị trí trong dòng chảy kế toán. */
  summary: string;
}

export interface SchemaTableInfo {
  group: string;
  label: string;
  /** Thuật ngữ kế toán tương ứng (nếu có). */
  term?: string;
  purpose: string;
  /** Thư mục code xử lý bảng (apps/api/src/modules/…). */
  module?: string;
}

export const SCHEMA_GROUPS: SchemaGroup[] = [
  // [2026-11-19 12:00 AM Nguyễn Văn Thủy] DB — xếp lại theo sơ đồ Document Kernel → phân hệ → Accounting Kernel (0166, docs/nghiep-vu/26) (đóng góp)
  { key: 'documents', label: '① Sổ chứng từ chung (Document Kernel)', summary: 'Mọi chứng từ ERP, kể cả chưa ghi sổ (hợp đồng, chính sách giá, đơn đặt, đề nghị thanh toán…): đầu phiếu, vòng đời Nháp → Chờ duyệt → Đã duyệt → Đang thực hiện → Hoàn tất, phiên bản, liên kết, đính kèm, số phiếu. Ghi bằng trigger từ bảng phân hệ.' },
  { key: 'modules', label: '② Chứng từ phân hệ (nội dung chuyên môn)', summary: 'Dòng hàng, điều khoản, số liệu riêng của từng loại phiếu (mua hàng, hoá đơn NCC, chuyển kho, đề nghị thanh toán…). Đầu phiếu tự vào ①; duyệt / ghi sổ mới sinh ③.' },
  { key: 'events', label: '③ Sự kiện kế toán (Accounting Kernel, đầu vào)', summary: 'Chỉ chứng từ có sự việc kế toán (đã duyệt / ghi sổ, số dư đầu kỳ, bút toán nhập trong ERP): lưu nguyên bản, có phiên bản, có cờ chờ định khoản. Mọi bút toán đều trỏ về đây.' },
  { key: 'rules', label: '④ Quy tắc định khoản', summary: 'Ánh xạ sự kiện → tài khoản Nợ / Có. Tài khoản không viết cứng trong code mà tra theo thứ tự: lý do → nhóm hàng → loại thuế → hình thức thanh toán → mặc định.' },
  { key: 'ledger', label: '⑤ Sổ cái (chỉ thêm)', summary: 'Bút toán và dòng định khoản. Không sửa, không xoá: sai thì ghi số âm rồi ghi lại; bút toán đảo, trả hàng nối về bút toán gốc ở ledger_links. Số dư theo ngày cập nhật cùng giao dịch.' },
  { key: 'tax', label: '⑥ Sổ hoá đơn và thuế', summary: 'Danh sách hoá đơn bán ra / mua vào tách theo thuế suất; thông tin thuế kế toán bổ sung (kỳ kê khai, khấu trừ); tờ khai GTGT (lần đầu, bổ sung), quyết toán TNDN, thông tin người nộp thuế.' },
  { key: 'sales', label: '⑦ Số liệu bán hàng và kho', summary: 'Mọi lần hàng vào / ra kho (số lượng), giá vốn bình quân; dòng hàng và tiền thu của phiếu bán / trả lại đọc qua bảng ảo từ chứng từ đã định khoản. Dựng lại được từ sự kiện.' },
  { key: 'periods', label: '⑧ Kỳ và khoá sổ', summary: 'Kỳ kế toán theo tháng; khoá theo chi nhánh × loại chứng từ. Kỳ đã khoá thì không ghi, không sửa.' },
  { key: 'assets', label: '⑨ Tài sản và báo cáo năm', summary: 'Thẻ tài sản cố định, công cụ dụng cụ, chi phí chờ phân bổ và số trích từng tháng; phần dài hạn khai cho Báo cáo tình hình tài chính.' },
  { key: 'catalog', label: 'Danh mục', summary: 'Đối tượng mà định khoản nhắc tới: tài khoản, khách hàng / nhà cung cấp, hàng hoá, thuế, hình thức thanh toán, chiều phân tích.' },
  { key: 'platform', label: 'Nền tảng', summary: 'Đơn vị sử dụng, người dùng, khoá API, chi nhánh, nhật ký thao tác.' },
  { key: 'other', label: 'Khác', summary: 'Bảng kỹ thuật hoặc chưa khai báo nhóm.' },
];

export const SCHEMA_TABLES: Record<string, SchemaTableInfo> = {
  // ① Sự kiện
  accounting_events: { group: 'events', label: 'Sự kiện kế toán', term: 'Chứng từ gốc', module: 'documents', purpose: 'Mỗi phiếu nguồn (bán, hoàn, thanh toán khách hàng, nhập, chuyển kho…) là một dòng; payload giữ nguyên JSON đã gửi. doc_key chống trùng khi gửi lại. Cờ: status = pending và posted_version rỗng → mới, chờ định khoản; version > posted_version → đã sửa, chờ định khoản lại; posted / error / cancelled.' },
  accounting_event_versions: { group: 'events', label: 'Phiên bản cũ của sự kiện', term: 'Lịch sử chứng từ', module: 'documents', purpose: 'Bên gửi sửa phiếu thì gửi phiên bản mới; bản trước được cất ở đây để tra lại.' },
  posting_log: { group: 'events', label: 'Nhật ký định khoản', term: 'Nhật ký định khoản', module: 'documents', purpose: 'Mỗi lần nhận, định khoản, định khoản lại, lỗi, huỷ một chứng từ ghi một dòng (bút toán ghi, số bút toán đảo, người làm). Chỉ ghi thêm, không sửa, không xoá.' },

  // ② Quy tắc
  posting_reasons: { group: 'rules', label: 'Lý do nhập / xuất', term: 'Nghiệp vụ', module: 'posting-config', purpose: 'Mỗi lý do (bán, trả lại, tặng, chuyển kho…) chỉ định tài khoản dùng khi định khoản.' },
  // [2026-11-10 09:00 PM Nguyễn Văn Thủy] PHASE-026 — lý do theo màn (0095) (đóng góp)
  // [2026-11-10 05:40 PM Nguyễn Văn Thủy] PHASE-026 — bảng quy tắc định khoản, chương trình bán có hạn mức (0096) (đóng góp)
  program_kinds: { group: 'rules', label: 'Loại chương trình', term: 'Loại chương trình', module: 'sale-programs', purpose: 'KM của NCC, KM của công ty, xả hàng cận date…: điều kiện chung của quy tắc định khoản cho hàng tặng / giảm giá.' },
  sale_programs: { group: 'rules', label: 'Chương trình bán', term: 'Chương trình bán', module: 'sale-programs', purpose: 'Quà tặng / giảm giá trên chính mặt hàng, có thời gian — thay việc sinh mã phụ. Mỗi bản nội dung đăng ký ở sổ chính sách.' },
  sale_program_quotas: { group: 'rules', label: 'Hạn mức chương trình theo cửa hàng', term: 'Hạn mức chương trình', module: 'sale-programs', purpose: 'Số quà được tặng / số được bán giá giảm ở từng cửa hàng và số đã dùng (khoá dòng khi trừ).' },
  sale_program_usage: { group: 'rules', label: 'Lượt dùng chương trình', term: 'Lượt dùng chương trình', module: 'sale-programs', purpose: 'Mỗi dòng bán theo chương trình một dòng; huỷ phiếu thì xoá. Báo cáo quà tặng / hàng giảm giá tính từ đây.' },
  // [2026-11-10 06:30 PM Nguyễn Văn Thủy] PHASE-026 — lô hàng (0098) (đóng góp)
  item_lots: { group: 'rules', label: 'Lô hàng', term: 'Lô hàng', module: 'lots', purpose: 'Mặt hàng + số lô NCC + hạn dùng; giữ tên hàng lúc mua (kê khai bán ra theo tên này kể cả khi danh mục đổi tên).' },
  inventory_lot_moves: { group: 'rules', label: 'Phân lô hàng vào / ra', term: 'Thẻ lô', module: 'lots', purpose: 'Mỗi dòng hàng vào / ra kho chia ra lô: hàng vào theo lô của dòng, hàng ra tự động hạn sớm trước, trả hàng về đúng lô đã bán. Tồn theo lô = cộng số lượng.' },
  // [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 (G4)
  notifications: { group: 'rules', label: 'Thông báo trong ứng dụng', term: 'Thông báo', module: 'system', purpose: 'Core / module gửi tới một người hoặc mọi người có một quyền (nhắc hạn, việc cần duyệt); chỉ thêm, chống gửi trùng theo khoá.' },
  notification_reads: { group: 'rules', label: 'Đã đọc thông báo', term: 'Thông báo', module: 'system', purpose: 'Người nào đã đọc thông báo nào, lúc nào.' },
  rulepack_approvals: { group: 'rules', label: 'Duyệt rulepack tại đơn vị', term: 'Kiểm chuẩn', module: 'conformance', purpose: 'Lượt duyệt / thu hồi rulepack của đơn vị (bản cài tự chủ, ADR-0016): người duyệt kế toán / thuế, phiên bản + băm nội dung rulepack. Đổi gói rulepack thì phải duyệt lại. Chỉ thêm.' },
  accounting_profiles: { group: 'rules', label: 'Hồ sơ kế toán của đơn vị', term: 'Hồ sơ kế toán', module: 'posting-config', purpose: 'Năm tài chính, chế độ kế toán, loại pháp nhân có phiên bản, hiệu lực từ đầu năm tài chính; hồ sơ cũ giữ cho các năm trước. Chưa có dòng = chưa khai, Core không đoán chế độ. Chỉ thêm.' },
  posting_policy_versions: { group: 'rules', label: 'Phiên bản chính sách kế toán', term: 'Chính sách kế toán', module: 'posting-config', purpose: 'Bản chụp cấu hình định khoản kèm ngày hiệu lực: chứng từ định khoản theo bản của ngày hạch toán, nên đổi chế độ không làm đổi số chứng từ cũ. Sửa cấu hình tự chụp bản bổ sung; đổi chế độ thì phát hành. Chỉ thêm.' },
  config_packs: { group: 'rules', label: 'Gói định khoản đã cài', term: 'Gói định khoản', module: 'posting-config', purpose: 'Gói theo ngành (lý do, nhóm hạch toán, tài khoản ngầm định, thuế, hình thức thanh toán) đã cài: cài có xem trước và phát hành một bản chính sách kế toán; gỡ chỉ ngừng dùng mã gói đã thêm mà chưa phát sinh.' },
  product_posting_groups: { group: 'rules', label: 'Nhóm hạch toán hàng hoá', module: 'posting-config', purpose: 'Nhóm hàng quyết định tài khoản doanh thu, giá vốn, kho riêng (ví dụ sữa bột khác đồ dùng).' },
  posting_defaults: { group: 'rules', label: 'Tài khoản ngầm định', module: 'posting-config', purpose: 'Tài khoản dùng khi các tầng trên không chỉ định (phải thu khách, thuế đầu ra…).' },
  closing_rules: { group: 'rules', label: 'Quy tắc kết chuyển', term: 'Kết chuyển cuối kỳ', module: 'closing', purpose: 'Thứ tự đổ doanh thu, chi phí về 911 rồi lãi lỗ về 421.' },

  // ③ Sổ cái
  ledger_entries: { group: 'ledger', label: 'Bút toán', term: 'Bút toán (journal entry)', module: 'ledger', purpose: 'Phiếu cha của bút toán: số liên tục, ngày ghi sổ, chi nhánh, loại chứng từ, số phiếu, trỏ về sự kiện. Một sự kiện sinh một hoặc vài bút toán; content_hash (dấu vân tay) để khi định khoản lại chỉ đảo bút toán có thay đổi.' },
  ledger_lines: { group: 'ledger', label: 'Dòng bút toán', term: 'Định khoản Nợ / Có', module: 'ledger', purpose: 'Mỗi dòng ghi một bên Nợ hoặc Có của một tài khoản. Tổng Nợ = tổng Có trong mỗi bút toán (cơ sở dữ liệu tự kiểm). Chỉ thêm.' },
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] DB — lớp trung gian bút toán gộp theo tài khoản (0134) (đóng góp)
  ledger_entry_accounts: { group: 'ledger', label: 'Bút toán gộp theo tài khoản', term: 'Cộng gộp bút toán', module: 'ledger', purpose: 'Mỗi bút toán × tài khoản × TK đối ứng × đối tượng × bên một dòng (cộng các dòng mã hàng giống nhau), để Nhật ký chung, Sổ cái, sổ chi tiết chế độ Cộng gộp khỏi quét từng dòng mã hàng. Trigger trên dòng sổ giữ đồng bộ.' },
  ledger_balances_daily: { group: 'ledger', label: 'Số phát sinh theo ngày', term: 'Số dư / phát sinh', module: 'ledger', purpose: 'Cộng dồn Nợ / Có theo chi nhánh × tài khoản × ngày × đối tượng, để báo cáo tổng hợp khỏi quét toàn bộ dòng sổ.' },
  document_sequences: { group: 'documents', label: 'Bộ đếm số chứng từ', term: 'Đánh số chứng từ', module: 'documents', purpose: 'Cấp số cho chứng từ lập trong ERP: phiếu kế toán tay, đề nghị thanh toán, phiếu mua hàng, chứng từ của module (ctx.documents.nextNumber). Chỉ Kernel ghi (documentNumbers).' },

  // ④ Thuế
  ledger_links: { group: 'ledger', label: 'Liên kết bút toán', term: 'Bút toán đảo, trả hàng ↔ bút toán gốc', module: 'ledger', purpose: 'Mỗi dòng nối một bút toán mới (đảo, trả hàng, điều chỉnh, quà tặng, thay thế) với bút toán gốc. Chỉ thêm, không sửa, không xoá; mỗi bút toán chỉ bị đảo một lần.' },
  // [2026-12-02 09:00 PM Nguyễn Văn Thủy] HD — khai nhóm các bảng còn thiếu trong danh mục (AI nhận diện 0197, phụ lục / đăng ký hợp đồng, khoá bí mật) (đóng góp)
  contract_appendices: { group: 'catalog', label: 'Phụ lục hợp đồng', term: 'Phụ lục, điều chỉnh hợp đồng', module: 'mua-hang', purpose: 'Điều chỉnh hợp đồng đã duyệt: các dòng thay đổi (trường, cũ → mới), ngày hiệu lực, lý do; Nháp → Chờ duyệt → Đã duyệt (áp vào hợp đồng). Vào sổ chứng từ contract.appendix, liên kết adjusts → hợp đồng (0188).' },
  contract_applications: { group: 'catalog', label: 'Đăng ký thực hiện hợp đồng', term: 'Đăng ký áp dụng hợp đồng theo đơn vị', module: 'mua-hang', purpose: 'Chi nhánh / đơn vị đăng ký thực hiện hợp đồng mua (phạm vi, hạn mức, giá riêng), có duyệt.' },
  ai_cau_hinh: { group: 'platform', label: 'Cấu hình AI', term: 'Cấu hình AI nhận diện', module: 'mua-hang', purpose: 'Bật / tắt AI, nhà cung cấp, mô hình, giới hạn lượt / dung lượng theo đơn vị (0197). Khoá API không ở đây (tenant_secrets, tên ai.api-key).' },
  ai_mau_hoc: { group: 'platform', label: 'Mẫu học AI', term: 'Mẫu học nhận diện văn bản', module: 'mua-hang', purpose: 'Gợi ý cho AI đọc đúng văn bản quen theo phạm vi (MST, đối tác, loại văn bản, từ khoá) kèm các lần người dùng sửa; đếm số lần dùng (0197).' },
  tenant_secrets: { group: 'platform', label: 'Bí mật của đơn vị', term: 'Khoá kết nối mã hoá', module: 'platform', purpose: 'Khoá API / mật khẩu kết nối của đơn vị, mã hoá bằng khoá của máy chủ (BIZCITY_SECRETS_KEY); không đọc lại được bản rõ qua API.' },
  tenant_secret_keys: { group: 'platform', label: 'Khoá mã hoá bí mật', term: 'Khoá dữ liệu của đơn vị', module: 'platform', purpose: 'Khoá dữ liệu (đã bọc bằng khoá chủ) dùng mã hoá tenant_secrets của từng đơn vị.' },
  contract_schedules: { group: 'catalog', label: 'Lịch thanh toán hợp đồng', term: 'Kỳ thanh toán', module: 'dimensions', purpose: 'Các kỳ thanh toán theo hợp đồng (thuê nhà, tín dụng, mua tài sản…): ngày đến hạn, số tiền, thuế nộp thay, đã trả hay chưa. Dùng để nhắc hạn.' },
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] DB — bảng mới 0113–0121 (đóng góp)
  stock_counts: { group: 'catalog', label: 'Phiếu kiểm kê kho', term: 'Kiểm kê kho', module: 'warehouses', purpose: 'Phiếu kiểm kê: số sổ sách, số thực đếm, chênh lệch theo kho (0110).' },
  warehouse_types: { group: 'catalog', label: 'Loại kho', term: 'KHH, KKM, KTL…: được bán, thuộc sở hữu, hạn dùng, TK kho', module: 'warehouses', purpose: 'Danh mục loại kho (12 loại gốc, thêm được); kho chọn một loại (0128).' },
  stock_purposes: { group: 'rules', label: 'Mục đích', term: 'Mua vào dùng vào việc gì; xuất hủy, dùng, tặng… → TK đối ứng', module: 'posting', purpose: 'Dòng mua chọn mục đích mua vào (hàng để bán, CCDC, TSCĐ, dịch vụ…) thì Nợ tài khoản của mục đích (0201); phiếu xuất kho không bán / điều chỉnh kho ghi mục đích nào thì lấy tài khoản đối ứng của mục đích đó (0140). Màn Quy tắc hạch toán ACC41.' },
  warehouse_type_ops: { group: 'catalog', label: 'Nghiệp vụ dùng loại kho', term: 'Nhập mua, bán, khách trả… dùng loại kho nào, theo thứ tự ưu tiên', module: 'warehouses', purpose: 'Màn hình tự chọn kho theo loại đứng đầu; kho loại không có trong danh sách bị chặn (0128).' },
  tax_id_versions: { group: 'catalog', label: 'Phiên bản MST', term: 'MST theo ngày hiệu lực', module: 'warehouses', purpose: 'MST đặt ở phân kho / đơn vị, mỗi lần đổi là một phiên bản từ ngày; dòng sổ lấy MST theo ngày chứng từ (0121).' },
  org_link_versions: { group: 'catalog', label: 'Phiên bản cơ cấu', term: 'Đơn vị thuộc đơn vị cha nào từ ngày nào', module: 'co-cau', purpose: 'Đơn vị cha theo ngày hiệu lực (unit_parent) và kho tổng mua hàng (branch_parent) — để tính MST / cơ cấu tại một ngày (0121, 0174).' },
  help_cards: { group: 'platform', label: 'Thẻ hướng dẫn', term: 'Hướng dẫn sử dụng', module: 'help', purpose: 'Nội dung hướng dẫn soạn ở HT17 (0113).' },
  help_places: { group: 'platform', label: 'Chỗ gắn thẻ hướng dẫn', term: 'Màn / hộp thoại ↔ thẻ', module: 'help', purpose: 'Định danh màn / hộp thoại gắn với thẻ hướng dẫn (0113).' },
  item_classes: { group: 'catalog', label: 'Phân loại hàng hoá', term: 'Nhãn / ngành / nhóm / loại hàng', module: 'products', purpose: 'Nhãn hàng, ngành hàng, nhóm hàng, loại hàng (có cha – con) gắn trên mặt hàng, để báo cáo phân tích theo nhóm hàng.' },
  debt_items: { group: 'ledger', label: 'Khoản công nợ', term: 'Công nợ theo chứng từ', module: 'debts', purpose: 'Mỗi (chứng từ, đối tượng, tài khoản theo dõi đối tượng) một khoản ghi Nợ hoặc ghi Có, có hạn thanh toán và số còn lại. Dựng lại được từ sổ: đồng bộ mỗi lần chứng từ ghi sổ, sửa, huỷ.' },
  debt_allocations: { group: 'ledger', label: 'Đối trừ công nợ', term: 'Thanh toán trừ vào khoản nào', module: 'debts', purpose: 'Ghép một khoản ghi Nợ với một khoản ghi Có cùng đối tượng, cùng tài khoản (thu tiền trừ hoá đơn nào, đặt cọc trừ hoá đơn nào). Có người ghép, ngày ghép; gỡ được.' },
  purchase_documents: { group: 'modules', label: 'Chứng từ mua hàng', term: 'Phiếu mua hàng', module: 'mua-hang', purpose: 'Mọi chứng từ phía mua trong một bảng (đơn đặt, nhập mua, trả / đổi hàng, nhận / xuất quà, chi phí mua hàng, thưởng cuối kỳ, ứng trước, trả tiền), phân biệt bằng kind. Cột cho thứ cần lọc; data (jsonb) giữ dòng hàng, điều khoản, lịch trả, cảnh báo và vết chính sách lúc duyệt. Duyệt → ghi sổ qua cổng chứng từ (links giữ các chứng từ kế toán đã sinh).' },
  purchase_policies: { group: 'rules', label: 'Chính sách mua hàng', term: 'Điều kiện mua hàng', module: 'mua-hang', purpose: 'Chiết khấu, bậc số lượng, khuyến mại, CKTT, thưởng doanh số / chỉ tiêu / giai đoạn, hạn mức công nợ (phân bổ chi nhánh), điều khoản thanh toán, giá mua cố định, chỉ tiêu cung ứng, theo dõi lô: loại + phạm vi + hiệu lực + quy tắc (jsonb).' },
  // [2026-11-07 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1: phiên bản chính sách mua hàng (0079); chỉ thêm khoá này (chủ dự án cho phép, tệp thuộc dòng giữ chỗ khác)
  // [2026-11-05 03:10 PM Nguyễn Văn Thủy] PHASE-026 — S026-21: khung nhìn sổ kho theo mã hiện hành, 0069 (đóng góp)
  inventory_movements_cur: { group: 'rules', label: 'Sổ kho theo mã hiện hành', term: 'Sổ kho', module: 'kho', purpose: 'Khung nhìn chỉ đọc của sổ kho: sku là mã hiện hành, snapshot_sku là mã lúc ghi; báo cáo gom một dòng qua đổi mã, gộp mã.' },
  stock_levels: { group: 'rules', label: 'Tồn max / min', term: 'Tồn max', module: 'mua-hang', purpose: 'Tồn max / min theo chi nhánh – kho – mã hàng (ĐVT nhỏ nhất): gốc của đề xuất chuyển hàng xuống shop và công thức đặt mua. Ghi từ màn Tồn max, nhập Excel, phiếu đăng ký đã duyệt.' },
  stock_sku_settings: { group: 'rules', label: 'Cài tồn max riêng từng mã', term: 'Tốc độ bán riêng', module: 'mua-hang', purpose: 'Riêng từng mã: số ngày đo tốc độ bán, số ngày cần đủ hàng, cách làm tròn khi chuyển (tự động / nguyên thùng / lẻ).' },
  stock_max_requests: { group: 'modules', label: 'Phiếu đăng ký tồn max', term: 'Đăng ký tồn max', module: 'mua-hang', purpose: 'Shop đăng ký max mã có sẵn / chi nhánh đăng ký max hàng mới (bảng mặt hàng × shop); duyệt thì ghi tồn max.' },
  order_formulas: { group: 'rules', label: 'Công thức đặt hàng', term: 'Công thức đặt mua', module: 'mua-hang', purpose: 'Công thức tính SL cần nhập của từng chi nhánh cha: kho tính tồn / lấy max, các thành phần bật tắt, hệ số, số ngày bán dự phòng, làm tròn.' },
  // [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho lập trên phần mềm kế toán (0099) (đóng góp)
  stock_transfer_docs: { group: 'modules', label: 'Phiếu chuyển kho', term: 'Phiếu chuyển kho', module: 'kho', purpose: 'Phiếu chuyển kho lập ở KHO01, cả hai đầu (chi nhánh + phân kho xuất → nhập). Lưu là xuất: ghi ngay chứng từ đầu xuất (trừ tồn bên chuyển); thủ kho nhập xác nhận thì ghi chứng từ đầu nhập theo số thực nhận. Từ chối nhận / huỷ thì huỷ chứng từ tương ứng (đảo số âm).' },
  transfer_requests: { group: 'modules', label: 'Đề nghị chuyển hàng xuống shop', term: 'Đề nghị chuyển kho', module: 'mua-hang', purpose: 'Đề nghị chuyển từ kho chi nhánh cha xuống shop (tính theo tồn max − tồn − đi đường, làm tròn thùng); kho / POS quét để lên phiếu chuyển.' },
  supplier_products: { group: 'rules', label: 'Mặt hàng & giá mua của NCC', term: 'Bảng giá mua', module: 'mua-hang', purpose: 'NCC × mã hàng × ĐVT (chọn từ ĐVT của mặt hàng): mã hàng bên NCC, giá mua cố định gồm / chưa thuế, ngưỡng cảnh báo lệch, hiệu lực; NCC trống = giá chung. Lập đơn / phiếu tự điền ĐVT và giá, cảnh báo lệch giá. contract_code = thuộc hợp đồng mua (0163): phiếu theo hợp đồng lấy giá của hợp đồng trước.' },
  supplier_invoices: { group: 'modules', label: 'Hoá đơn đầu vào của NCC', term: 'Hoá đơn NCC', module: 'mua-hang', purpose: 'Mỗi hoá đơn NCC gửi một dòng (mẫu số, ký hiệu, số, ngày, MST, tổng tiền) — nguồn gõ tay / Excel / AI / API. Đối soát với phiếu nhập cùng NCC + số hoá đơn. Chỉ huỷ, không xoá.' },
  supplier_invoice_lines: { group: 'modules', label: 'Dòng hàng hoá đơn NCC', term: 'Dòng hoá đơn NCC', module: 'mua-hang', purpose: 'Dòng theo cách NCC ghi (mã / tên / ĐVT bên NCC, SL, giá chưa thuế, thuế suất) + mã, ĐVT bên mình đã nhận diện.' },
  supplier_item_aliases: { group: 'rules', label: 'Nhận diện mã hàng NCC', term: 'Mã hàng NCC đã học', module: 'mua-hang', purpose: 'Dữ liệu học: NCC × mã / tên / ĐVT bên NCC → mã + ĐVT bên mình; ghi khi người dùng chọn mã cho dòng hoá đơn, lần sau tự nhận.' },
  payment_requests: { group: 'modules', label: 'Yêu cầu thanh toán', term: 'Đề nghị chi', module: 'payment-requests', purpose: 'Đề nghị chi tiền cho một đối tượng (từ khoản phải trả đang mở, kỳ thanh toán hợp đồng, hoặc khoản chưa ghi công nợ): nháp → chờ duyệt → duyệt một / hai cấp → lập phiếu chi. Giữ người lập, người duyệt, thời điểm.' },
  business_documents: { group: 'documents', label: 'Sổ chứng từ chung', term: 'Danh sách mọi chứng từ', module: 'documents', purpose: 'Đầu phiếu của mọi chứng từ nghiệp vụ, kể cả chưa ghi sổ: hợp đồng (purchase.contract), chính sách giá (pricing.policy), bảng giá mua có phiên bản (pricing.price_list, 0198), đơn đặt (purchase.order), phiếu nhập / xuất (inventory.receipt / issue), chuyển kho (inventory.transfer), trả tiền / đề nghị thanh toán (finance.*). Có loại, số, ngày, chi nhánh, đối tượng, tổng tiền, trạng thái chuẩn (nháp → chờ duyệt → đã duyệt → đang thực hiện → hoàn tất / huỷ), phiên bản, người duyệt; tự đồng bộ từ phân hệ bằng trigger (0158, 0166). Quy chuẩn: docs/nghiep-vu/26.' },
  document_versions: { group: 'documents', label: 'Phiên bản chứng từ', term: 'Lịch sử sửa chứng từ', module: 'documents', purpose: 'Ảnh chụp nội dung mỗi phiên bản chứng từ nghiệp vụ (docRef); chỉ thêm, có băm nội dung.' },
  document_links: { group: 'documents', label: 'Liên kết chứng từ', term: 'Chứng từ liên quan', module: 'documents', purpose: 'Chứng từ này lập từ (source), áp chính sách / thuộc hợp đồng (applies), dùng lô (uses), thanh toán cho (settles), đảo / thay chứng từ kia; hoặc sinh ra sự việc kế toán nào (ledger).' },
  document_attachments: { group: 'documents', label: 'Tệp đính kèm chứng từ', term: 'Đính kèm', module: 'documents', purpose: 'Tệp (scan hợp đồng, hoá đơn, báo giá…) đính vào chứng từ; nội dung trên ổ dữ liệu, ở đây siêu dữ liệu và băm sha256. Gỡ tệp = lưu trữ, không xoá cứng.' },
  reference_documents: { group: 'documents', label: 'Chứng từ nguồn', term: 'Đơn đặt hàng, báo giá, phiếu nhập / xuất', module: 'reference-documents', purpose: 'Chứng từ của hệ thống mua hàng, bán hàng gửi sang để kế toán chọn khi lập phiếu đặt cọc, ghi tăng / giảm công nợ. Chỉ lưu, không ghi sổ.' },
  voucher_templates: { group: 'events', label: 'Bút toán mẫu', term: 'Phiếu mẫu', module: 'voucher-templates', purpose: 'Phiếu thu / chi / báo có / báo nợ / phiếu kế toán dựng sẵn (dòng TK Nợ / Có, đối tượng, chiều phân tích; số tiền có thể để 0) để lập nhanh hoặc lặp định kỳ.' },
  voucher_recurrences: { group: 'events', label: 'Bút toán lặp', term: 'Phiếu định kỳ', module: 'voucher-templates', purpose: 'Lịch sinh phiếu từ một bút toán mẫu: hằng tháng / quý / năm, ngày trong tháng, từ tháng – đến tháng, chi nhánh.' },
  voucher_recurrence_runs: { group: 'events', label: 'Kỳ đã sinh của bút toán lặp', term: 'Chống sinh trùng', module: 'voucher-templates', purpose: 'Mỗi (bút toán lặp, kỳ YYYY-MM) sinh đúng một phiếu; nối tới phiếu đã sinh.' },
  bank_accounts: { group: 'catalog', label: 'Tài khoản ngân hàng', term: 'Ngân hàng', module: 'bank-accounts', purpose: 'Ngân hàng, chi nhánh, số tài khoản, chủ tài khoản; mỗi tài khoản ngân hàng gắn một tài khoản kế toán 112 chi tiết. Hình thức thanh toán chuyển khoản trỏ về đây.' },
  partner_groups: { group: 'catalog', label: 'Nhóm đối tượng', term: 'Loại khách hàng / NCC', module: 'partners', purpose: 'Nhóm khách hàng, nhà cung cấp (khách lẻ, khách buôn, NCC hàng hoá, NCC tài sản / dịch vụ, chủ nhà…) để lọc, gom báo cáo theo nhóm.' },
  tax_invoices: { group: 'tax', label: 'Hoá đơn', term: 'Sổ hoá đơn', module: 'tax-invoices', purpose: 'Một dòng mỗi hoá đơn bán ra / mua vào, có trạng thái (hợp lệ, thay thế, điều chỉnh, huỷ). Không phải sổ kế toán mà là danh sách để kê khai.' },
  tax_info_patches: { group: 'tax', label: 'Bổ sung thông tin thuế', term: 'Thông tin thuế bổ sung', module: 'tax-info', purpose: 'Phần kế toán bổ sung cho hoá đơn của chứng từ (số, ký hiệu, ngày, người bán), kỳ kê khai, được khấu trừ hay không, chứng từ thanh toán không dùng tiền mặt. Áp lại mỗi lần chứng từ được ghi sổ lại.' },
  tax_invoice_lines: { group: 'tax', label: 'Dòng thuế suất của hoá đơn', term: 'Bảng kê thuế', module: 'tax-invoices', purpose: 'Tiền hàng và tiền thuế của hoá đơn tách theo thuế suất / nhóm kê khai.' },

  // ⑤ Bán hàng
  inventory_movements: { group: 'sales', label: 'Hàng vào / ra kho', term: 'Nhập – xuất kho', module: 'inventory', purpose: 'Mỗi dòng là một lần hàng vào (số lượng dương) hoặc ra (âm) một chi nhánh: nhập mua, trả nhà cung cấp, bán, khách trả, chuyển kho đi / đến, điều chỉnh. Nguồn của nhập xuất tồn và giá vốn bình quân.' },
  sales_lines: { group: 'sales', label: 'Dòng hàng bán (bảng ảo)', term: 'Chi tiết bán hàng', module: 'reports', purpose: 'Bảng ảo (view): dòng hàng của phiếu bán / trả lại, đọc thẳng từ payload phiên bản đã định khoản. Không lưu trùng dữ liệu.' },
  sales_payments: { group: 'sales', label: 'Tiền thu bán hàng (bảng ảo)', term: 'Thanh toán theo hình thức', module: 'reports', purpose: 'Bảng ảo (view): tiền thu / trả khách của phiếu bán, hoàn — kèm phiếu, phiếu thanh toán khách hàng trỏ về phiếu (invoiceDocKey), phần đối trừ đổi trả (DOITRU).' },
  posted_event_payloads: { group: 'events', label: 'Nội dung phiếu đã định khoản (bảng ảo)', module: 'documents', purpose: 'Bảng ảo (view): payload đúng phiên bản đã định khoản của mỗi sự kiện chưa huỷ; nguồn của sales_lines, sales_payments.' },
  // [2026-11-18 12:00 AM Nguyễn Văn Thủy] DB — bảng giá vốn theo cơ cấu (0150–0153) và thùng rác chung (0146, 0157, 0160) (đóng góp)
  costing_runs: { group: 'sales', label: 'Lần tính giá vốn', term: 'Lịch sử tính giá vốn', module: 'inventory', purpose: 'Mỗi lần bấm tính giá vốn của một chi nhánh trên Cơ cấu tổ chức: kỳ, khoảng ngày, mốc cơ cấu, công thức dùng, loại kho tính riêng, người chạy.' },
  costing_run_lines: { group: 'sales', label: 'Đơn giá của một lần tính giá vốn', module: 'inventory', purpose: 'Bảng đơn giá từng mã hàng (theo loại kho tính riêng nếu có) tại một lần tính giá vốn — để xem lại đúng số đã tính.' },
  costing_formulas: { group: 'rules', label: 'Công thức giá vốn', term: 'Công thức tính giá xuất kho', module: 'inventory', purpose: 'Công thức người dùng đặt: giá nhập, chi phí / thưởng phân bổ, hàng trả NCC, hàng tặng… tính vào hay không, theo hiệu lực.' },
  catalog_trash: { group: 'catalog', label: 'Thùng rác danh mục', term: 'Dòng đã bỏ đi', module: 'catalog', purpose: 'Chỗ chung giữ dòng đã bỏ: mục danh mục đã xoá (khôi phục được), dấu xoá cho hệ thống bán hàng (tombstone.<loại>), ảnh chụp trước khi quay về dữ liệu gốc (backup.default-data), bản lưu cột bỏ đi (accounts.name_en).' },
  inventory_costs: { group: 'sales', label: 'Giá vốn bình quân tháng', term: 'Tính giá xuất kho', module: 'inventory', purpose: 'Mỗi (nhóm tính giá = đơn vị hạch toán, mặt hàng, tháng) một dòng: tồn đầu, nhập tính giá, đơn giá bình quân, xuất, tồn cuối. Tính lại được từ hàng vào / ra kho.' },

  // ⑦ Tài sản, tờ khai, báo cáo năm
  asset_categories: { group: 'assets', label: 'Loại tài sản', module: 'assets', purpose: 'Tài khoản nguyên giá, tài khoản hao mòn / chờ phân bổ, tài khoản chi phí và số tháng ngầm định của một nhóm tài sản.' },
  assets: { group: 'assets', label: 'Thẻ tài sản', term: 'TSCĐ, CCDC, chi phí chờ phân bổ', module: 'assets', purpose: 'Mỗi tài sản cố định, công cụ dụng cụ đã xuất dùng hoặc khoản chi phí chờ phân bổ cần phân bổ: nguyên giá, ngày bắt đầu, số tháng, luỹ kế đầu, tài khoản, chi nhánh, khoản mục.' },
  asset_depreciations: { group: 'assets', label: 'Khấu hao, phân bổ từng tháng', term: 'Trích khấu hao', module: 'assets', purpose: 'Số trích của từng thẻ theo tháng và chứng từ "Khấu hao, phân bổ" đã ghi sổ. Tính lại tháng thì dòng của tháng đó được tính lại, bút toán cũ ghi số âm.' },
  asset_allocations: { group: 'assets', label: 'Phân bổ chi phí tài sản', module: 'assets', purpose: 'Chia số trích hằng tháng của một tài sản cho nhiều chi nhánh, tài khoản chi phí, khoản mục, bộ phận theo tỷ lệ phần trăm.' },
  asset_events: { group: 'assets', label: 'Lịch sử tài sản', term: 'Đánh giá lại, điều chuyển, kiểm kê', module: 'assets', purpose: 'Đánh giá lại (chênh lệch nguyên giá, luỹ kế, thời gian còn lại), điều chuyển chi nhánh, kết quả kiểm kê. Không tự ghi sổ cái; khấu hao các tháng sau đọc theo các sự kiện này.' },
  cit_returns: { group: 'tax', label: 'Quyết toán thuế TNDN', term: 'Mẫu 03/TNDN', module: 'statements', purpose: 'Tờ khai quyết toán thuế thu nhập doanh nghiệp đã lưu theo năm: chỉ tiêu tính từ báo cáo kết quả kinh doanh và phần kế toán nhập tay (điều chỉnh tăng, giảm, lỗ chuyển, ưu đãi).' },
  taxpayer_profiles: { group: 'tax', label: 'Thông tin người nộp thuế', term: 'Người nộp thuế', module: 'statements', purpose: 'Tên, mã số thuế, địa chỉ, cơ quan thuế quản lý, đại lý thuế, người ký: in ở phần đầu các tờ khai.' },
  // [2026-11-11 12:00 AM Nguyễn Văn Thủy] DB — danh mục bảng: financial_statements (0106) (đóng góp)
  financial_statements: { group: 'tax', label: 'Báo cáo tài chính đã lập', term: 'BCTC B01, B02, B03', module: 'statements', purpose: 'Bộ báo cáo tài chính đã lập theo kỳ: số từng chỉ tiêu (gồm số sửa tay), người lập, người đại diện theo pháp luật, ngày lập, đã kiểm toán.' },
  vat_returns: { group: 'tax', label: 'Tờ khai thuế GTGT', term: 'Mẫu 01/GTGT', module: 'statements', purpose: 'Tờ khai đã lưu theo kỳ (tháng / quý): toàn bộ chỉ tiêu, phần nhập tay; revision 0 là lần đầu, 1, 2… là các lần khai bổ sung (kèm giải trình 01/KHBS, tiền chậm nộp); kỳ sau lấy [43] của lần mới nhất làm [22].' },
  long_term_balances: { group: 'assets', label: 'Phân loại dài hạn', term: 'Ngắn hạn / dài hạn', module: 'statements', purpose: 'Phần dài hạn (còn trên 12 tháng) của số dư phải thu, phải trả, vay tại ngày lập báo cáo; Báo cáo tình hình tài chính chuyển số này sang chỉ tiêu dài hạn.' },

  // ⑥ Kỳ
  fiscal_periods: { group: 'periods', label: 'Kỳ kế toán', term: 'Kỳ', module: 'periods', purpose: 'Kỳ tháng trong năm tài chính; mỗi bút toán thuộc đúng một kỳ.' },
  period_locks: { group: 'periods', label: 'Khoá sổ', term: 'Khoá sổ', module: 'periods', purpose: 'Khoá kỳ theo chi nhánh, loại chứng từ; có ghi người khoá.' },
  cash_plans: { group: 'catalog', label: 'Kế hoạch thu chi', term: 'Kế hoạch tài chính', module: 'planning', purpose: 'Dự kiến thu / chi theo tháng, chi nhánh: nhập tay hoặc điền từ khoản công nợ đến hạn, lịch thanh toán hợp đồng; so với tiền thực vào / ra.' },
  cost_norms: { group: 'catalog', label: 'Định mức chi phí', term: 'Định mức', module: 'planning', purpose: 'Định mức chi phí theo tháng × chi nhánh × khoản mục để so với chi phí thực tế.' },
  // [2026-12-20 01:31 PM Johnny Chu - Chu Hoàng Anh] NT-KT-001 — khai nhóm cho năm bảng của 0248 (NT-DM-023), 0252
  shop_tiers: { group: 'catalog', label: 'Hạng shop', term: 'Hạng shop, trọng số phân bổ', module: 'ke-toan', purpose: 'Hạng của cửa hàng và trọng số dùng để chia chi phí chung xuống shop; người dùng tự khai, không tạo sẵn (0248).' },
  allocation_runs: { group: 'modules', label: 'Lần chạy phân bổ chi phí chung', term: 'Phân bổ chi phí chung', module: 'ke-toan', purpose: 'Mỗi kỳ một lần chạy còn hiệu lực: chạy thử, chờ duyệt, đã duyệt, đã ghi sổ, đã đảo; giữ ảnh chụp shop, hạng, trọng số lúc chạy (0252).' },
  allocation_run_lines: { group: 'modules', label: 'Số chia của lần phân bổ', term: 'Chi tiết phân bổ chi phí chung', module: 'ke-toan', purpose: 'Số tiền từng shop nhận theo tài khoản, khoản mục và trọng số sau tỷ lệ ngày hoạt động, kèm phần làm tròn (0252).' },
  money_collections: { group: 'modules', label: 'Mã lần thu đã ghi tiền', term: 'Mã lần thu (collectionId)', module: 'ke-toan', purpose: 'Chứng từ nào đang giữ một lần thu hoặc hoàn tiền, để cùng một lần thu đến từ phiếu bán và phiếu thu chỉ ghi tiền một lần (0267, BL-03).' },
  cost_allocation_exceptions: { group: 'modules', label: 'Dòng chi phí được chấp nhận ngoại lệ', term: 'Ngoại lệ khoản mục chi phí', module: 'ke-toan', purpose: 'Dòng chi phí 641 / 642 sai quy tắc khoản mục mà kế toán trưởng chấp nhận, kèm lý do (0252).' },
  cost_allocation_settings: { group: 'modules', label: 'Cài đặt phân bổ chi phí chung', term: 'Ngưỡng biến động chi phí', module: 'ke-toan', purpose: 'Ngưỡng biến động (%) chi phí nhận phân bổ của shop so với kỳ trước phải giải trình; 0 là tắt (0252).' },
  document_signatures: { group: 'documents', label: 'Chữ ký trên phiếu', term: 'Ký phiếu', module: 'signatures', purpose: 'Phiếu kế toán (event_id) hoặc chứng từ của module (doc_ref, 0047). Người lập, thủ quỹ, kế toán trưởng, giám đốc ký xác nhận phiếu trong phần mềm; gắn phiên bản phiếu lúc ký, sửa phiếu thì chữ ký cũ hết hiệu lực.' },
  authority_invoices: { group: 'tax', label: 'Hoá đơn từ cơ quan thuế', term: 'Hoá đơn trên cổng', module: 'authority-invoices', purpose: 'Hoá đơn mua vào / bán ra tải từ cổng hoá đơn điện tử (Excel, XML) để đối chiếu với sổ hoá đơn; không ghi sổ.' },
  risky_taxpayers: { group: 'tax', label: 'Người nộp thuế rủi ro', term: 'Doanh nghiệp rủi ro', module: 'authority-invoices', purpose: 'Người bán ngừng hoạt động, bỏ địa chỉ kinh doanh, rủi ro cao… để cảnh báo hoá đơn mua vào.' },
  period_lock_events: { group: 'periods', label: 'Nhật ký khoá / mở kỳ', term: 'Nhật ký khoá sổ', module: 'periods', purpose: 'Mỗi lần khoá hoặc mở một ô (kỳ, chi nhánh, loại chứng từ): người làm, lúc nào, lý do.' },

  // Danh mục
  accounts: { group: 'catalog', label: 'Hệ thống tài khoản', term: 'Tài khoản kế toán', module: 'accounts', purpose: 'Danh mục tài khoản (111, 131, 156, 511…), cấp cha con, bên số dư, có theo dõi đối tượng hay không.' },
  // [2026-11-17 10:20 AM kiennt] NT-DM-001 — bảng lưu tên tiếng Anh tài khoản (0147, D023-9) (đóng góp)
  partners: { group: 'catalog', label: 'Đối tượng', term: 'Đối tượng công nợ', module: 'partners', purpose: 'Khách hàng, nhà cung cấp, nhân viên, nội bộ, khác (cột kind = vai trò chính, also_kinds = vai trò thêm: vừa là NCC vừa là khách hàng) — để theo dõi công nợ từng đối tượng trên 131, 331…' },
  products: { group: 'catalog', label: 'Hàng hoá', module: 'catalog', purpose: 'Danh mục hàng chuẩn: định danh (item_id), mã hàng hiện hành (sku), tên, nhóm, barcode, ảnh, mô tả, cờ hàng chính / sữa < 24 tháng / không bán / xuất điều chỉnh, thuế, nhóm hạch toán; Biến thể (variant_code) và Gửi lên thuế (send_to_tax, căn cứ duy nhất tách khỏi thuế). Hệ thống bán hàng kéo về qua /api/v1/catalog/feed.' },
  unit_names: { group: 'catalog', label: 'Danh mục đơn vị tính', term: 'Tên ĐVT (Hộp, Lốc, Lốc_4, Thùng…)', module: 'catalog', purpose: 'Tên ĐVT dùng chung, không có tỉ lệ: có sẵn danh sách khởi tạo; khai ĐVT mới ở mặt hàng thì CSDL tự thêm (trigger). Tỉ lệ quy đổi ở product_units.' },
  product_units: { group: 'catalog', label: 'Đơn vị tính của mặt hàng', term: 'ĐVT & tỉ lệ quy đổi', module: 'catalog', purpose: 'Mỗi mặt hàng một bộ đơn vị: 1 đơn vị = ratio × đơn vị nhỏ nhất (đúng một đơn vị ratio 1), đơn vị bán chính, khối lượng.' },
  price_lists: { group: 'catalog', label: 'Bảng giá bán', module: 'catalog', purpose: 'Bảng giá: đúng một bảng giá công ty (is_company) + các bảng giá chi nhánh / kênh.' },
  price_list_branches: { group: 'catalog', label: 'Chi nhánh áp bảng giá', module: 'catalog', purpose: 'Chi nhánh nào áp bảng giá nào (mỗi chi nhánh một bảng giá); chưa gán = bảng giá công ty.' },
  product_prices: { group: 'catalog', label: 'Giá bán theo ĐVT', module: 'catalog', purpose: 'Giá (đã gồm thuế) theo bảng giá × mặt hàng × đơn vị tính; trống = chưa khai giá.' },
  tax_codes: { group: 'catalog', label: 'Loại thuế', term: 'Thuế suất GTGT', module: 'tax-codes', purpose: 'Thuế suất, tài khoản thuế, nhóm trên bảng kê.' },
  payment_methods: { group: 'catalog', label: 'Hình thức thanh toán', module: 'posting-config', purpose: 'Tiền mặt, chuyển khoản, thẻ, QR… và tài khoản tiền tương ứng (111, 112, 113).' },
  dimensions: { group: 'catalog', label: 'Chiều phân tích', term: 'Khoản mục, bộ phận', module: 'dimensions', purpose: 'Các chiều gắn thêm vào dòng sổ (cột dims) để phân tích chi phí mà không phải sửa bảng.' },

  // Nền tảng
  tenants: { group: 'platform', label: 'Đơn vị sử dụng', module: 'access', purpose: 'Mỗi công ty dùng phần mềm là một đơn vị; mọi dữ liệu đều có tenant_id.' },
  users: { group: 'platform', label: 'Người dùng', module: 'access', purpose: 'Tài khoản đăng nhập và vai trò.' },
  // [2026-12-09 11:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-1: ba bảng của migration lõi 0021 / 0022 (đăng nhập của lõi; app chưa dùng tới bước 5d-2)
  user_sessions: { group: 'platform', label: 'Phiên đăng nhập', term: 'Đăng nhập', module: 'access', purpose: 'Phiên đăng nhập của lõi (migration lõi 0021): mỗi lần đăng nhập một dòng, giữ bản băm vé làm mới, họ vé, hạn, lúc thu hồi và lý do. Dùng khi app gắn đăng nhập của lõi (S046-5d-2).' },
  user_tokens: { group: 'platform', label: 'Mã dùng một lần của người dùng', term: 'Đăng nhập', module: 'access', purpose: 'Mã mời, đặt lại mật khẩu, xác nhận đăng ký (migration lõi 0022): chỉ giữ bản băm, có hạn, dùng một lần.' },
  auth_throttle: { group: 'platform', label: 'Bộ hãm đăng nhập', term: 'Đăng nhập', module: 'access', purpose: 'Đếm số lần thử đăng nhập theo cửa sổ thời gian (migration lõi 0022) để chặn dò mật khẩu; khoá là bản băm, không giữ email / IP.' },
  // [2026-12-21 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-12 — bảng của migration lõi 0017
  user_meta_values: { group: 'platform', label: 'Tuỳ chọn cá nhân', term: 'Tuỳ chọn', module: 'system', purpose: 'Tuỳ chọn riêng của từng người trong đơn vị (migration lõi 0017), ví dụ bộ lọc đã lưu: mỗi khoá một dòng, khoá phải đăng ký, giá trị ≤ 16 KB. Chỉ chính người đó đọc và ghi.' },
  // [2026-12-21 07:51 PM Johnny Chu - Chu Hoàng Anh] L1-17 — bảng của migration lõi 0032 (ADR-0023)
  document_drafts: { group: 'platform', label: 'Phiếu làm dở', term: 'Phiếu làm dở', module: 'system', purpose: 'Phiếu đang nhập dở của từng người (migration lõi 0032): nội dung, chi nhánh / kho, phiên bản, bản gốc đã dựa vào, người được bàn giao. Không phải chứng từ: không có số, không vào sổ. Tối đa 256 KB mỗi phiếu, 50 phiếu mỗi người.' },
  // [2026-12-10 10:40 AM Johnny Chu - Chu Hoàng Anh] NANG-LOI-BETA15 — hai bảng của migration lõi 0025 (open-silk 0.8.0-beta.15, ADR-0017 bước K1): chưa có dữ liệu; thẻ tài sản dùng khi chuyển assets.seri_item_id sang lõi (K2–K5)
  item_serials: { group: 'platform', label: 'Đơn vị hàng theo số serial', term: 'Số serial', module: 'assets', purpose: 'Mỗi đơn vị vật lý có một mã định danh riêng (seri_item_id) thuộc một mặt hàng (migration lõi 0025): số serial của hãng (kèm phạm vi duy nhất), mã nội bộ, phiếu đã cấp mã. Không xoá, không đổi mã; một mặt hàng có nhiều đơn vị.' },
  item_serial_lines: { group: 'platform', label: 'Lịch sử đơn vị hàng theo phiếu', term: 'Số serial', module: 'assets', purpose: 'Mỗi bước của một đơn vị trên một dòng phiếu (migration lõi 0025): trạng thái trước / sau, phiếu và dòng phiếu; chỉ được thêm. Tra hai chiều: phiếu ⇒ các đơn vị, đơn vị ⇒ các phiếu.' },
  // [2026-11-06 01:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — E2: danh mục bảng setting_values (0074)
  setting_values: { group: 'platform', label: 'Giá trị cấu hình có phiên bản', term: 'Cấu hình', module: 'system', purpose: 'Mỗi lần đổi cấu hình là một dòng mới: khoá, phạm vi (đơn vị / đơn vị hạch toán / chi nhánh / người dùng), giá trị, ngày hiệu lực, người ghi, lý do. Không sửa, không xoá — lịch sử cấu hình chính là bảng này (bizcity_settings@1 §2, ECP-03).' },
  // [2026-11-08 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-48: lượt dùng thư viện (0083); chỉ thêm khoá này (chủ dự án cho phép, tệp thuộc dòng giữ chỗ khác)
  // [2026-11-08 07:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-49b: cấu hình thư viện + phiếu đề xuất (0087); chỉ thêm hai khoá này (chủ dự án cho phép, tệp thuộc dòng giữ chỗ khác)
  // [2026-11-08 09:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-49b: đổi số migration 0087 → 0088 khi gộp main (0087 thuộc PHASE-029 S029-19 — so-tiep-theo kiem)
  library_settings: { group: 'platform', label: 'Cấu hình thư viện của đơn vị', term: 'Thư viện', module: 'system', purpose: 'Mỗi lần đơn vị đổi cấu hình một thư viện là một phiên bản mới (chỉ thêm): bật / tắt thư viện tuỳ chọn, đọc theo ngày, mức luật đã hạ, giá trị ghi đè có ngày hiệu lực. Không đổi thư viện gốc (PHASE-030 · 26 §7.1).' },
  // [2026-11-13 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-8a
  // [2026-11-14 05:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-4
  sample_runs: { group: 'platform', label: 'Lần chạy gói mẫu theo ngành', term: 'Thiết lập nhanh', module: 'system', purpose: 'Mỗi lần máy chủ nạp một gói mẫu (bizcity_preset@1) cho đơn vị: trạng thái, tiến độ từng khối, nhịp sống; một đơn vị một lần chạy đang chạy. Bản ghi danh mục / chứng từ do action Core ghi (PHASE-036 · 00 §11).' },
  library_change_requests: { group: 'platform', label: 'Phiếu đề xuất cập nhật thư viện', term: 'Thư viện', module: 'system', purpose: 'Đơn vị đề xuất Nhóm Lõi thêm mục, sửa giá trị, căn cứ, báo sai, ngừng dùng; trạng thái gửi → nhận → đã vào bản / từ chối, người gửi rút được. Không xoá, không sửa nội dung.' },
  // [2026-11-07 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1: sổ đăng ký chính sách (0079); chỉ thêm khoá này (chủ dự án cho phép, tệp thuộc dòng giữ chỗ khác)
  policy_registry: { group: 'platform', label: 'Sổ đăng ký chính sách', term: 'Chính sách', module: 'system', purpose: 'Phong bì từng bản chính sách nghiệp vụ: khoá, bản, phạm vi, hiệu lực của bản theo ngày chứng từ, băm, Rule Contract, người phát hành. Nội dung ở module chủ. Bản đã phát hành không sửa — chỉ ngừng hoặc đóng hiệu lực khi có bản mới (ADR-0031).' },
  policy_review_acks: { group: 'platform', label: 'Bằng chứng đã xem chính sách', term: 'Chính sách', module: 'system', purpose: 'Mỗi lần kế toán xem bản kiểm chính sách (IN-POL-*) của một sự việc là một dòng, khoá theo (sự việc, checkedAt) nên bản kiểm mới mở lại việc. Chỉ thêm, không sửa sự việc (ADR-0031 W2c).' },
  // [2026-11-05 06:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — danh mục bảng: user_role_assignments (0074)
  // [2026-11-06 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — đổi số migration W1 0074 → 0075 (W-13: 0073 / 0074 PHASE-026 đợt 2 / 3 giữ)
  // [2026-11-06 01:35 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — đổi số migration W1 0075 → 0073 (chủ dự án chọn: ai merge trước lấy số trước, so-tiep-theo kiem; PHASE-026 đợt 2 / 3 đổi số khi merge)
  user_role_assignments: { group: 'platform', label: 'Vai trò bổ sung của người dùng', term: 'Phân quyền', module: 'access', purpose: 'Vai trò thêm cho một người ngoài vai trò chính (users.role); quyền hiệu lực = hợp các vai trò còn hiệu lực. Chỉ thêm, thu hồi có lý do (ADR-0027).' },
  // [2026-11-06 01:29 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W2 đợt 1: danh mục bảng tenant_roles, tenant_role_rules (0075, ADR-0027 Phụ lục A)
  tenant_roles: { group: 'platform', label: 'Vai trò của đơn vị', term: 'Phân quyền', module: 'access', purpose: 'Vai trò tuỳ biến (vd Thủ kho): vai trò nền + luật Cho / Cấm riêng. Không xoá, vô hiệu bằng is_active; mã, loại, vai trò nền bất biến (ADR-0027 Phụ lục A).' },
  tenant_role_rules: { group: 'platform', label: 'Luật của vai trò của đơn vị', term: 'Phân quyền', module: 'access', purpose: 'Luật Cho (đích danh) / Cấm (được dùng *) của vai trò tuỳ biến; cấp quyền module cho nhóm người đi qua đây. Chỉ thêm, gỡ có lý do.' },
  // [2026-11-11 12:00 AM Nguyễn Văn Thủy] DB — danh mục bảng: print_profiles (0103) (đóng góp)
  print_profiles: { group: 'platform', label: 'Hồ sơ in', term: 'Mẫu in', module: 'print-templates', purpose: 'Thông tin đơn vị in trên báo cáo, chứng từ (tên, địa chỉ, MST, liên hệ, logo), hiện / ẩn, ngày ký, người ký (chức danh, tiêu đề, tên) theo cả đơn vị hoặc từng chi nhánh (màn HT16). Chỉ lưu phần khác mặc định.' },
  print_template_settings: { group: 'platform', label: 'Cấu hình mẫu in', term: 'Mẫu in', module: 'print-templates', purpose: 'Bật / tắt mẫu in, mẫu mặc định, chỉnh tiêu đề, số liên, chức danh ký… theo đơn vị, chi nhánh hoặc người dùng (màn HT05). Chỉ lưu phần khác mặc định; bố cục mẫu nằm trong code giao diện.' },
  api_keys: { group: 'platform', label: 'Khoá API', module: 'access', purpose: 'Khoá cho hệ thống khác gửi sự kiện vào (chỉ lưu bản băm). Khoá có app_key là khoá của app ngoài tiến trình: quyền theo kết nối app.' },
  // [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — danh mục bảng: app_installations (0050, app ngoài tiến trình ADR-0011 mức 2)
  // [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — danh mục bảng: module_registry, tenant_modules (0052)
  module_registry: { group: 'platform', label: 'Module đã cài vào bản cài', term: 'Phân hệ', module: 'system', purpose: 'Phân hệ / add-in đã cài vào bản cài: phiên bản, hash bản dựng, trạng thái, kết quả nạp lần gần nhất (ADR-0011 D2). Cấp bản cài, không theo đơn vị; chỉ job cài đặt / lệnh module ghi.' },
  tenant_modules: { group: 'platform', label: 'Phân hệ bật / tắt theo đơn vị', term: 'Phân hệ', module: 'system', purpose: 'Chủ đơn vị bật / tắt phân hệ cho đơn vị mình (ADR-0011 D1). Không có dòng = bật. Tắt: route trả MODULE_DISABLED; dữ liệu, bút toán giữ nguyên.' },
  // [2026-11-02 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — danh mục bảng: intake_inbox (0057, bể chờ đầu vào)
  // [2026-11-02 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — gộp main sau PHASE-022: migration bể chờ đổi số 0057 → 0058 (0057 = vai trò kiểm soát)
  // [2026-11-02 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — gộp main sau PHASE-011 (0058 = lý do phiếu kế toán): migration bể chờ đổi số 0058 → 0059
  intake_inbox: { group: 'platform', label: 'Bể chờ đầu vào', term: 'Trạm kiểm tra đầu vào', module: 'documents', purpose: 'Chứng từ cửa nạp từ chối: nguyên văn, phát hiện IN-*, điểm, số lần gửi, trạng thái xử lý (ADR-0014). Không phải sổ: không thành sự việc, không bút toán. Dọn theo hạn giữ 90 / 7 ngày.' },
  // [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — danh mục bảng: catalog_rule_reviews (0063, HT09 duyệt luật nhắc)
  // [2026-11-03 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2a: Item Master song song với products (0065)
  // [2026-11-05 02:05 PM Nguyễn Văn Thủy] PHASE-026 — S026-19: hai khung nhìn đọc mới của lõi, 0070 (đóng góp)
  items: { group: 'platform', label: 'Mặt hàng — định danh bất biến', term: 'Item Master', module: 'catalog', purpose: 'item_id ULID bất biến của mặt hàng (không đổi, không xoá, không dùng lại); tên, đơn vị gốc, trạng thái nháp / đang dùng / ngừng. Chạy song song với products, đồng bộ bằng trigger (B2a).' },
  item_codes: { group: 'platform', label: 'Mã hàng có phiên bản', term: 'Item Master', module: 'catalog', purpose: 'Mã hàng (sku, mã vạch, bí danh, mã ngoài) → mặt hàng, có ngày hiệu lực; chỉ thêm, đổi mã = đóng mã cũ + thêm mã mới. Một mã tại một ngày chỉ trỏ một mặt hàng.' },
  entity_attributes: { group: 'platform', label: 'Thuộc tính có hiệu lực của đối tượng / chi nhánh / kho', term: 'Master Data', module: 'catalog', purpose: 'Tên, MST, địa chỉ theo từng phiên bản và ngày hiệu lực — nguồn sự thật tại một ngày; chỉ thêm, đổi thuộc tính = đóng phiên bản cũ + thêm phiên bản mới. Sổ cái ghi partner_attr_id trỏ đúng phiên bản đã dùng.' },
  entity_codes: { group: 'platform', label: 'Mã có phiên bản của đối tượng / chi nhánh / kho', term: 'Master Data', module: 'catalog', purpose: 'Mã (chính, bí danh, mã ngoài) → đối tượng, chi nhánh hoặc kho, có ngày hiệu lực; chỉ thêm, đổi mã = đóng mã cũ + thêm mã mới. Cột code của bảng thực thể là ảnh chụp mã hiện hành, trigger giữ khớp.' },
  item_classification: { group: 'platform', label: 'Phân loại hạch toán theo ngày', term: 'Item Master', module: 'catalog', purpose: 'Loại, nhóm hạch toán, thuế, theo dõi của mặt hàng theo ngày hiệu lực; lịch sử không bị sửa. Chưa phân loại = loại để trống (R-ITEM-8).' },
  // [2026-12-07 10:08 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-5: khai bảng supplier_items (0204, RLS 0211) — db-rules "mọi bảng đã khai nhóm"
  supplier_items: { group: 'catalog', label: 'Hàng NCC chưa ghép mã', term: 'Mã tạm hàng NCC', module: 'mua-hang', purpose: 'Một dòng mỗi cặp (NCC, khoá hàng NCC): mã tạm + item_id cấp cho dòng hoá đơn / phiếu nhập chưa biết là mã nào bên mình, để nhập kho mà không sinh mặt hàng rác; phiếu ghép mã (có duyệt) ghi mã mình + tỉ lệ ĐVT, trạng thái cho_ghep → da_ghep.' },
  // [2026-11-07 05:40 PM Nguyễn Văn Thủy] PHASE-026 — mã số cha – con GĐ 1: danh mục biến thể, 0078 (đóng góp)
  item_variant_kinds: { group: 'platform', label: 'Biến thể mặt hàng', term: 'Item Master', module: 'catalog', purpose: 'Nghĩa của đuôi mã cũ; thay chữ cuối mã bằng một ô chọn. Biến thể tax_flow never (Nội bộ) làm ô Gửi lên thuế luôn tắt.' },
  catalog_rule_reviews: { group: 'platform', label: 'Duyệt luật nhắc danh mục', term: 'Quy định dữ liệu danh mục', module: 'system', purpose: 'Kế toán trưởng của đơn vị duyệt luật nhắc khung Vì sao: đồng ý, sửa câu chữ, hạ cảnh báo mềm xuống nhắc (D023-8). Lịch sử ở nhật ký thao tác.' },
  app_installations: { group: 'platform', label: 'App đã kết nối', term: 'Ứng dụng kết nối', module: 'apps', purpose: 'App chạy riêng (ADR-0011 mức 2) đã kết nối với đơn vị: phạm vi quyền và sự kiện chủ đơn vị đồng ý, trạng thái bật / tắt, muối của bí mật webhook (bí mật không lưu).' },
  // [2026-11-23 10:45 AM Johnny Chu - Chu Hoàng Anh] OKT-SET-1 — ADR-0037: bảng khoá cài đặt open-pos (migration 0180)
  pos_installations: { group: 'platform', label: 'Khoá cài đặt open-pos', term: 'Kết nối open-pos', module: 'connections', purpose: 'Một khoá cho cả mạng WordPress tự cài nhiều cửa hàng (ADR-0037): thuộc tenant chủ (người tạo), lưu băm, thu hồi được. Mỗi yêu cầu vẫn chạy trong đúng một tenant chọn bằng blog đã nối.' },
  pos_installation_blogs: { group: 'platform', label: 'Cửa hàng của khoá cài đặt', term: 'Kết nối open-pos', module: 'connections', purpose: 'Mỗi blog WordPress của một khoá cài đặt: chờ → kế toán của sổ đích nhập mã nối một lần → đã nối (tenant_id). Một sổ chỉ nối một cửa hàng. Kèm lần ping, phiên bản bridge, hàng chờ.' },
  pos_connections: { group: 'platform', label: 'Ping của open-pos (khoá thường)', term: 'Kết nối open-pos', module: 'connections', purpose: 'Blog dùng khoá API thường (bizcity / một cửa hàng) báo ping về sổ của khoá: tên blog, phiên bản bridge, lần ping cuối, hàng chờ.' },
  accounting_units: { group: 'platform', label: 'Đơn vị hạch toán', module: 'branches', purpose: 'Pháp nhân / đơn vị lập báo cáo; chi nhánh thuộc một đơn vị hạch toán.' },
  branches: { group: 'platform', label: 'Đơn vị (cơ cấu tổ chức)', module: 'co-cau', purpose: 'Mọi cấp của cơ cấu là một đơn vị (công ty, miền, chi nhánh, tỉnh, cửa hàng): cha unit_parent_id, đường dẫn unit_path, tên gọi cấp; code của cửa hàng là mã đối chiếu với hệ thống bán hàng (0173, 0174).' },
  warehouses: { group: 'platform', label: 'Kho của chi nhánh', module: 'warehouses', purpose: 'Danh mục kho (DM12): mỗi kho thuộc một chi nhánh; mã kho đối chiếu dòng nhập xuất; kho mặc định nhận dòng không ghi mã kho.' },
  audit_logs: { group: 'platform', label: 'Nhật ký thao tác', module: 'access', purpose: 'Ai làm gì, lúc nào, dữ liệu trước / sau.' },
  mcp_confirm_tokens: { group: 'platform', label: 'Xác nhận thao tác của trợ lý AI', term: 'MCP xác nhận', module: 'system', purpose: 'Trợ lý AI (MCP) muốn ghi gì cũng phải xem trước rồi người dùng đồng ý: mỗi lần xem trước một token dùng một lần, 15 phút, gắn công cụ, người gọi, tham số.' },
  event_outbox: { group: 'platform', label: 'Sự kiện miền (outbox)', term: 'Outbox', module: 'system', purpose: 'Việc đã xảy ra (đã ghi sổ, đã khoá kỳ, danh mục đổi…) ghi cùng giao dịch với dữ liệu; sau commit mới giao cho các phần khác. Chỉ thêm, giữ 90 ngày.' },
  event_deliveries: { group: 'platform', label: 'Giao sự kiện', term: 'Delivery', module: 'system', purpose: 'Mỗi (nơi nhận, sự kiện) một dòng: chờ giao, đã xử lý, hoặc hết lượt thử (dead) — hiện ở tự chẩn đoán.' },
  action_requests: { group: 'platform', label: 'Chống gửi lặp thao tác', term: 'Idempotency', module: 'system', purpose: 'Mỗi lần gọi action ghi kèm Idempotency-Key một dòng: băm nội dung + phản hồi. Gửi lại cùng khoá, cùng nội dung → trả đúng phản hồi cũ, không tạo trùng; khác nội dung → báo lỗi. Giữ 7 ngày.' },
  schema_migrations: { group: 'other', label: 'Lịch sử migration', purpose: 'Các tệp migrations/NNNN_*.sql đã áp vào cơ sở dữ liệu.' },
};

/** Giải thích trigger theo tên hàm trigger. */
export const TRIGGER_NOTES: Record<string, string> = {
  bizcity_entry_accounts_on_insert: 'Ghi dòng sổ mới → dựng dòng bút toán gộp theo tài khoản của bút toán đó (0134).',
  bizcity_entry_accounts_on_update: 'Điền giá vốn (đổi số tiền dòng sổ) → dựng lại dòng bút toán gộp theo tài khoản (0134).',
  bizcity_entry_accounts_on_delete: 'Dọn dòng sổ (việc dọn dữ liệu được phép) → dựng lại / bỏ dòng bút toán gộp (0134).',
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] DB — đối tượng cha – con (0132) (đóng góp)
  bizcity_partner_parent_check: 'Đơn vị mẹ của đối tượng (0132): không tự làm mẹ của mình, không khác đơn vị, không tạo vòng mẹ – con.',
  bizcity_fill_partner_uid: 'Dòng bút toán có đối tượng tự điền định danh dt_ (partner_uid) để báo cáo gộp theo nhóm mẹ – chi nhánh (0132).',
  bizcity_purchase_partner_uid: 'Chứng từ mua tự điền định danh dt_ của nhà cung cấp (0132).',
  bizcity_dimension_uid: 'Mục chiều phân tích mới có định danh bất biến: phòng ban pb_<ULID>, mục khác dm_<ULID> (0130).',
  bizcity_fill_department_uid: 'Dòng sổ ghi định danh phòng ban (department_uid) theo mã phòng ban trong dims lúc ghi (0130).',
  bizcity_branch_own_department: 'Chi nhánh mới chưa chọn phòng ban thì tự có phòng ban riêng (BH + số mã) trên sơ đồ phòng ban, dưới Cửa hàng / Giám đốc chi nhánh (0129).',
  bizcity_warehouse_type_sync: 'Kho phải thuộc một loại có trong danh mục Loại kho; ô kho khuyến mại cũ đi theo loại KKM (0128).',
  bizcity_tenant_seed_warehouse_types: 'Đơn vị mới có sẵn 12 loại kho gốc và nghiệp vụ dùng loại kho (0128).',
  assert_entry_balanced: 'Kiểm lúc kết thúc giao dịch: tổng Nợ phải bằng tổng Có của bút toán, lệch một đồng là huỷ cả giao dịch.',
  forbid_ledger_mutation: 'Sổ cái chỉ được thêm: chặn sửa, xoá dòng đã ghi. Sai thì ghi số âm rồi ghi lại.',
  assert_negative_only_on_reversal: 'Số tiền âm chỉ được ghi trong bút toán ghi số âm (is_reversal = true).',
  forbid_ledger_truncate: 'Chặn xoá sạch bảng sổ cái bằng TRUNCATE.',
  forbid_diagnostic_run_update: 'Kết quả chẩn đoán chỉ được thêm: chặn sửa dòng đã ghi (R-DIAG-5).',
  unit_names_autoadd: 'Khai ĐVT ở mặt hàng (bất kỳ đường ghi nào: form, Excel, đồng bộ, dữ liệu mẫu) mà tên chưa có thì tự thêm vào Danh mục đơn vị tính (unit_names, nguồn auto).',
  unit_names_seed_tenant: 'Tạo đơn vị (tenant) mới thì tự có sẵn danh sách ĐVT thông dụng (Hộp, Lốc, Lốc_4, Thùng…).',
  // [2026-11-01 10:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — P0-1: giải thích trigger 0049 (đầu bút toán, sự việc kế toán)
  guard_ledger_entry_mutation: 'Đầu bút toán không xoá được; chỉ đổi theo ba lối của Kernel: đảo (posted → reversed), cập nhật thông tin đầu khi định khoản lại mà dòng không đổi, điền giá vốn đổi tổng tiền.',
  guard_accounting_event_mutation: 'Sự việc kế toán không xoá được, không đổi doc_key / nguồn / người lập, không lùi phiên bản. Huỷ = trạng thái cancelled qua cửa nạp.',
  guard_ledger_line_mutation: 'Sổ cái chỉ được thêm: chặn sửa, xoá dòng đã ghi. Hai ngoại lệ: tính giá vốn ghi đè số tiền dòng chờ giá vốn (cost_fill) của bút toán còn hiệu lực, không đảo bút toán; điền item_id từ rỗng một lần (mặt hàng tạo sau chứng từ), không đổi gì khác.',
  // [2026-11-04 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2a / B2b: giải thích trigger Item Master (0065, 0066)
  bizcity_items_sync: 'Mọi đường ghi mặt hàng (form, Excel, đồng bộ, chứng từ tự thêm) giữ items / item_codes / item_classification khớp: thêm → mặt hàng + mã; đổi mã → đóng mã cũ, thêm mã mới, định danh giữ nguyên; xoá → ngừng dùng. Bỏ khi mọi đường ghi chuyển sang items (S024-11).',
  bizcity_items_guard: 'Định danh mặt hàng bất biến (R-ITEM-0): không đổi item_id, đơn vị, ngày tạo; không xoá — ngừng dùng bằng status = retired.',
  bizcity_item_codes_guard: 'Mã hàng chỉ thêm (R-ITEM-0): UPDATE duy nhất là đóng hiệu lực (valid_to); một mã tại một ngày chỉ trỏ một mặt hàng (DG-ITEM-1); không xoá.',
  bizcity_item_classification_guard: 'Phân loại hạch toán theo ngày (R-ITEM-5 / 7): không chồng hiệu lực; bản đã đóng không sửa; không xoá.',
  bizcity_item_truncate_guard: 'Chặn xoá sạch bảng định danh mặt hàng bằng TRUNCATE (R-ITEM-0).',
  // [2026-11-08 04:07 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-4: trigger mã có phiên bản của đối tượng / chi nhánh / kho (0085)
  bizcity_entity_codes_guard: 'Mã thực thể chỉ thêm: thực thể phải có thật và cùng đơn vị; UPDATE duy nhất là đóng hiệu lực (valid_to); một mã tại một ngày chỉ trỏ một thực thể.',
  bizcity_entity_codes_sync: 'Mọi đường ghi đối tượng / chi nhánh / kho giữ entity_codes khớp cột code: thêm → mã đầu; đổi code → đóng mã cũ + thêm mã mới; xoá → đóng mã (lịch sử mã giữ lại).',
  bizcity_entity_identity_guard: 'Định danh của đối tượng / chi nhánh / kho không đổi: không đổi id, không đổi đơn vị. Đổi mã bằng cột code, mã cũ được giữ trong entity_codes.',
  bizcity_entity_truncate_guard: 'Chặn xoá sạch bảng mã thực thể (entity_codes) bằng TRUNCATE: mã là lịch sử, chỉ thêm.',
  // [2026-11-08 06:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-19: trigger thuộc tính có hiệu lực và tên đối tượng lúc ghi (0087)
  bizcity_entity_attr_guard: 'Thuộc tính thực thể chỉ thêm: thực thể phải có thật cùng đơn vị; phiên bản liên tục theo ngày; UPDATE duy nhất là đóng hiệu lực (valid_to); chặn chồng hiệu lực.',
  bizcity_entity_attr_truncate_guard: 'Chặn xoá sạch bảng thuộc tính thực thể (entity_attributes) bằng TRUNCATE: lịch sử tên / MST / địa chỉ chỉ thêm.',
  bizcity_entity_attr_at: 'Tra bản thuộc tính (tên, MST, địa chỉ) hiệu lực tại một ngày; không có bản hiệu lực thì bản gần nhất; không có bản nào thì rỗng (không bịa).',
  bizcity_entity_attrs_sync: 'Mọi đường ghi đối tượng / chi nhánh / kho giữ entity_attributes khớp cột name / tax_code / address: thêm → phiên bản 1; đổi → đóng bản cũ + thêm bản mới từ hôm nay; xoá → đóng.',
  bizcity_set_entry_partner: 'Bút toán mới tự lưu tên đối tượng và bản thuộc tính đã dùng theo NGÀY CHỨNG TỪ; bút toán đảo lấy của bút toán gốc. Không đổi về sau.',
  bizcity_set_line_partner: 'Dòng sổ mới tự lưu tên đối tượng và bản thuộc tính đã dùng: cùng đối tượng với đầu bút toán thì cùng bản, khác thì tra theo ngày chứng từ. Không đổi về sau.',
  // [2026-11-04 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-3: họ mặt hàng
  bizcity_items_parent_guard: 'Họ mặt hàng (R-ITEM-3): mặt hàng cha cùng đơn vị, không tự làm cha mình, không tạo vòng.',
  bizcity_items_sync_parent: 'Giữ items.parent_item_id khớp mã cha (products.parent_sku) theo ĐỊNH DANH: đổi mã cha / con không đứt họ; mặt hàng cha thêm sau con thì nhận các con đang chờ.',
  bizcity_set_item_id: 'Dòng mới (sổ cái, kho, giá vốn, đơn vị quy đổi, bảng giá) tự gắn item_id theo mã có hiệu lực tại ngày của dòng; mã chưa có trong danh mục → để rỗng, điền khi mặt hàng được tạo (bizcity_item_fill_refs).',
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] DB — 0121 — dòng nhỏ nhất, MST / cơ cấu theo phiên bản ngày (đóng góp)
  bizcity_fill_wh_tax: 'Dòng sổ / phiếu kho mới: không chọn kho thì lấy kho mặc định của chi nhánh; lưu định danh cn_ / kho_ và MST tại ngày chứng từ (kho → chi nhánh → nút cơ cấu → công ty) (0121).',
  bizcity_versions_warehouse: 'Đổi MST của kho → thêm phiên bản MST theo ngày hiệu lực (0121).',
  bizcity_versions_branch: 'Đổi MST / nút cơ cấu / chi nhánh cha của chi nhánh → thêm phiên bản theo ngày hiệu lực (0121).',
  bizcity_uid_guard: 'Định danh cn_ / kho_ / cc_ / dt_ là bất biến, không sửa được (0121).',
  bizcity_set_line_name: 'Dòng sổ mới tự lưu tên mặt hàng lúc ghi theo item_id. Đổi tên về sau không ảnh hưởng dòng đã ghi (0072).',
};

/**
 * Giải thích mặc định cho các cột lặp lại ở nhiều bảng. Cột có COMMENT riêng trong cơ sở dữ liệu
 * thì dùng COMMENT đó; không có thì dùng câu ở đây.
 */
export const COLUMN_NOTES: Record<string, string> = {
  id: 'Khoá chính, số tự tăng. Chỉ dùng nội bộ; hệ thống khác đối chiếu qua cột mã (code, doc_key, sku…).',
  tenant_id: 'Đơn vị sử dụng (công ty) sở hữu dòng này. Mọi truy vấn đều lọc theo cột này.',
  branch_id: 'Chi nhánh / cửa hàng.',
  partner_id: 'Đối tượng công nợ (khách hàng, nhà cung cấp…).',
  period_id: 'Kỳ kế toán chứa ngày ghi sổ.',
  event_id: 'Sự kiện kế toán (chứng từ gốc) sinh ra dòng này.',
  entry_id: 'Bút toán chứa dòng này.',
  account_code: 'Mã tài khoản kế toán (111, 131, 511…).',
  parent_code: 'Mã tài khoản cấp cha.',
  revenue_account: 'Tài khoản doanh thu.',
  debit: 'Số tiền bên Nợ (cột trái).',
  credit: 'Số tiền bên Có (cột phải).',
  total: 'Tổng tiền.',
  amount: 'Số tiền.',
  amount_before_tax: 'Tiền hàng chưa thuế.',
  tax_amount: 'Tiền thuế GTGT.',
  tax_code: 'Mã loại thuế (thuế suất).',
  qty: 'Số lượng.',
  unit: 'Đơn vị tính.',
  sku: 'Mã hàng.',
  sign: '1 = bán / tăng; −1 = trả lại / điều chỉnh giảm.',
  direction: 'out = bán ra; in = mua vào.',
  doc_type: 'Loại chứng từ: sale (bán), sale_return (trả lại), receipt / payment (thu / chi tiền mặt), bank_receipt / bank_payment (báo có / báo nợ), manual (phiếu kế toán), opening (số dư đầu kỳ), closing (kết chuyển).',
  doc_no: 'Số chứng từ (số phiếu) in trên giấy.',
  doc_date: 'Ngày chứng từ.',
  posting_date: 'Ngày ghi sổ (quyết định kỳ kế toán).',
  invoice_no: 'Số hoá đơn.',
  line_no: 'Số thứ tự dòng.',
  year: 'Năm.',
  last_no: 'Số đã cấp gần nhất.',
  status: 'Trạng thái.',
  kind: 'Phân loại.',
  code: 'Mã (do người dùng đặt, duy nhất trong đơn vị).',
  name: 'Tên.',
  description: 'Diễn giải.',
  payload: 'Nội dung JSON gốc đúng như đã gửi.',
  is_active: 'Còn dùng hay đã ngừng.',
  received_at: 'Thời điểm nhận.',
  created_at: 'Thời điểm tạo.',
  updated_at: 'Thời điểm sửa gần nhất.',
  created_by: 'Người / khoá API tạo.',
  address: 'Địa chỉ.',
  phone: 'Điện thoại.',
  email: 'Email.',
  note: 'Ghi chú.',
  is_demo: 'Dữ liệu mẫu (nạp ở bản thử) — xoá được bằng "Xoá dữ liệu tình huống".',
  updated_by: 'Người sửa gần nhất.',
  created_by_name: 'Tên người tạo.',
  valid_from: 'Hiệu lực từ ngày (trống = không giới hạn).',
  valid_to: 'Hiệu lực đến ngày (trống = không giới hạn).',
  price_includes_vat: 'Giá đã gồm thuế GTGT (false = giá chưa thuế).',
  ncc_sku: 'Mã hàng bên nhà cung cấp (in trên báo giá / hoá đơn của họ) để đối chiếu.',
  approved_at: 'Thời điểm duyệt gần nhất.',
  uploaded_by: 'Người gửi tệp.',
  mime: 'Kiểu tệp (image/png, application/pdf…).',
  size: 'Dung lượng tệp (byte).',
  file_name: 'Tên tệp gốc.',
  owner_id: 'Mã đối tượng tệp gắn vào (mã NCC / id chứng từ / mã chính sách).',
  source: 'Nguồn tạo bản ghi.',
  ratio: 'Tỉ lệ quy đổi về ĐVT nhỏ nhất.',
  weight_kg: 'Khối lượng (kg).',
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng của mặt hàng (0194) (đóng góp)
  shelf_life_value: 'Thời hạn sử dụng: số (> 0); trống = không khai.',
  shelf_life_unit: 'Đơn vị thời hạn sử dụng: day / month (30 ngày) / year (365 ngày).',
  shelf_life_basis: 'Mốc tính hạn dùng: mfg = ngày sản xuất, receipt = ngày nhập hàng.',
  // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế của mặt hàng (0246) (đóng góp)
  declare_tax: 'Khai thuế: true = mặt hàng thuộc diện khai thuế (mặc định), false = không khai thuế; mã đuôi Z luôn false.',
};
