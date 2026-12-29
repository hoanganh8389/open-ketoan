-- Store Day realtime bước 1 (chữ chốt D-SDRT-7, docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md §4): chốt ngày POS không coi "chờ" là "đã ghi".
-- Kernel trả pending (chứng từ ở ACC14 chờ, chưa có bút toán) → hàng chờ ghi da-chuyen = "Đã chuyển kế toán, chờ ghi sổ"; chỉ posted mới là da-ghi.
-- Biên bản chốt tách hai số: so_chung_tu = đã ghi sổ, so_cho_ghi = đã chuyển chờ ghi; trạng thái ngày cho-ghi-so = đã chốt, còn chứng từ chờ kế toán ghi.
-- Không sửa 0027 (đã phát hành). Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core, không chạm sổ.
-- [2026-12-24 04:35 PM Võ Hoàng] STORE-DAY-RT — trạng thái da-chuyen ở hàng chờ ghi sổ, cột so_cho_ghi + trạng thái cho-ghi-so ở biên bản chốt ngày (Võ Hoàng tự quyết định, sếp giao) (đóng góp)

ALTER TABLE cho_ghi_so DROP CONSTRAINT IF EXISTS cho_ghi_so_trang_thai_check;
ALTER TABLE cho_ghi_so ADD CONSTRAINT cho_ghi_so_trang_thai_check CHECK (trang_thai IN ('cho', 'da-chuyen', 'da-ghi', 'loi', 'huy'));
COMMENT ON COLUMN cho_ghi_so.trang_thai IS 'cho = chờ chốt; da-chuyen = đã chuyển kế toán, chờ ghi sổ (Kernel đã nhận, chứng từ ở ACC14 chờ, chưa có bút toán — 0028); da-ghi = Kernel đã ghi sổ; loi = nộp lỗi (sửa rồi chốt lại); huy = huỷ trước khi ghi sổ (không phát sinh bút toán).';
COMMENT ON COLUMN cho_ghi_so.ghi_luc IS 'Lúc Kernel ghi sổ thành công (chỉ khi da-ghi; da-chuyen để trống).';

ALTER TABLE chot_ngay ADD COLUMN so_cho_ghi integer NOT NULL DEFAULT 0;
ALTER TABLE chot_ngay DROP CONSTRAINT IF EXISTS chot_ngay_trang_thai_check;
ALTER TABLE chot_ngay ADD CONSTRAINT chot_ngay_trang_thai_check CHECK (trang_thai IN ('da-chot', 'cho-ghi-so', 'chot-loi'));
COMMENT ON COLUMN chot_ngay.so_cho_ghi IS 'Số chứng từ của ngày đã chuyển kế toán, chờ ghi sổ (da-chuyen) lúc chốt gần nhất — không tính là đã ghi (0028).';
COMMENT ON COLUMN chot_ngay.so_chung_tu IS 'Số chứng từ Kernel đã ghi sổ qua các lần chốt (không gồm chứng từ đã chuyển còn chờ ghi).';
COMMENT ON COLUMN chot_ngay.trang_thai IS 'da-chot = mọi chứng từ đã ghi sổ; cho-ghi-so = đã chốt, còn chứng từ đã chuyển kế toán chờ ghi sổ (0028); chot-loi = còn chứng từ nộp lỗi (sửa rồi chốt lại).';
