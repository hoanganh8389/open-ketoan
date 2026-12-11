-- [2026-12-11 05:30 PM Johnny Chu - Chu Hoàng Anh] HOADONZ — duyệt migration cờ hoá đơn theo dòng bill Z của chứng từ bán (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-11 05:30 PM Nguyễn Văn Thủy] HOADONZ — DÒNG QUÀ BILL Z TRÊN CHỨNG TỪ BÁN: một đơn bán có bill chính (có hoá đơn) và bill Z (quà không hoá đơn,
--   mã đơn + "Z") cùng một chứng từ kế toán. Chứng từ bán ghi danh sách dòng bill Z ở extra.zLines (lineKey dòng của máy bán; dòng tách lô "~n" cùng gốc).
--   Dòng sổ kho của các dòng đó mang cờ khong_hoa_don; dòng khác theo luật 0231. Chỉ thay hàm trigger, không đổi dữ liệu cũ.

CREATE OR REPLACE FUNCTION bizcity_im_hoa_don() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_payload jsonb; v_key text;
BEGIN
  NEW.hoa_don := bizcity_hoa_don_dong_kho(NEW.tenant_id, NEW.event_id, NEW.reason_code);
  IF NEW.hoa_don = 'co_hoa_don' THEN
    SELECT e.payload INTO v_payload FROM accounting_events e WHERE e.id = NEW.event_id;
    IF jsonb_typeof(v_payload->'extra'->'zLines') = 'array' THEN
      v_key := split_part(COALESCE(v_payload->'lines'->(NEW.line_no - 1)->>'lineKey', ''), '~', 1);
      IF v_key <> '' AND (v_payload->'extra'->'zLines') ? v_key THEN NEW.hoa_don := 'khong_hoa_don'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
COMMENT ON FUNCTION bizcity_im_hoa_don() IS 'Trigger cờ hoá đơn dòng sổ kho: theo chứng từ nguồn (0231) + dòng bill Z của chứng từ bán (extra.zLines, 0233)';
