-- [2026-12-04 04:27 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration TK loại kho chi tiết 156 → 1561 (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 04:27 PM Nguyễn Văn Thủy] HD — TÀI KHOẢN KHO CỦA LOẠI KHO DÙNG TÀI KHOẢN CHI TIẾT:
-- 0128 / 0178 gieo account_prefix = '156' (tài khoản tổng hợp) cho 10 loại kho có sở hữu → màn DM18 báo đỏ, bộ định khoản bỏ qua TK tổng hợp
-- và dùng TK kho của Tài khoản ngầm định (thực tế 1561). Đổi sang TK chi tiết 1561 "Giá mua hàng hoá" (TT 99/2025/TT-BTC; bảng nghiệp vụ kho
-- của kế toán: Nợ 156 / Có …) → bút toán KHÔNG đổi (vẫn 1561), chỉ hết báo đỏ và nguồn tài khoản rõ ràng.
--   - Chỉ đổi dòng đang đúng '156' và khi đơn vị có TK 1561 chi tiết đang dùng; loại kho đã khai TK khác giữ nguyên.
--   - KHÔNG đổi KHG (157 Hàng gửi đi bán): TK chi tiết 1579 của đơn vị là "Hàng lưu chuyển trong chi nhánh", không phải hàng gửi đại lý →
--     chờ kế toán mở TK chi tiết cho hàng gửi đại lý (ví dụ 1571). KHG hiện chưa có kho nào dùng.
--   - Đơn vị mới: bộ mặc định (bizcity_seed_warehouse_types) gieo '1561' thay '156'. (đóng góp)

UPDATE warehouse_types wt
   SET account_prefix = '1561', updated_at = now()
 WHERE wt.account_prefix = '156'
   AND EXISTS (SELECT 1 FROM accounts a WHERE a.tenant_id = wt.tenant_id AND a.code = '1561' AND a.is_posting AND a.is_active);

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
    ('KCC',   'Kho hàng chờ chứng từ',   'Hàng đã nhận nhưng chưa đủ hồ sơ',              false, true,  true,  '1561', true, 12)
  ) AS x(code, name, purpose, can_sell, owned, track_expiry, account_prefix, is_system, sort_order)
  ON CONFLICT (tenant_id, code) DO NOTHING;
  INSERT INTO warehouse_type_ops (tenant_id, op, type_codes)
  SELECT p_tenant, o.op, o.codes FROM (VALUES
    ('purchase_in',         ARRAY['KHH','KKM','KCL','KCC']),
    ('purchase_return_out', ARRAY['KHH','KLO','KHHAN','KTL','KCL','KKM']),
    ('sale_out',            ARRAY['KHH','KHHAN','KKM']),
    ('sale_return_in',      ARRAY['KTL','KHH','KKM']),
    ('gift_in',             ARRAY['KKM','KNB','KHH']),
    ('gift_out',            ARRAY['KKM','KHH']),
    ('transfer',            ARRAY['KHH','KKM','KTL','KCL','KLO','KHHAN','KHHSD','KHG','KDC','KCB','KCC']),
    ('stock_in_other',      ARRAY['KHH','KKM','KCL','KNB']),
    ('stock_out_other',     ARRAY['KHHSD','KLO','KHH','KKM']),
    ('consignment_out',     ARRAY['KHG'])
  ) AS o(op, codes)
  ON CONFLICT (tenant_id, op) DO NOTHING;
$$;
COMMENT ON FUNCTION bizcity_seed_warehouse_types(bigint) IS 'Nạp 12 loại kho gốc + nghiệp vụ dùng loại kho (0128); chạy lại không ghi đè. 0178: khách trả hàng nhận cả KKM. 0202: TK kho chi tiết 1561 (KHG giữ 157 chờ TK chi tiết hàng gửi đại lý).';
