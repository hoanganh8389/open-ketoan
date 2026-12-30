/**
 * GET /api/v1/m/pos/bootstrap — thông tin khởi động màn bán (khuôn Bootstrap của hợp đồng /pos/*), không gồm danh mục / giá.
 * Ca bán: ca đang mở của chi nhánh (W3, NT-BH-007); chưa mở ca thì "ca theo ngày" (D-MP-9, Q2: chưa bắt buộc mở ca). Hình thức thanh toán là danh mục của đơn vị, mã = mã kế toán (D-MP-4).
 */
import { defineAction, z } from '@bizcity/module-sdk';
import { paymentKind } from '../domain/order.js';
import { activePaymentMethods, resolveBranch } from '../read.js';
import { giftWarehouses, posSettings, receiptSettings } from '../settings.js';
import { openShiftOf } from '../shifts.js';
import { businessDayOf, dayCutoffSettings } from '../business-day.js';
import { catalogVersionOf, warehousesFor } from '../catalog.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 dạng số bill, NT-BH-028 kho bán / kho quà của cửa hàng cho máy bán (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 (18/11 anh chốt): website tự báo số cuối, bootstrap nâng bộ đếm dạng shop (đóng góp)
import { SHOP_LAST_MAX, schemeOf } from '../domain/codes.js';
import { raiseShopCounters } from '../codes.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030: hạn trả theo cửa hàng, trả khác cửa hàng cùng MST (đóng góp)
import { acceptsOtherShop, daysOf, parseDaysMap } from '../domain/returns.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: nguồn bán lấy từ danh mục Kênh bán hàng (đang dùng, đúng thứ tự) thay danh sách viết cứng (đóng góp)
import { listChannels } from '../channels.js';
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: cài đặt đơn giao cho máy bán — mã dịch vụ phí ship (tên, ĐVT), N ngày treo (đóng góp)
import { deliverySettings } from '../delivery.js';
import { catalogFor } from '../read.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C3: máy bán biết người đang đăng nhập có được tặng quà / giảm ngoài CTKM không (đóng góp)
import { hasManualRight } from '../manual-promo.js';

const codeName = z.object({ code: z.string(), name: z.string() });

export default defineAction({
  id: 'pos.bootstrap.get', title: 'Khởi động màn bán POS', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    branch: z.string().trim().max(32).optional(),
    /**
     * NT-BH-027: số cuối bộ đếm "bt" của shop ở website (trang vỏ React báo) — bán / hoàn. Module nâng bộ đếm dạng shop lên ≥ số này
     * (không bao giờ hạ) để số đầu trên React nối tiếp số website. Không gửi = không nâng.
     */
    lastSale: z.coerce.number().int().min(1).max(SHOP_LAST_MAX).optional(),
    lastReturn: z.coerce.number().int().min(1).max(SHOP_LAST_MAX).optional(),
  }),
  output: z.object({
    branch: z.object({ code: z.string(), name: z.string(), taxCode: z.string(), address: z.string() }),
    user: z.object({ id: z.string(), name: z.string(), roles: z.array(z.string()) }),
    menu: z.array(z.string()),
    paymentMethods: z.array(z.object({ code: z.string(), name: z.string(), kind: z.string(), accountingCode: z.string() })),
    exportReasons: z.array(codeName),
    /** NT-BH-031: kênh bán đang dùng của danh mục Kênh bán hàng, theo thứ tự (mục đầu = mặc định trên máy). Máy gửi `code` trong đơn. */
    saleSources: z.array(codeName.extend({ kind: z.enum(['online', 'offline']) })),
    minTotal: z.number(),
    returnPolicy: z.object({ days: z.number(), crossShop: z.enum(['same_shop', 'same_tax_code']) }),
    openShift: z.object({ id: z.string(), openedAt: z.string() }).nullable(),
    // [2026-12-26 05:45 PM Johnny Chu - Chu Hoàng Anh] L2-H9-NOI — ngày kinh doanh của cửa hàng theo mốc cắt (BL-30 · L1-C18): máy bán ghi ngày này vào đơn (businessDate)
    /** Ngày kinh doanh của cửa hàng lúc này (YYYY-MM-DD) theo mốc cắt `dayCutoff` (HH:MM, giờ Việt Nam +07:00). Máy bán dùng làm `businessDate` của đơn. */
    businessDate: z.string(),
    dayCutoff: z.string(),
    /** Cài đặt bán hàng bắt buộc mở ca (NT-BH-011): true mà openShift = null thì máy bán chặn bán, dẫn sang mở ca. */
    requireOpenShift: z.boolean(),
    reservedCodes: z.object({ sale: z.array(z.string()) }),
    coreVersion: z.string(),
    catalogVersion: z.string(),
    promotionsVersion: z.string(),
    /** NT-BH-028: kho bán / kho quà (KKM) của cửa hàng; gift null = chưa khai (quà trừ kho bán) hoặc khai sai (giftIssue). */
    warehouses: z.object({ sale: z.string(), gift: z.string().nullable(), giftIssue: z.string().nullable() }),
    /**
     * NT-BH-027: dạng số bill — shop = {mã shop}BT{5 số} liên tục, phiếu hoàn {mã shop}.B{5 số} (mặc định); legacy = HD / TH theo
     * tháng (chỉ khi mã chi nhánh không dựng được mã 12 ký tự, vd CN-NA).
     */
    codeFormat: z.enum(['shop', 'legacy']),
    /** NT-BH-073: đơn giao — mã dịch vụ phí ship khai ở BH17 (null = chưa khai: chỉ giao phí ship 0), tên / ĐVT để dựng dòng phí ship; N ngày treo. */
    delivery: z.object({ feeSku: z.string().nullable(), feeName: z.string(), feeUnit: z.string(), staleDays: z.number() }),
    /**
     * NT-BH-087: người đang đăng nhập có tên trong danh sách được tặng quà / giảm ngoài chương trình (BH18 thẻ Kiểm soát) — máy bán mở nút
     * "Thêm quà ngoài CTKM" và ô CK(%) / CK(VNĐ), nhớ cùng vé để dùng lúc mất mạng; máy chủ kiểm lại khi nhận đơn.
     */
    manualPromo: z.boolean(),
    /** NT-BH-106: tính năng máy bán bật ở BH17 (mặc định tắt): sửa thông tin khách, xem tồn cửa hàng cùng chi nhánh / vùng. */
    features: z.object({ customerEdit: z.boolean(), stockOthers: z.boolean(), sellOnCredit: z.boolean(), onlineOrders: z.boolean(), invoiceHold: z.boolean(), shipCollect: z.boolean(), giftZ: z.boolean(), decimalQty: z.boolean() }), // NT-DM-033: decimalQty = BH17 ⑦ Bán số lượng lẻ
    /** NT-BH-113: logo + website / Facebook in trên bill (BH17, chung cả công ty); '' = không in. */
    receipt: z.object({ logoUrl: z.string(), website: z.string() }),
    // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 4a: giờ máy chủ (ISO) để máy bán phát hiện lệch giờ máy (mã QR báo hết hạn sai) (đóng góp)
    serverNow: z.string(),
  }),
  expose: { http: { method: 'GET', path: '/bootstrap' }, mcp: false, ai: 'read' },
  handler: async (ctx, input) => {
    const settings = await posSettings(ctx);
    // NT-BH-113: đọc ngoài giao dịch module (vai trò module không đọc bảng tenants)
    const receiptT = await receiptSettings(ctx);
    const giftMap = await giftWarehouses(ctx);
    const ds = await deliverySettings(ctx);
    const cutoffs = await dayCutoffSettings(ctx);
    return ctx.data.module(async (tx) => {
    const branch = await resolveBranch(tx, input.branch);
    const methods = await activePaymentMethods(tx);
    const bday = businessDayOf(cutoffs, branch.code);
    const day = bday.date;
    const shift = await openShiftOf(tx, branch.code);
    const wh = await warehousesFor(tx, branch.code, giftMap);
    const scheme = schemeOf(branch.code);
    // Nâng sàn một chiều (idempotent): gọi lại bootstrap với cùng số không đổi gì; số nhỏ hơn bộ đếm thì bỏ qua.
    await raiseShopCounters(tx, ctx.tenant.id, branch.code, scheme, { sale: input.lastSale, ret: input.lastReturn });
    return {
      branch,
      user: { id: ctx.actor.id, name: ctx.actor.name, roles: [] },
      menu: ['sale', 'orders', 'shift', 'overview'],
      // Hình thức chọn tay; ghi nợ / đối trừ không chọn ở W1 (D-MP-7) nên không đưa ra máy.
      paymentMethods: methods
        .map((m) => ({ code: m.code, name: m.name, kind: paymentKind(m.code), accountingCode: m.code }))
        .filter((m) => m.kind !== 'credit' && m.kind !== 'offset'),
      exportReasons: [{ code: 'XBA', name: 'Xuất bán' }],
      saleSources: (await listChannels(tx, ctx.tenant.id, true)).map((c) => ({ code: c.code, name: c.name, kind: c.kind })),
      minTotal: 0,
      // Hạn trả là tham số (họp kế toán 04/11: 3 ngày). NT-BH-030: hạn riêng của cửa hàng (nếu khai), trả khác cửa hàng cùng MST chi nhánh.
      // [2026-11-29 03:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-070: crossShop theo công tắc BH17 — shop không nhận trả hàng shop khác → same_shop (đóng góp)
      returnPolicy: {
        days: daysOf({ days: settings.returnDays, byShop: parseDaysMap(settings.returnDaysByShop) }, branch.code),
        crossShop: acceptsOtherShop({ enabled: settings.returnCrossShop, offShops: settings.returnCrossShopOffShops }, branch.code) ? 'same_tax_code' as const : 'same_shop' as const,
      },
      openShift: shift ? { id: shift.shift_id, openedAt: shift.opened_at.toISOString() } : settings.requireOpenShift ? null : { id: `ngay-${day}`, openedAt: `${day}T00:00:00+07:00` },
      businessDate: bday.date,
      dayCutoff: bday.cutoff,
      requireOpenShift: settings.requireOpenShift,
      reservedCodes: { sale: [] },
      coreVersion: '',
      catalogVersion: await catalogVersionOf(tx, branch.code),
      promotionsVersion: '',
      warehouses: { sale: wh.sale, gift: wh.gift, giftIssue: wh.issue ?? null },
      codeFormat: scheme.mode,
      delivery: await (async () => {
        const fee = ds.feeSku ? (await catalogFor(tx, [ds.feeSku])).get(ds.feeSku) : undefined;
        return { feeSku: fee ? fee.sku : null, feeName: fee?.name ?? 'Phí ship', feeUnit: fee?.unit ?? '', staleDays: ds.staleDays };
      })(),
      manualPromo: await hasManualRight(tx, ctx.actor.id, settings.featureManualPromoAll),
      features: { customerEdit: settings.featureCustomerEdit, stockOthers: settings.featureStockOthers, sellOnCredit: settings.featureSellOnCredit, onlineOrders: settings.featureOnlineOrders, invoiceHold: settings.featureInvoiceHold, shipCollect: settings.featureShipCollect, giftZ: true, decimalQty: settings.featureDecimalQty }, // NT-BH-106, NT-BH-108, NT-BH-109; NT-BH-127: giftZ luôn true (công tắc đã bỏ — máy bán cũ giữ cờ quà Z của Core)
      // NT-BH-113: logo + website / Facebook in trên bill (BH17, chung cả công ty)
      receipt: receiptT,
      serverNow: new Date().toISOString(), // chốt 23/12 mục 4a
    };
    });
  },
});
