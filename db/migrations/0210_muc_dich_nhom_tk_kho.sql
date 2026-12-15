-- [2026-12-05 02:20 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration nhóm TK kho của mục đích mua + loại kho CCDC / vật tư (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-05 02:20 PM Nguyễn Văn Thủy] HD — LUỒNG MỘT NGUỒN: Loại hàng → Mục đích mua → Nhóm TK kho → Phân kho (loại kho mang TK chi tiết) → bút toán.
--   Căn cứ: chế độ kế toán hạch toán hàng tồn kho theo bản chất (152 NVL, 153 CCDC, 156 hàng hoá); tài liệu nghiệp vụ kế toán mục 4 / AC4
--   "xuất CCDC từ kho: Nợ 242 / Có 153" → CCDC nằm kho phải ở TK 153.
--   1. Mục đích mua nhập kho vẫn KHÔNG mang TK (0203: Nợ theo loại kho, khớp giá vốn khi xuất) nhưng mang NHÓM (đầu TK, nhiều nhóm cách bằng dấu phẩy):
--      Hàng hóa 156 · Nguyên vật liệu, bao bì 152,1532 · CCDC nhập kho 1531. Phân kho của phiếu nhập phải thuộc nhóm (kiểm ở MH11).
--   2. Hai loại kho mới: KCCDC (TK 1531), KVT (TK 1532) — chỉ gieo khi đơn vị có TK đó; được dùng ở nhập mua, trả NCC, chuyển kho, nhập / xuất khác.
--      Thường chỉ kho tổng / văn phòng có; cửa hàng mua CCDC dùng ngay thì chọn "CCDC xuất dùng" (Nợ 242), không qua kho.
--   3. Đơn vị mới: bizcity_seed_warehouse_types gieo thêm hai loại kho. Chạy lại an toàn. (đóng góp)
ALTER TABLE stock_purposes ADD COLUMN IF NOT EXISTS stock_account_group text;
COMMENT ON COLUMN stock_purposes.stock_account_group IS 'Mục đích mua nhập kho: đầu TK kho hợp lệ, nhiều nhóm cách dấu phẩy (156 / 152,1532 / 1531); phân kho của phiếu phải có TK loại kho bắt đầu bằng một nhóm. Trống = không kiểm.';
UPDATE stock_purposes SET stock_account_group = CASE code WHEN 'MUA-HH' THEN '156' WHEN 'MUA-VT' THEN '152,1532' WHEN 'MUA-CCDC-KHO' THEN '1531' END
 WHERE direction = 'purchase' AND to_stock AND stock_account_group IS NULL AND code IN ('MUA-HH', 'MUA-VT', 'MUA-CCDC-KHO');

INSERT INTO warehouse_types (tenant_id, code, name, purpose, can_sell, owned, track_expiry, account_prefix, is_system, sort_order)
SELECT a.tenant_id, x.code, x.name, x.purpose, false, true, false, x.acc, true, x.so
  FROM (VALUES ('KCCDC', 'Kho công cụ dụng cụ', 'CCDC mua về chờ xuất dùng cho cửa hàng / bộ phận', '1531', 13),
               ('KVT',   'Kho vật tư, bao bì',  'Bao bì, vật tư bán hàng chờ xuất dùng',           '1532', 14)) AS x(code, name, purpose, acc, so)
  JOIN accounts a ON a.code = x.acc AND a.is_posting
  WHERE EXISTS (SELECT 1 FROM warehouse_types t WHERE t.tenant_id = a.tenant_id)
ON CONFLICT (tenant_id, code) DO NOTHING;

UPDATE warehouse_type_ops o SET type_codes = o.type_codes || ARRAY['KCCDC'], updated_by = 'migration:0210', updated_at = now()
 WHERE o.op IN ('purchase_in', 'purchase_return_out', 'transfer', 'stock_in_other', 'stock_out_other') AND NOT ('KCCDC' = ANY (o.type_codes))
   AND EXISTS (SELECT 1 FROM warehouse_types t WHERE t.tenant_id = o.tenant_id AND t.code = 'KCCDC');
UPDATE warehouse_type_ops o SET type_codes = o.type_codes || ARRAY['KVT'], updated_by = 'migration:0210', updated_at = now()
 WHERE o.op IN ('purchase_in', 'purchase_return_out', 'transfer', 'stock_in_other', 'stock_out_other') AND NOT ('KVT' = ANY (o.type_codes))
   AND EXISTS (SELECT 1 FROM warehouse_types t WHERE t.tenant_id = o.tenant_id AND t.code = 'KVT');

CREATE OR REPLACE FUNCTION bizcity_seed_warehouse_types(p_tenant bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO warehouse_types (tenant_id, code, name, purpose, can_sell, owned, track_expiry, account_prefix, is_system, sort_order)
  SELECT p_tenant, x.* FROM (VALUES
    ('KHH',   'Kho hàng hóa kinh doanh', 'Hàng đủ điều kiện bán',                         true,  true,  true,  '1561', true, 1),
    ('KKM',   'Kho hàng khuyến mại',     'Hàng dành riêng cho chương trình khuyến mại',   false, true,  true,  '1561', true, 2),
    ('KHG',   'Kho hàng gửi bán',        'Hàng gửi đại lý, chưa bán',                     false, true,  true,  '157',  true, 3),
    ('KTL',   'Kho hàng trả lại',        'Hàng khách trả, chờ kiểm tra',                  false, true,  true,  '1561', true, 4),
    ('KCL',   'Kho hàng cách ly',        'Hàng chờ kiểm tra chất lượng',                  false, true,  true,  '1561', true, 5),
    ('KLO',   'Kho hàng lỗi',            'Hàng hư hỏng, không đạt tiêu chuẩn',            false, true,  true,  '1561', true, 6),
    ('KHHAN', 'Kho hàng cận hạn',        'Hàng gần hết hạn — bán theo chính sách',        true,  true,  true,  '1561', true, 7),
    ('KHHSD', 'Kho hàng hết hạn',        'Hàng hết hạn — chỉ tiêu huỷ, không bán',        false, true,  true,  '1561', true, 8),
    ('KDC',   'Kho hàng điều chuyển',    'Hàng đang vận chuyển giữa các kho',             false, true,  true,  '1561', true, 9),
    ('KNB',   'Kho hàng nhận giữ hộ',    'Hàng của bên khác — chỉ theo dõi số lượng',     false, false, false, '',     true, 10),
    ('KCB',   'Kho hàng chờ bán',        'Hàng đã giữ cho đơn bán',                       false, true,  true,  '1561', true, 11),
    ('KCC',   'Kho hàng chờ chứng từ',   'Hàng đã nhận nhưng chưa đủ hồ sơ',              false, true,  true,  '1561', true, 12),
    ('KCCDC', 'Kho công cụ dụng cụ',     'CCDC mua về chờ xuất dùng cho cửa hàng / bộ phận', false, true, false, '1531', true, 13),
    ('KVT',   'Kho vật tư, bao bì',      'Bao bì, vật tư bán hàng chờ xuất dùng',          false, true,  false, '1532', true, 14)
  ) AS x(code, name, purpose, can_sell, owned, track_expiry, account_prefix, is_system, sort_order)
  ON CONFLICT (tenant_id, code) DO NOTHING;
  INSERT INTO warehouse_type_ops (tenant_id, op, type_codes)
  SELECT p_tenant, o.op, o.codes FROM (VALUES
    ('purchase_in',         ARRAY['KHH','KKM','KCL','KCC','KCCDC','KVT']),
    ('purchase_return_out', ARRAY['KHH','KLO','KHHAN','KTL','KCL','KKM','KCCDC','KVT']),
    ('sale_out',            ARRAY['KHH','KHHAN','KKM']),
    ('sale_return_in',      ARRAY['KTL','KHH','KKM']),
    ('gift_in',             ARRAY['KKM','KNB','KHH']),
    ('gift_out',            ARRAY['KKM','KHH']),
    ('transfer',            ARRAY['KHH','KKM','KTL','KCL','KLO','KHHAN','KHHSD','KHG','KDC','KCB','KCC','KCCDC','KVT']),
    ('stock_in_other',      ARRAY['KHH','KKM','KCL','KNB','KCCDC','KVT']),
    ('stock_out_other',     ARRAY['KHHSD','KLO','KHH','KKM','KCCDC','KVT']),
    ('consignment_out',     ARRAY['KHG'])
  ) AS o(op, codes)
  ON CONFLICT (tenant_id, op) DO NOTHING;
$$;
COMMENT ON FUNCTION bizcity_seed_warehouse_types(bigint) IS 'Nạp loại kho gốc + nghiệp vụ dùng loại kho (0128); chạy lại không ghi đè. 0178: khách trả hàng nhận cả KKM. 0202: TK kho chi tiết 1561. 0210: thêm KCCDC (1531), KVT (1532).';
