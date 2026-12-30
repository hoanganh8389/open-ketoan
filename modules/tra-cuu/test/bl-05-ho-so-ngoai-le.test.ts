// [2026-12-24 04:12 PM kiennt] BL-05 — luật thuần hồ sơ ngoại lệ: vòng đời, điều kiện đóng, tách người, lần kiểm hết hiệu lực (đóng góp)
/** Tên ca không mang mã UAT: UAT35–UAT37 chỉ đạt khi chạy trên API thật (bl-05-thiet-ke.md §7). Số liệu giả lập: xuất 100, nhận 98. */
import { describe, expect, it } from 'vitest';
import { baVai, dieuConThieu, lamBuoc, tinhTrang, type Lenh, type Nguoi, type NguonSo, type SuKien } from '../api/domain/ho-so-ngoai-le';

const CHT = { vaiTro: 'cua_hang_truong', phamVi: 'branch:7' };
const mai: Nguoi = { id: 'user:1', ghe: [{ vaiTro: 'ke_toan_noi_bo', phamVi: 'tenant' }] };
const cuong: Nguoi = { id: 'user:2', ghe: [CHT] };
const dung: Nguoi = { id: 'user:3', ghe: [CHT] };
const lan: Nguoi = { id: 'user:4', ghe: [{ vaiTro: 'ke_toan_truong', phamVi: 'tenant' }] };

const con2: NguonSo = { phienBan: 'v1', conLai: 2, donVi: 'hộp' };
const het: NguonSo = { phienBan: 'v2', conLai: 0, donVi: 'hộp' };
const HAN = '2026-12-22T10:00:00.000Z';
let dem = 0;
const gio = () => new Date(Date.parse('2026-12-20T01:00:00.000Z') + ++dem * 60_000).toISOString();

const giao: Lenh = { buoc: 'giao', ghe: CHT, han: HAN };
const giai: Lenh = { buoc: 'giai_trinh', noiDung: 'Đếm sót hai hộp ở kệ sau', bangChung: ['tep:101'] };
const chay = (ls: readonly SuKien[], cac: [Nguoi, Lenh][], nguon: NguonSo | null = con2) =>
  cac.reduce<SuKien[]>((h, [ai, lenh]) => [...h, lamBuoc(h, lenh, ai, gio(), nguon)], [...ls]);
const daGiai = () => chay([], [[mai, giao], [cuong, { buoc: 'nhan' }], [cuong, giai]]);
const daKiem = () => chay(daGiai(), [[mai, { buoc: 'kiem' }]], het);
const daDong = () => chay(daKiem(), [[lan, { buoc: 'dong' }]], het);
const tt = (ls: readonly SuKien[], nguon: NguonSo | null = con2) => tinhTrang(ls, nguon).trangThai;

describe('BL-05 vòng đời', () => {
  it('đi đủ các bước tới Đã đóng', () => {
    expect(tt([])).toBe('chua_giao');
    expect(tt(chay([], [[mai, giao]]))).toBe('da_giao');
    expect(tt(chay([], [[mai, giao], [cuong, { buoc: 'nhan' }]]))).toBe('dang_xu_ly');
    expect(tt(daGiai())).toBe('da_giai_trinh');
    expect(tt(daKiem(), het)).toBe('da_kiem');
    expect(tt(daDong(), het)).toBe('da_dong');
  });

  it('sai thứ tự thì từ chối: chưa giao không nhận, chưa nhận không giải trình, đã đóng không làm tiếp', () => {
    expect(() => lamBuoc([], { buoc: 'nhan' }, cuong, gio(), con2)).toThrow(/Chưa giao/);
    expect(() => lamBuoc(chay([], [[mai, giao]]), giai, cuong, gio(), con2)).toThrow(/Đã giao/);
    for (const l of [giao, { buoc: 'nhan' }, giai, { buoc: 'kiem' }] as Lenh[]) expect(() => lamBuoc(daDong(), l, cuong, gio(), het)).toThrow(/Đã đóng/);
  });

  it('giao phải có ghế và hạn sau lúc giao', () => {
    expect(() => lamBuoc([], { ...giao, han: '2026-12-01T00:00:00.000Z' } as Lenh, mai, gio(), con2)).toThrow(/Hạn/);
    expect(() => lamBuoc([], { ...giao, han: 'mai' } as Lenh, mai, gio(), con2)).toThrow(/Hạn/);
    expect(() => lamBuoc([], { ...giao, ghe: { vaiTro: '', phamVi: '' } } as Lenh, mai, gio(), con2)).toThrow(/ghế/);
  });

  it('chỉ người đang giữ ghế được giao mới nhận; người thứ hai thấy đã có người nhận', () => {
    const h = chay([], [[mai, giao]]);
    expect(() => lamBuoc(h, { buoc: 'nhan' }, mai, gio(), con2)).toThrow(/không giữ ghế/);
    const sau = chay(h, [[cuong, { buoc: 'nhan' }]]);
    expect(() => lamBuoc(sau, { buoc: 'nhan' }, dung, gio(), con2)).toThrow(/đã có người nhận/i);
    expect(() => lamBuoc(sau, giai, dung, gio(), con2)).toThrow(/người đã nhận/i);
  });

  it('người nhận rời ghế thì người đang giữ ghế nhận lại được', () => {
    const h = chay([], [[mai, giao], [cuong, { buoc: 'nhan' }]]);
    const sau = chay(h, [[dung, { buoc: 'nhan', nguoiCuRoiGhe: true }]]);
    expect(tinhTrang(sau, con2).nguoiNhan).toBe('user:3');
    expect(() => lamBuoc(sau, giai, { ...cuong, ghe: [] }, gio(), con2)).toThrow();
  });

  it('giải trình phải có nội dung và bằng chứng', () => {
    const h = chay([], [[mai, giao], [cuong, { buoc: 'nhan' }]]);
    expect(() => lamBuoc(h, { ...giai, noiDung: '  ' } as Lenh, cuong, gio(), con2)).toThrow(/nội dung/);
    expect(() => lamBuoc(h, { ...giai, bangChung: [' '] } as Lenh, cuong, gio(), con2)).toThrow(/bằng chứng/);
  });
});

describe('BL-05 kiểm lại', () => {
  it('còn 2 hộp thì không đạt, về Chờ kiểm lại và ghi vào lịch sử', () => {
    const h = chay(daGiai(), [[mai, { buoc: 'kiem' }]], con2);
    expect(h.at(-1)).toMatchObject({ buoc: 'kiem', dat: false, conLai: 2, phienBan: 'v1' });
    expect(tt(h)).toBe('cho_kiem_lai');
    expect(tt(chay(h, [[mai, { buoc: 'kiem' }]], het), het)).toBe('da_kiem');
  });

  it('người giải trình không tự kiểm lại, kể cả giải trình ở vòng trước', () => {
    expect(() => lamBuoc(daGiai(), { buoc: 'kiem' }, cuong, gio(), het)).toThrow(/giải trình không được tự kiểm/);
    const vong2 = chay(daDong(), [[lan, { buoc: 'mo_lai', lyDo: 'Kho báo thiếu thêm' }], [dung, { buoc: 'nhan' }], [dung, giai]], het);
    expect(() => lamBuoc(vong2, { buoc: 'kiem' }, cuong, gio(), het)).toThrow(/giải trình không được tự kiểm/);
  });

  it('không đọc được nguồn thì từ chối, không coi là 0 và không ghi lần kiểm', () => {
    expect(() => lamBuoc(daGiai(), { buoc: 'kiem' }, mai, gio(), null)).toThrow(/chưa có nguồn/i);
    expect(() => lamBuoc(daGiai(), { buoc: 'kiem' }, mai, gio(), { ...het, conLai: null })).toThrow(/chưa có nguồn/i);
    expect(() => lamBuoc(daGiai(), { buoc: 'kiem' }, mai, gio(), { ...het, conLai: Number.NaN })).toThrow(/chưa có nguồn/i);
  });

  it('nguồn đổi sau khi kiểm đạt thì lần kiểm hết hiệu lực, không đóng được', () => {
    const doi: NguonSo = { ...het, phienBan: 'v3' };
    expect(tt(daKiem(), doi)).toBe('cho_kiem_lai');
    expect(() => lamBuoc(daKiem(), { buoc: 'dong' }, lan, gio(), doi)).toThrow(/hết hiệu lực/);
  });

  it('giải trình thêm sau khi kiểm không đạt thì phải kiểm lại', () => {
    const h = chay(daGiai(), [[mai, { buoc: 'kiem' }], [cuong, giai]], con2);
    expect(tt(h)).toBe('da_giai_trinh');
  });
});

describe('BL-05 đóng', () => {
  it('chỉ bình luận rồi đóng: từ chối và nêu đủ điều còn thiếu trong một lần', () => {
    const h = chay([], [[cuong, { buoc: 'binh_luan', noiDung: 'Đang hỏi kho' }]]);
    expect(tt(h)).toBe('chua_giao');
    expect(dieuConThieu(h, con2)).toEqual(['chưa giao người xử lý', 'chưa có người nhận việc', 'chưa có giải trình', 'chưa có bằng chứng', 'còn 2 hộp chưa xử lý', 'chưa có người kiểm tra lại']);
    let loi = '';
    try { lamBuoc(h, { buoc: 'dong' }, lan, gio(), con2); } catch (e) { loi = (e as Error).message; }
    for (const x of dieuConThieu(h, con2)) expect(loi).toContain(x);
  });

  it('không đọc được nguồn thì nêu ra, không coi là hết lệch', () => {
    expect(dieuConThieu(daKiem(), null)).toEqual(['chưa có nguồn để biết còn lệch bao nhiêu']);
  });

  it('người kiểm lại không tự đóng; người khác đóng được, đúng một lần', () => {
    expect(dieuConThieu(daKiem(), het)).toEqual([]);
    expect(() => lamBuoc(daKiem(), { buoc: 'dong' }, mai, gio(), het)).toThrow(/kiểm tra lại không được tự đóng/);
    expect(() => lamBuoc(daDong(), { buoc: 'dong' }, lan, gio(), het)).toThrow(/Đã đóng/);
  });
});

describe('BL-05 mở lại', () => {
  it('phải đã đóng, có lý do, và không phải người đã giải trình', () => {
    expect(() => lamBuoc(daKiem(), { buoc: 'mo_lai', lyDo: 'x' }, lan, gio(), het)).toThrow(/Đã kiểm/);
    expect(() => lamBuoc(daDong(), { buoc: 'mo_lai', lyDo: ' ' }, lan, gio(), het)).toThrow(/lý do/);
    expect(() => lamBuoc(daDong(), { buoc: 'mo_lai', lyDo: 'x' }, cuong, gio(), het)).toThrow(/giải trình không được tự mở/);
  });

  it('đóng, mở lại rồi đóng lần hai: lịch sử giữ đủ hai lần, lần kiểm cũ mất hiệu lực', () => {
    const lan1 = daDong();
    const mo = chay(lan1, [[lan, { buoc: 'mo_lai', lyDo: 'Kho báo thiếu thêm' }]], het);
    expect(mo.slice(0, lan1.length)).toEqual(lan1);
    expect(tinhTrang(mo, het)).toMatchObject({ trangThai: 'mo_lai', vong: 2, kiem: null, ghe: CHT });
    expect(dieuConThieu(mo, het)).toEqual(['chưa có người nhận việc', 'chưa có giải trình', 'chưa có bằng chứng', 'chưa có người kiểm tra lại']);
    const xong = chay(mo, [[cuong, { buoc: 'nhan' }], [cuong, giai], [mai, { buoc: 'kiem' }], [lan, { buoc: 'dong' }]], het);
    expect(xong.filter((s) => s.buoc === 'dong')).toHaveLength(2);
    expect(xong.filter((s) => s.buoc === 'kiem')).toHaveLength(2);
    expect(tt(xong, het)).toBe('da_dong');
  });

  it('không sửa lịch sử được truyền vào', () => {
    const h = Object.freeze(daGiai().map((s) => Object.freeze(s)));
    expect(() => lamBuoc(h, { buoc: 'kiem' }, mai, gio(), het)).not.toThrow();
    expect(h).toHaveLength(3);
  });
});

describe('BL-05 ba vai', () => {
  it('chưa có quyết định thì Chịu trách nhiệm ghi "Chưa kết luận"', () => {
    expect(baVai({ dangGiuHang: 'Kho CH Sơn Dương', thucHien: 'Cường', quyetDinh: null })).toEqual({ dangGiuHang: 'Kho CH Sơn Dương', thucHien: 'Cường', chiuTrachNhiem: 'Chưa kết luận' });
    expect(baVai({ dangGiuHang: null, thucHien: null, quyetDinh: { so: 'QD-01', nguoi: 'Bên vận chuyển' } })).toEqual({ dangGiuHang: 'Chưa rõ', thucHien: 'Chưa rõ', chiuTrachNhiem: 'Bên vận chuyển (QD-01)' });
  });
});
