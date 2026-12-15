# PHASE-047 · 70 — Chữ chốt thiết kế SC-UI-4: màn mới không tự dựng hộp thoại, không bảng thô
<!-- [2026-12-14 11:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: chữ chốt phép kiểm chặn SC-UI-4 (R-FLOW §3, Q047-5 = chặn tệp mới ngay); Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:47 AM Võ Hoàng] PHASE-047 — S047-8: chữ chốt SC-UI-4 (đóng góp) -->

**Quyết định gốc:** Q047-5 = "chặn tệp mới ngay" (Võ Hoàng, người được giao toàn quyền phạm vi View Framework, 14/12). Theo R-FLOW §3, phép kiểm chặn mới phải có chữ chốt trên `main` trước PR code; tài liệu này là chữ chốt đó.

## 1. Luật

| Mã | Luật | Mức |
|---|---|---|
| **R-VF-1** | Màn không tự dựng hộp thoại: không vẽ lớp `modal`, `modal-mask`, `overlay` đứng riêng, không `role="dialog"`. Dùng `Modal` / `Sheet` / `Confirm` của bộ chung (`@/components/ui`, `@ketoan/ui-kit`, `@bizcity/web-shell`) | chặn tệp mới |
| **R-VF-2** | Màn không viết `<table>` thô cho danh sách / dòng dữ liệu: dùng `DataGrid` (hoặc lưới dòng chung khi VFER-005 có) | chặn tệp mới |
| **R-VF-3** | Ngoại lệ có lý do ngay tại chỗ: chú thích `vf-ngoai-le: <lý do>` trên cùng dòng hoặc dòng ngay trên thẻ (vd mẫu in, tờ khai theo mẫu nhà nước, bảng bố cục hai cột trong thẻ nhỏ) | — |

## 2. Phép kiểm

- **Mã:** SC-UI-4 · tệp `tests/conformance/checks/ui/view-framework.check.mjs` · `gate: CONF-STATIC` · `enforce: ratchet` (như SC-UI-2) · `rules: R-VF-1, R-VF-2`.
- **Phạm vi:** tệp `.tsx` dưới `apps/web/src/phan-he/**`, `apps/web/src/features/**`, `modules/<key>/web/**`; bỏ test, `fixtures`, `dist`. Không quét `apps/web/src/components/**`, `apps/web/src/layout/**`, `packages/ui-kit/**` — đó là thư viện (nơi đặt bản chung), không phải màn.
- **Phát hiện:** mỗi tệp tối đa hai phát hiện, khoá `modal` và `table`; câu báo nêu số chỗ và dòng đầu tiên. Chỗ có `vf-ngoai-le:` không tính. Mẫu khớp giống `scripts/view-framework/do-view-framework.mjs` (cùng biểu thức, để số đo và phép kiểm không lệch).
- **Nợ cũ:** mọi phát hiện hiện có vào `tests/conformance/baseline.json` (chỉ được bớt — `--update-baseline` khi đã gỡ). Tệp **mới**, hoặc tệp cũ **lần đầu** có bảng / hộp thoại tự dựng, là đỏ.
- **Giới hạn đã biết:** khoá theo tệp, không theo số chỗ — tệp đã có nợ `table` thêm bảng nữa không đỏ. Bảng điểm (`30-BANG-DIEM.md`) theo dõi số chỗ bằng công cụ đo; khi mọi màn Bán hàng sạch, cân nhắc chặn theo số.
- **Tự kiểm:** thêm vi phạm mẫu vào `tests/conformance/fixtures/repo-bad/` (một màn tự dựng hộp thoại, một màn có bảng thô, một bảng có `vf-ngoai-le:` không bị bắt) và dòng ở `fixtures/expect.json`.
- **Sổ cổng:** thêm SC-UI-4 vào `docs/standard/cong-kiem.json` cạnh SC-UI-2; bảng nhóm ở `tests/conformance/README.md`.

## 3. Không làm

- Không chặn `style={{…}}` / màu hex ở bước này (4 798 / 567 chỗ — cần lộ trình token riêng).
- Không bắt màn cũ sửa trong PR không liên quan (nợ cũ ở baseline).
- Không đổi màn trong PR thêm phép kiểm.
