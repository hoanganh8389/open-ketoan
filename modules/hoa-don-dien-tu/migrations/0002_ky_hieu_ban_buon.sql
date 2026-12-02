-- Ký hiệu hoá đơn bán buôn riêng (module hoa-don-dien-tu, phiếu NT-BH-079 §2.4): vẫn mẫu số 1, chỉ tách KÝ HIỆU để dải số hoá đơn bán buôn
-- riêng (vd bán lẻ C26TLE, bán buôn C26TBB). Khai theo sổ (mặc định) và theo chi nhánh (riêng). Trống = dùng ký hiệu chung.
-- Chạy bằng vai trò mod_hoa_don_dien_tu_owner trong schema mod_hoa_don_dien_tu: chỉ thêm cột vào bảng của module.
-- [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: cột ký hiệu bán buôn ở sổ và chi nhánh (đóng góp)

ALTER TABLE so ADD COLUMN invoice_series_wholesale text NOT NULL DEFAULT '';
COMMENT ON COLUMN so.invoice_series_wholesale IS 'Ký hiệu hoá đơn BÁN BUÔN mặc định (phiếu bán Loại bán = Bán buôn, NT-BH-079); trống = dùng ký hiệu chung (invoice_series). Cùng mẫu số.';

ALTER TABLE chi_nhanh ADD COLUMN invoice_series_wholesale text NOT NULL DEFAULT '';
COMMENT ON COLUMN chi_nhanh.invoice_series_wholesale IS 'Ký hiệu hoá đơn BÁN BUÔN của chi nhánh; trống = theo ký hiệu bán buôn của sổ, sổ cũng trống thì dùng ký hiệu chung của chi nhánh.';
