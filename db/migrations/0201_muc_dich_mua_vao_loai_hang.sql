-- [2026-12-04 11:33 AM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration mục đích mua vào + thuộc tính loại hàng (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 11:33 AM Nguyễn Văn Thủy] HD — KHAI BÁO TẬP TRUNG, BƯỚC A2 + A3 (bỏ nhóm hạch toán, tài khoản đi theo MỤC ĐÍCH):
--   1) Mục đích (stock_purposes) thêm chiều "purchase" = MUA VÀO: hàng mua về dùng vào việc gì thì Nợ tài khoản nấy
--      (TT 99/2025/TT-BTC: hàng để bán / vật tư / CCDC nhập kho → 15x; CCDC đưa dùng ngay → 242 "Chi phí chờ phân bổ";
--       TSCĐ (TT 45/2013 sửa bởi TT 30/2025: nguyên giá từ 30 triệu, dùng trên 1 năm) → 211; dịch vụ → 641 / 642).
--      Kèm 4 cờ: vào kho (ghi thẻ kho), bước sau (ghi tăng CCDC / TSCĐ / chi phí chờ phân bổ), bắt mã hàng, bắt khoản mục chi phí.
--      Mục đích vào kho được để trống tài khoản = lấy tài khoản kho theo loại kho (như phiếu nhập mua hiện nay).
--   2) Loại hàng (item_classes kind = type) thêm tính chất + mục đích mặc định — KHÔNG mang tài khoản (tài khoản ở mục đích).
--   Dữ liệu mục đích mua vào gốc nạp ở packages/kernel/src/modules/posting-config/scheme.routes.ts (theo tài khoản có của từng đơn vị) (đóng góp)

-- 1. Mục đích: thêm chiều mua vào + cờ
ALTER TABLE stock_purposes DROP CONSTRAINT IF EXISTS stock_purposes_direction_check;
ALTER TABLE stock_purposes ADD CONSTRAINT stock_purposes_direction_check CHECK (direction IN ('increase', 'decrease', 'both', 'purchase'));

ALTER TABLE stock_purposes ALTER COLUMN account_code DROP NOT NULL;
ALTER TABLE stock_purposes ADD COLUMN IF NOT EXISTS to_stock      boolean NOT NULL DEFAULT false;
ALTER TABLE stock_purposes ADD COLUMN IF NOT EXISTS follow_up     text    NOT NULL DEFAULT 'none';
ALTER TABLE stock_purposes ADD COLUMN IF NOT EXISTS require_item  boolean NOT NULL DEFAULT false;
ALTER TABLE stock_purposes ADD COLUMN IF NOT EXISTS require_cost  boolean NOT NULL DEFAULT false;

ALTER TABLE stock_purposes DROP CONSTRAINT IF EXISTS stock_purposes_follow_up_check;
ALTER TABLE stock_purposes ADD CONSTRAINT stock_purposes_follow_up_check CHECK (follow_up IN ('none', 'tool', 'fixed_asset', 'prepaid'));
-- Chỉ mục đích mua vào có vào kho được để trống tài khoản (lấy theo loại kho); mọi mục đích khác phải có tài khoản.
ALTER TABLE stock_purposes DROP CONSTRAINT IF EXISTS stock_purposes_account_required;
ALTER TABLE stock_purposes ADD CONSTRAINT stock_purposes_account_required CHECK (account_code IS NOT NULL OR (direction = 'purchase' AND to_stock));
-- Cờ mua vào chỉ có nghĩa ở chiều purchase.
ALTER TABLE stock_purposes DROP CONSTRAINT IF EXISTS stock_purposes_purchase_flags;
ALTER TABLE stock_purposes ADD CONSTRAINT stock_purposes_purchase_flags CHECK (direction = 'purchase' OR (NOT to_stock AND follow_up = 'none' AND NOT require_item AND NOT require_cost));

COMMENT ON TABLE stock_purposes IS 'Mục đích (0140, mua vào 0201): mua vào dùng vào việc gì (purchase) hoặc xuất / tăng kho không bán (decrease / increase / both) → tài khoản đối ứng.';
COMMENT ON COLUMN stock_purposes.direction IS 'purchase = mua vào (dòng hoá đơn / phiếu mua chọn mục đích → Nợ tài khoản của mục đích); decrease = phiếu giảm kho; increase = phiếu tăng kho; both = cả hai (0201).';
COMMENT ON COLUMN stock_purposes.account_code IS 'Tài khoản đối ứng (chi tiết, trong phạm vi của màn Quy tắc hạch toán). Trống chỉ khi mua vào có vào kho = lấy tài khoản kho theo loại kho (0201).';
COMMENT ON COLUMN stock_purposes.to_stock IS 'Mua vào có nhập kho (ghi thẻ kho, tính giá vốn) — hàng để bán, vật tư, CCDC nhập kho. Chỉ chiều purchase (0201).';
COMMENT ON COLUMN stock_purposes.follow_up IS 'Bước sau khi ghi sổ mua: none · tool (ghi tăng công cụ dụng cụ, phân bổ dần) · fixed_asset (ghi tăng tài sản cố định, khấu hao) · prepaid (chi phí chờ phân bổ). Chỉ chiều purchase (0201).';
COMMENT ON COLUMN stock_purposes.require_item IS 'Dòng mua theo mục đích này phải có mã hàng (hàng nhập kho). Chỉ chiều purchase (0201).';
COMMENT ON COLUMN stock_purposes.require_cost IS 'Dòng mua theo mục đích này phải chọn khoản mục chi phí / nơi chịu chi phí (dịch vụ, chi phí). Chỉ chiều purchase (0201).';

-- 2. Loại hàng: tính chất + mặc định (không tài khoản)
ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS nature                text;
ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS track_identifier      boolean NOT NULL DEFAULT false;
ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS purchase_purpose_code text;
ALTER TABLE item_classes ADD COLUMN IF NOT EXISTS issue_purpose_code    text;
ALTER TABLE item_classes DROP CONSTRAINT IF EXISTS item_classes_nature_check;
ALTER TABLE item_classes ADD CONSTRAINT item_classes_nature_check CHECK (nature IS NULL OR (kind = 'type' AND nature IN ('goods', 'service')));

COMMENT ON COLUMN item_classes.nature IS 'Chỉ loại hàng (kind = type): goods = vật phẩm (có số lượng, có thể nhập kho) · service = dịch vụ (không tồn kho) (0201).';
COMMENT ON COLUMN item_classes.track_identifier IS 'Chỉ loại hàng: mặt hàng mới thuộc loại này mặc định theo dõi mã định danh (lô / từng sản phẩm) (0201).';
COMMENT ON COLUMN item_classes.purchase_purpose_code IS 'Chỉ loại hàng: mục đích mua vào gợi ý (stock_purposes chiều purchase) khi dòng mua là mặt hàng loại này; người lập vẫn đổi được (0201).';
COMMENT ON COLUMN item_classes.issue_purpose_code IS 'Chỉ loại hàng: mục đích xuất gợi ý (stock_purposes chiều decrease / both) khi xuất dùng không bán (0201).';

-- Mặc định cho 7 loại hàng chuẩn (bizcity_seed_variant_kinds) của mọi đơn vị; loại tự thêm để người dùng khai.
UPDATE item_classes ic SET
  nature = d.nature,
  purchase_purpose_code = COALESCE(ic.purchase_purpose_code, d.buy),
  issue_purpose_code = COALESCE(ic.issue_purpose_code, d.issue)
FROM (VALUES
  ('HANG-BAN',  'goods',   'MUA-HH',        NULL),
  ('QUA',       'goods',   'MUA-HH',        'XQUA'),
  ('VAT-TU',    'goods',   'MUA-VT',        'DUNG-BH'),
  ('TRUNG-BAY', 'goods',   'MUA-CCDC',      NULL),
  ('CCDC',      'goods',   'MUA-CCDC',      NULL),
  ('TAI-SAN',   'goods',   'MUA-TSCD',      NULL),
  ('DICH-VU',   'service', 'MUA-DV-BH',     NULL)
) AS d(code, nature, buy, issue)
WHERE ic.kind = 'type' AND ic.code = d.code AND ic.nature IS NULL;
