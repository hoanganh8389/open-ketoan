// [2026-12-03 03:00 PM Nguyễn Văn Thủy] HD — hợp đồng trống (mẫu khởi tạo) dùng chung: form thêm mới, lập nhanh hợp đồng từ hộp nhận diện bản scan (đóng góp)
import { today, type ContractInput } from '../du-lieu';

export const hopDongTrong = (partnerCode = '', type = 'goods_supplier'): ContractInput & { code: string } => ({ code: '', type, signingUnit: '', owner: '', valueMode: 'estimate', planMode: '', planValues: {}, otherTerms: [], autoRenew: false, custom: {}, returnPct: null, returnDays: null, returnDateMin: null, returnDateMax: null, returnBrandPct: {}, returnQtyPct: null, deposit: null, branchCreditMax: null, txLimit: null, renewNoticeDays: null,
  name: '', partnerCode, status: 'active', branchCodes: [], brandCodes: [], skus: [], note: '', signedDate: today(), startDate: today(), endDate: null, value: null, pricesIncludeVat: false, vatRate: null,
  signerSeller: '', signerBuyer: '', deliveryPlace: '', freightBy: '', returnTerms: '', penaltyPct: null, lateInterestPct: null, liquidatedDate: null, liquidationNote: '' });
