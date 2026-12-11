// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 §3.2: KHUNG JSON CHUẨN hop_dong_ai@1 — mọi văn bản (hợp đồng, phụ lục, thông báo chương trình,
// mẫu chưa điền, bản đang đàm phán) về cùng một khung; thứ không có ô cố định vẫn giữ (khac, chuong_trinh, tai_san_thue…). Câu lệnh rút từ 6 bản scan mẫu (đóng góp)
import { POLICY_LABEL, RULE_HINT } from '@bizcity/mua-hang-domain';

export const KHUNG = 'hop_dong_ai@1';

/** Loại hợp đồng gửi AI: mã, tên, nhãn các trường riêng. */
export interface LoaiChoAi { code: string; name: string; fields: string[] }
export interface BoiCanh { congTy: { ten: string; mst: string }; donVi: { ma: string; ten: string; mst: string }[]; loai: LoaiChoAi[]; mauHoc: { ten: string; phamVi: string; goiY: string; suaLai: { truong: string; aiDoc: string; dungLa: string }[] }[]; goiYNguoiDung: string; loaiChon: string }

const LOAI_VAN_BAN = 'hop_dong | phu_luc | thong_bao_chuong_trinh | bao_gia | bien_ban | mau_chua_dien | khac';

/** Câu lệnh hệ thống — CỐ ĐỊNH (cho bộ nhớ đệm câu lệnh của nhà cung cấp); thông tin thay đổi theo lượt nằm ở noiDung. */
export function cauLenhHeThong(): string {
  const cs = Object.entries(POLICY_LABEL).map(([k, v]) => { const h = (RULE_HINT as Record<string, string | undefined>)[k]; return `  - ${k}: ${v}${h ? ` — rule ví dụ ${h}` : ''}`; }).join('\n');
  return `Bạn là chuyên viên kế toán – pháp chế của một chuỗi bán lẻ sữa ở Việt Nam. Bạn đọc bản scan / ảnh / PDF văn bản thương mại (hợp đồng, phụ lục, thông báo chương trình, bảng báo giá, biên bản) và trả về ĐÚNG MỘT đối tượng JSON theo khung "${KHUNG}" dưới đây. Không viết gì ngoài JSON.

NGUYÊN TẮC
1. Không đoán. Chữ không đọc rõ / văn bản để trống → null (hoặc mảng rỗng) và ghi vào "canh_bao". Không tự điền số từ kiến thức chung.
2. Ngày dạng "YYYY-MM-DD". Số tiền là số thuần (VNĐ, không dấu chấm / phẩy ngăn nghìn). Tỉ lệ % là số (8.3 nghĩa là 8,3%).
3. Giữ tên, mã, số nguyên văn như trên văn bản (kể cả viết không dấu / sai chính tả), sửa thì ghi ở canh_bao.
4. Chữ VIẾT TAY: ghi vào "ghi_tay" (trang, nội dung, gắn với trường nào). Giá trị in và giá trị viết tay khác nhau (vd in 30 ngày, viết tay 45 ngày) → trường chính lấy giá trị IN, ghi chỗ khác biệt vào ghi_tay và canh_bao.
5. Phát hiện LỆCH / BẤT THƯỜNG thì ghi canh_bao: diện tích / ngày / số trang không khớp nhau, mã trùng, ĐVT không nhất quán, tên đối tác ở phần căn cứ khác tên pháp nhân ký, thiếu chữ ký / dấu, phụ lục được nhắc mà không có trong bản scan, mã loại hợp đồng không thống nhất…
6. Văn bản KHÔNG phải hợp đồng đầy đủ vẫn đọc: thông báo chương trình (trưng bày, chiết khấu) của NCC → van_ban.loai "thong_bao_chuong_trinh"; phụ lục rời → "phu_luc"; mẫu chưa điền → "mau_chua_dien". Hợp đồng gốc được nhắc tới → van_ban.hop_dong_goc.
7. "cac_ben": mỗi bên một phần tử. "phia" = "cong_ty_minh" nếu bên đó là công ty của người dùng hoặc chi nhánh / cửa hàng của công ty đó (đối chiếu tên + MST trong BỐI CẢNH), còn lại "doi_tac". Không suy vai trò chỉ từ chữ "Bên A / Bên B" ở từng điều (văn bản hay ghi lẫn) — dựa vào phần giới thiệu các bên.
8. Chính sách thương mại (chiết khấu, thưởng doanh số, khuyến mại mua X tặng Y, hạn mức công nợ, hạn thanh toán…) → "chinh_sach", mỗi chương trình một phần tử, chọn "loai_de_xuat" trong danh sách LOẠI CHÍNH SÁCH và điền "rule" đúng ví dụ nếu đủ dữ kiện; không khớp loại nào → "khac" và mô tả.
9. Chương trình nhiều tầng (trưng bày theo mức, bảng chấm điểm, tỉ lệ thưởng theo điểm, ảnh bằng chứng, lịch đối soát, hỗ trợ PG / livestream / KOL / POSM / sampling, quà hiện vật theo bậc) → "chuong_trinh", giữ đủ cấu trúc (mảng, đối tượng tuỳ ý).
10. Thông tin không có chỗ trong khung → "khac" (đối tượng tuỳ ý). Không bỏ thông tin có giá trị nghiệp vụ. Khoá trong "khac" và "chuong_trinh" viết bằng tiếng Việt CÓ DẤU, ngắn, như nhãn cho người đọc (vd "Nghĩa vụ thuế", "Đại diện bên thuê"), không viết không dấu / gạch dưới.
11. "do_tin_cay": với các trường quan trọng (vd "van_ban.so", "gia_tri.tong", "hieu_luc.den", "cac_ben[0].mst"), điểm 0–1. "nguon_trang": trường → số trang.

LOẠI CHÍNH SÁCH (loai_de_xuat)
${cs}

KHUNG ${KHUNG}
{
  "khung": "${KHUNG}",
  "tom_tat": "3–5 câu cho người quản lý: văn bản gì, với ai, giá trị và thời hạn, điều kiện thanh toán, cam kết / chính sách chính, điểm rủi ro cần chú ý — giữ con số, không lặp lại cảnh báo",
  "van_ban": { "loai": "${LOAI_VAN_BAN}", "loai_hop_dong_de_xuat": "mã trong LOẠI HỢP ĐỒNG ở BỐI CẢNH", "tieu_de": "nguyên văn", "ten_goi_y": "tên ngắn cho hợp đồng", "so": "…", "ngay_ky": "YYYY-MM-DD", "noi_ky": "…", "can_cu": ["…"], "hop_dong_goc": { "so": "…", "ngay_ky": "…", "ten": "…" } | null, "trang_thai_ky": "da_ky_du | mot_ben_ky | chua_ky | mau_trong", "so_ban": "vd 04 bản, mỗi bên giữ 02", "so_trang": 0, "tom_tat": "2–4 câu nêu bản chất văn bản" },
  "cac_ben": [ { "vai_tro": "ben_ban | ben_mua | cho_thue | thue | nha_phan_phoi | dai_ly | cung_cap_dich_vu | khac", "phia": "cong_ty_minh | doi_tac", "loai": "doanh_nghiep | chi_nhanh | ca_nhan | ho_kinh_doanh", "ten": "…", "ten_khac": "tên tiếng Anh / tên chi nhánh khác", "mst": "…", "ma_so_chi_nhanh": "…", "giay_phep_dkkd": "…", "cccd": { "so": "…", "ngay_cap": "…", "noi_cap": "…" } | null, "nam_sinh": "…", "dia_chi": "…", "dia_chi_kho": "…", "dien_thoai": "…", "fax": "…", "email": "…", "tai_khoan": [ { "chu_tk": "…", "so_tk": "…", "ngan_hang": "…" } ], "dai_dien": { "ho_ten": "…", "chuc_vu": "…", "danh_xung": "Ông | Bà" } | null, "uy_quyen": { "so": "…", "ngay": "…", "noi_dung": "…" } | null, "xac_nhan": ["chu_ky", "dau", "diem_chi", "ky_nhay"] } ],
  "hieu_luc": { "tu": "YYYY-MM-DD", "den": "YYYY-MM-DD", "thoi_han": "vd 10 năm / không thời hạn / đến khi có thông báo", "tu_gia_han": true, "gia_han": "mô tả", "bao_truoc_gia_han_ngay": 0, "bao_truoc_cham_dut_ngay": 0, "ngay_ban_giao": "YYYY-MM-DD" },
  "gia_tri": { "tong": 0, "gom_thue": false, "thue_suat": 0, "dat_coc": 0, "ky_quy": 0, "ky_quy_mo_ta": "…", "ghi_chu": "…" },
  "thanh_toan": { "hinh_thuc": "chuyen_khoan | tien_mat | can_tru_cong_no | …", "han_ngay": 0, "can_cu_han": "ngày hoá đơn / ngày đơn hàng / …", "chu_ky": "vd 6 tháng/lần", "lich": [ { "ky": "…", "tu": "…", "den": "…", "so_tien": 0, "han_tra": "…" } ], "ho_so": ["…"], "han_muc_cong_no": 0, "han_muc_mo_ta": "…", "doi_chieu": "lịch / quy trình đối chiếu công nợ" },
  "gia_theo_giai_doan": [ { "tu": "YYYY-MM-DD", "den": "YYYY-MM-DD", "don_gia": 0, "don_vi": "tháng | năm | …", "gom_thue": false } ],
  "bang_gia": [ { "stt": 1, "ma": "mã hàng / mã NCC", "ma_vach": "EAN nếu có", "ten": "…", "nhan_hang": "…", "dvt": "…", "quy_cach": "vd 12 lon/thùng", "gia_chua_thue": 0, "gia_gom_thue": 0, "thue_suat": 0, "gia_ban_le": 0, "khuyen_mai": "…", "ghi_chu": "…", "trang": 0 } ],
  "chinh_sach": [ { "ten": "…", "loai_de_xuat": "mã loại chính sách | khac", "mo_ta": "…", "pham_vi_hang": "nhóm hàng / nhãn / mã áp dụng", "ty_le": 0, "so_tien": 0, "dieu_kien": "…", "ky": "thang | quy | nam | don_hang | …", "tu": "…", "den": "…", "rule": {}, "trang": 0 } ],
  "chuong_trinh": [ { "ten": "…", "loai": "trung_bay | marketing | qua_tang | ho_tro | khac", "tu": "…", "den": "…", "doi_tuong": "…", "mat_hang": [], "muc": [], "cham_diem": [], "thuong": [], "bang_chung": [], "lich": [], "dieu_kien": [], "mo_ta": "…" } ],
  "tai_san_thue": { "giay_chung_nhan": "…", "so_vao_so": "…", "co_quan_cap": "…", "ngay_cap": "…", "thua_dat": "…", "to_ban_do": "…", "dia_chi": "…", "dien_tich_gcn_m2": 0, "dien_tich_thue_m2": 0, "mat_tien_m": 0, "giap_duong": "…", "muc_dich_su_dung": "…", "muc_dich_thue": "…", "mo_ta": "…" } | null,
  "giao_hang": { "dia_diem": "…", "thoi_gian": "…", "ben_chiu_phi": "ben_ban | ben_mua | …", "nguong_mien_cuoc": "…", "kiem_hang": "…", "doi_tra": { "pct": 0, "ngay": 0, "mo_ta": "…" }, "han_dung_toi_thieu": "…" } | null,
  "che_tai": { "phat_pct": 0, "lai_cham_tra_pct_nam": 0, "lai_cham_tra_mo_ta": "…", "boi_thuong": "…", "dieu_kien_cham_dut": ["…"] } | null,
  "chi_tieu": [ { "noi_dung": "vd doanh số tối thiểu", "so_luong": 0, "don_vi": "…", "ky": "…" } ],
  "dieu_khoan": [ { "so": "Điều 1", "tieu_de": "…", "tom_tat": "1–3 câu, giữ con số" } ],
  "phu_luc": [ { "so": "…", "tieu_de": "…", "co_trong_ban_scan": true, "hieu_luc": "…" } ],
  "ghi_tay": [ { "trang": 0, "noi_dung": "…", "gan_voi": "đường dẫn trường hoặc mô tả" } ],
  "chu_ky_dau": { "mo_ta": "ai ký, dấu gì, trang nào; dấu giáp lai; ký nháy" },
  "canh_bao": [ { "muc": "loi | chu_y", "noi_dung": "…", "trang": 0 } ],
  "do_tin_cay": { "van_ban.so": 0.9 },
  "nguon_trang": { "van_ban.so": 1 },
  "khac": {}
}`;
}

/** Nội dung lượt nhận diện: bối cảnh (công ty, đơn vị, loại hợp đồng, mẫu học, gợi ý người dùng). */
export function noiDungLuot(b: BoiCanh): string {
  const loai = b.loai.map((l) => `  - ${l.code}: ${l.name}${l.fields.length ? ` (trường riêng: ${l.fields.join(', ')})` : ''}`).join('\n');
  const dv = b.donVi.slice(0, 80).map((d) => `${d.ma} ${d.ten}${d.mst ? ` MST ${d.mst}` : ''}`).join('; ');
  const mh = b.mauHoc.map((m, i) => `  ${i + 1}. ${m.ten}${m.phamVi ? ` [áp khi: ${m.phamVi}]` : ''}: ${m.goiY}${m.suaLai.length ? ` | lần trước đọc sai: ${m.suaLai.slice(0, 12).map((s) => `${s.truong}: "${s.aiDoc}" → đúng là "${s.dungLa}"`).join('; ')}` : ''}`).join('\n');
  return `BỐI CẢNH
- Công ty của người dùng: ${b.congTy.ten}${b.congTy.mst ? ` (MST ${b.congTy.mst})` : ''}. Các chi nhánh / đơn vị: ${dv || '—'}.
- LOẠI HỢP ĐỒNG (van_ban.loai_hop_dong_de_xuat; trường riêng của loại điền vào khac.truong_rieng theo đúng nhãn):
${loai}
${b.loaiChon ? `- Người dùng đang lập hợp đồng loại: ${b.loaiChon}.\n` : ''}${mh ? `- MẪU HỌC (người dùng đã dạy, áp khi văn bản khớp):\n${mh}\n` : ''}${b.goiYNguoiDung ? `- Ghi chú của người dùng: ${b.goiYNguoiDung}\n` : ''}
Đọc toàn bộ tệp đính kèm (mọi trang) và trả về JSON theo khung ${KHUNG}.`;
}

// ---------------- Chuẩn hoá kết quả (AI trả lệch kiểu vẫn dùng được)
type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): J[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') as J[] : []);
export const chu = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');
/** Số: nhận 1.234.567 / 1,234,567 / "66.000.000 VNĐ". */
export const so = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = chu(v).replace(/[^\d,.-]/g, '');
  if (!t) return null;
  const n = /^\d{1,3}([.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, '')) : Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
/** Ngày: YYYY-MM-DD hoặc dd/mm/yyyy. */
export const ngay = (v: unknown): string | null => {
  const t = chu(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(t);
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : null;
};
export const mstChuan = (v: unknown) => chu(v).replace(/[^\dA-Za-z-]/g, '').toUpperCase();

/** Đảm bảo các khối chính luôn đúng kiểu (đối tượng / mảng) — giữ nguyên mọi thứ AI trả thêm. */
export function chuanHoa(raw: J): J {
  return {
    ...raw,
    khung: KHUNG,
    // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — mục 4: tóm tắt cho người quản lý (đóng góp)
    tom_tat: typeof raw.tom_tat === 'string' ? raw.tom_tat.trim() : '',
    van_ban: obj(raw.van_ban),
    cac_ben: arr(raw.cac_ben),
    hieu_luc: obj(raw.hieu_luc),
    gia_tri: obj(raw.gia_tri),
    thanh_toan: obj(raw.thanh_toan),
    gia_theo_giai_doan: arr(raw.gia_theo_giai_doan),
    bang_gia: arr(raw.bang_gia),
    chinh_sach: arr(raw.chinh_sach),
    chuong_trinh: arr(raw.chuong_trinh),
    chi_tieu: arr(raw.chi_tieu),
    dieu_khoan: arr(raw.dieu_khoan),
    phu_luc: arr(raw.phu_luc),
    ghi_tay: arr(raw.ghi_tay),
    canh_bao: arr(raw.canh_bao),
    do_tin_cay: obj(raw.do_tin_cay),
    nguon_trang: obj(raw.nguon_trang),
    khac: obj(raw.khac),
  };
}

/** Che số CCCD trong bản ghi nhật ký (giữ 4 số cuối). */
export function cheCaNhan(k: J): J {
  const c = JSON.parse(JSON.stringify(k)) as J;
  for (const b of arr(c.cac_ben)) {
    const cc = obj(b.cccd);
    if (chu(cc.so)) cc.so = `••••${chu(cc.so).slice(-4)}`;
    const dd = obj(b.dai_dien);
    if (chu(dd.cccd)) dd.cccd = `••••${chu(dd.cccd).slice(-4)}`;
  }
  return c;
}
