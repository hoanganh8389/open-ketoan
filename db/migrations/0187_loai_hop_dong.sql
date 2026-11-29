-- [2026-11-29 08:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hợp đồng xuyên suốt (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: Loại hợp đồng thành danh mục cấu hình (dimensions kind contract_type), nạp sẵn HD01…HD99 cho mọi đơn vị;
-- sổ chứng từ lấy tiêu đề theo tên loại. Mã khoá loại = giá trị extra.type hợp đồng đã có (goods_supplier, rent…) — KHÔNG sửa dữ liệu hợp đồng cũ (đóng góp)

ALTER TABLE public.dimensions DROP CONSTRAINT IF EXISTS dimensions_kind_check;
ALTER TABLE public.dimensions ADD CONSTRAINT dimensions_kind_check CHECK (kind = ANY (ARRAY[
  'cost_item', 'department', 'contract', 'employee', 'case', 'project', 'capital_source', 'tool_group', 'usage_purpose', 'cash_item', 'contract_type'
]::text[]));

INSERT INTO public.dimensions (tenant_id, kind, code, name, note, is_active, extra)
SELECT t.id, 'contract_type', v.code, v.name, '', true, v.flags
FROM public.tenants t
CROSS JOIN (VALUES
    ('goods_supplier', 'Mua hàng hoá', '{"ma":"HD01","group":"purchase","partnerKind":"supplier","hasItems":true,"hasPrices":true,"hasSchedule":false,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Đơn mua","Nhập kho","Trả hàng","Hoá đơn","Thanh toán"],"fields":[]}'::jsonb),
    ('sale', 'Bán hàng hoá', '{"ma":"HD02","group":"sale","partnerKind":"customer","hasItems":true,"hasPrices":true,"hasSchedule":false,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Đơn bán","Xuất kho","Hoá đơn","Thu tiền"],"fields":["Doanh số cam kết"]}'::jsonb),
    ('service', 'Mua dịch vụ', '{"ma":"HD03","group":"expense","partnerKind":"supplier","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Nghiệm thu","Hoá đơn","Thanh toán"],"fields":["Nội dung dịch vụ","Khối lượng"]}'::jsonb),
    ('rent', 'Thuê nhà, mặt bằng', '{"ma":"HD04","group":"expense","partnerKind":"landlord","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":true,"hasRenewal":true,"hasApplications":false,"docs":["Đặt cọc","Chi phí thuê","Thanh toán","Hoàn cọc"],"fields":["Địa điểm thuê","Diện tích (m²)"]}'::jsonb),
    ('transport', 'Vận chuyển', '{"ma":"HD05","group":"expense","partnerKind":"supplier","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Xác nhận vận chuyển","Chi phí","Thanh toán"],"fields":["Tuyến","Đơn giá","Bên chịu phí"]}'::jsonb),
    ('display', 'Trưng bày', '{"ma":"HD06","group":"expense","partnerKind":"supplier","hasItems":false,"hasPrices":false,"hasSchedule":false,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Xác nhận thực hiện","Đối soát","Thu / chi tiền"],"fields":["Nhãn hàng","Vị trí","Mức hỗ trợ"]}'::jsonb),
    ('marketing', 'Truyền thông, marketing', '{"ma":"HD07","group":"expense","partnerKind":"supplier","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":false,"hasRenewal":false,"hasApplications":false,"docs":["Nghiệm thu","Hoá đơn","Thanh toán"],"fields":["Kênh","KPI","Ngân sách"]}'::jsonb),
    ('ecommerce', 'Sàn TMĐT, Ecom, livestream', '{"ma":"HD08","group":"sale","partnerKind":"platform","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Đối soát doanh thu","Phí sàn","Thu tiền sàn"],"fields":["Nền tảng","Gian hàng","Phí / hoa hồng (%)","Kỳ đối soát"]}'::jsonb),
    ('asset_service', 'Mua tài sản, công cụ dụng cụ', '{"ma":"HD09","group":"expense","partnerKind":"supplier","hasItems":true,"hasPrices":false,"hasSchedule":false,"hasDeposit":false,"hasRenewal":false,"hasApplications":false,"docs":["Nhập tài sản","Bàn giao","Thanh toán"],"fields":["Bảo hành (tháng)"]}'::jsonb),
    ('retail', 'Mua lẻ, phát sinh', '{"ma":"HD10","group":"purchase","partnerKind":"supplier","hasItems":false,"hasPrices":false,"hasSchedule":false,"hasDeposit":false,"hasRenewal":false,"hasApplications":false,"docs":["Nhập mua","Chi phí","Thanh toán"],"fields":["Căn cứ giao dịch"],"isRecord":true}'::jsonb),
    ('partnership', 'Hợp tác kinh doanh', '{"ma":"HD11","group":"internal","partnerKind":"any","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":false,"hasRenewal":false,"hasApplications":true,"docs":["Đối soát","Quyết toán","Thu / chi tiền"],"fields":["Tỷ lệ phân chia (%)"]}'::jsonb),
    ('credit', 'Tín dụng, vay', '{"ma":"HD12","group":"finance","partnerKind":"any","hasItems":false,"hasPrices":false,"hasSchedule":true,"hasDeposit":false,"hasRenewal":false,"hasApplications":false,"docs":["Giải ngân","Trả lãi","Trả gốc"],"fields":["Hạn mức","Lãi suất (%/năm)"]}'::jsonb),
    ('other', 'Khác', '{"ma":"HD99","group":"internal","partnerKind":"any","hasItems":false,"hasPrices":false,"hasSchedule":false,"hasDeposit":false,"hasRenewal":false,"hasApplications":false,"docs":[],"fields":[]}'::jsonb)
) AS v(code, name, flags)
ON CONFLICT (tenant_id, kind, code) DO NOTHING;

-- Hợp đồng: tiêu đề sổ chứng từ = tên loại hợp đồng (danh mục), loại chưa khai thì 'Hợp đồng'.
CREATE OR REPLACE FUNCTION bizcity_doc_sync_contract() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_ref text;
  v_raw text;
  v_type text;
  v_title text;
BEGIN
  IF NEW.kind <> 'contract' OR NEW.code ~ '\s' THEN RETURN NULL; END IF;
  v_ref := 'hop-dong.contract:' || NEW.code;
  v_type := COALESCE(NULLIF(NEW.extra->>'type', ''), 'other');
  v_raw := COALESCE(NULLIF(NEW.extra->>'status', ''), CASE WHEN NEW.is_active THEN 'active' ELSE 'liquidated' END);
  SELECT 'Hợp đồng ' || lower(left(d.name, 1)) || substr(d.name, 2) INTO v_title FROM public.dimensions d WHERE d.tenant_id = NEW.tenant_id AND d.kind = 'contract_type' AND d.code = v_type;
  PERFORM bizcity_doc_put(NEW.tenant_id, v_ref, 'hop-dong',
    CASE v_type WHEN 'goods_supplier' THEN 'purchase.contract' ELSE 'contract.' || v_type END,
    NEW.code,
    CASE WHEN COALESCE(NEW.extra->>'signedDate', '') ~ '^\d{4}-\d{2}-\d{2}$' THEN (NEW.extra->>'signedDate')::date END,
    COALESCE(NEW.extra->'branchCodes'->>0, ''), COALESCE(NEW.extra->>'partnerCode', ''),
    COALESCE(v_title, CASE v_type WHEN 'goods_supplier' THEN 'Hợp đồng mua hàng hoá' WHEN 'sale' THEN 'Hợp đồng bán hàng hoá' WHEN 'service' THEN 'Hợp đồng mua dịch vụ' WHEN 'rent' THEN 'Hợp đồng thuê nhà, mặt bằng' WHEN 'transport' THEN 'Hợp đồng vận chuyển' WHEN 'display' THEN 'Hợp đồng trưng bày' WHEN 'marketing' THEN 'Hợp đồng truyền thông, marketing' WHEN 'ecommerce' THEN 'Hợp đồng sàn TMĐT, Ecom, livestream' WHEN 'asset_service' THEN 'Hợp đồng mua tài sản, công cụ dụng cụ' WHEN 'retail' THEN 'Hợp đồng mua lẻ, phát sinh' WHEN 'partnership' THEN 'Hợp đồng hợp tác kinh doanh' WHEN 'credit' THEN 'Hợp đồng tín dụng, vay' WHEN 'other' THEN 'Hợp đồng khác' ELSE 'Hợp đồng' END),
    CASE WHEN COALESCE(NEW.extra->>'value', '') ~ '^-?\d+(\.\d+)?$' THEN (NEW.extra->>'value')::numeric ELSE 0 END,
    v_raw,
    CASE v_raw WHEN 'draft' THEN 'draft' WHEN 'pending' THEN 'pending' WHEN 'liquidated' THEN 'done' WHEN 'cancelled' THEN 'cancelled' ELSE 'in_progress' END,
    jsonb_build_object('code', NEW.code, 'name', NEW.name, 'note', NEW.note, 'extra', NEW.extra - ARRAY['status', 'createdBy']),
    jsonb_strip_nulls(jsonb_build_object('name', NEW.name, 'startDate', NEW.extra->'startDate', 'endDate', NEW.extra->'endDate',
      'branches', NEW.extra->'branchCodes', 'brands', NEW.extra->'brandCodes', 'items', jsonb_array_length(COALESCE(NEW.extra->'skus', '[]'::jsonb)))),
    COALESCE(NEW.extra->>'createdBy', ''), NULL, NULL, '', NULL);
  RETURN NULL;
END $$;
