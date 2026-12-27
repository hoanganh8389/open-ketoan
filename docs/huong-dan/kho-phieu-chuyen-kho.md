# Phiếu chuyển kho (KHO01)

<!-- [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho lập trên phần mềm kế toán (đóng góp) -->

Chuyển hàng giữa hai chi nhánh, hoặc giữa hai kho trong cùng một chi nhánh. Một phiếu có cả hai đầu: chi nhánh và kho **xuất**, chi nhánh và kho **nhập**.

## Nháp và duyệt xuất

- **Ghi nháp**: chưa trừ tồn, chưa vào sổ, sửa thoải mái. Bên nhận chưa nhận được.
- **Ghi và duyệt xuất**: tồn ở chi nhánh + kho xuất **giảm ngay**. Hàng nằm ở *hàng đang chuyển* (1579, khác đơn vị hạch toán thì 13681).
- Bên nhận **chưa tăng** cho tới khi thủ kho nhập xác nhận.
- **Phiếu nháp phải do người khác duyệt xuất** <!-- [2026-12-24 04:56 PM kiennt] BL-04 — người lập, người sửa cuối không tự duyệt xuất phiếu nháp (đóng góp) -->:
  - Người lập và người sửa phiếu gần nhất không duyệt được, kể cả chủ đơn vị. Nút **Duyệt xuất** khoá và ghi rõ lý do.
  - Người duyệt mở phiếu, kiểm rồi bấm **Duyệt xuất**, không cần bấm Sửa. Nếu người duyệt sửa và lưu phiếu thì phải nhờ một người khác nữa duyệt.
  - Phiếu trả hàng cũng là phiếu nháp nên theo cùng quy tắc.
  - Phiếu nháp cũ chưa ghi mã người lập thì không duyệt được: huỷ rồi lập lại.
- Phiếu **mới** vẫn **Ghi và duyệt xuất** được ngay trong một lần nếu bạn có quyền duyệt xuất.
- Chuyển trong **cùng chi nhánh** (hai kho): mặc định **nhận luôn** khi ghi. Muốn chờ xác nhận thì bỏ tích *Nhận luôn khi ghi*.

## Lập phiếu

| Ô | Cách dùng |
|---|---|
| Chi nhánh xuất | Điền sẵn chi nhánh đang làm việc (đổi ở thanh dưới cùng) |
| Kho xuất / Kho nhập | Chỉ hiện kho của chi nhánh đã chọn, tự chọn kho mặc định. Cùng chi nhánh thì kho nhập tự chọn kho khác |
| Mã hàng | Gõ mã / tên / mã vạch rồi Enter. Trùng mã thì cộng số lượng |
| Dán từ Excel | Chép các cột *Mã hàng · Số lượng · Ghi chú* rồi dán |
| Tồn | Tồn ở chi nhánh + kho xuất tại ngày phiếu, không tính chính phiếu này. Số chuyển vượt tồn thì tô đỏ, khi ghi sẽ hỏi lại |

Phiếu **không có ô lý do**: tài khoản (Nợ 1579 / Có 1561, khác đơn vị hạch toán dùng 13681) lấy theo **Tài khoản ngầm định (ACC41)**.

## Lô hàng

- Thêm mã là phần mềm **gợi ý lô hạn dùng sớm trước** ở đúng kho xuất (ô lô tô xanh). Một mã cần nhiều lô thì tách thành nhiều dòng.
- Sửa số lượng của dòng đang theo gợi ý thì gợi ý lại.
- Muốn lấy lô khác thì **gõ thẳng số lô**: phần mềm xuất đúng lô đã gõ.
- Để trống lô: khi ghi, phần mềm tự chọn đúng như gợi ý. Dòng thiếu tồn lô cũng để trống.
- Bên nhận nhận vào **đúng các lô bên xuất đã xuất**.

## Nhận hàng (thủ kho nhập)

<!-- [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: nhận theo thực nhận, nhận nhiều lần (ADR-0040 D048-8) -->
1. Chọn phiếu đang *Đã xuất, chờ nhận* (hoặc *Đang nhận* nếu đã nhận một phần) → **Nhận hàng** / **Nhận tiếp**.
2. Mặc định nhận đủ **số còn chờ**. Nhận thiếu thì sửa cột **Thực nhận**, và bắt buộc ghi lý do ở ô Ghi chú.
3. Bấm **Xác nhận nhận hàng**: tồn chi nhánh + kho nhập **tăng đúng số thực nhận**, ghi theo ngày nhận. Mỗi lần nhận là một chứng từ nhập riêng.

Nhận thiếu thì phần chưa nhận vẫn là *hàng đang chuyển*, phiếu ở trạng thái **Đang nhận** (cột **Còn chờ** cho biết số chưa nhận). Hàng tới sau thì bấm **Nhận tiếp**; ngày nhận không được trước lần nhận trước. Phần mềm **không** tự lập phiếu trả cho phần thiếu.

Hàng đã nhận rồi mà phải gửi lại kho xuất (sai mẫu, hỏng, thừa): lập **phiếu trả** từ phiếu gốc — phiếu trả nháp lấy đúng các lô đã nhận, nối về phiếu gốc. Phần chưa nhận không trả bằng phiếu này.

### Biên bản chênh lệch (phần không bao giờ tới)
<!-- [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b: biên bản chênh lệch năm nguyên nhân (17 §2.4) -->

Phần còn chờ mà xác định sẽ không tới thì lập **biên bản chênh lệch**: ghi ngày, nội dung biên bản (ít nhất 5 ký tự), số và nguyên nhân từng dòng. Số biên bản không vượt số còn chờ. Lập xong, phần đó thôi là hàng đang chuyển; đủ hết thì phiếu thành *Đã nhận*.

| Nguyên nhân | Phần mềm ghi |
|---|---|
| Bên xuất giao thiếu (hàng còn ở kho xuất) | Ghi lại đầu xuất với số xuất trừ phần biên bản — kho xuất được trả số đó. Kỳ của ngày xuất đã khoá thì không ghi được: lập phiếu trả trong kỳ đang mở |
| Hàng quay về kho xuất | Như trên |
| Mất / hỏng trên đường | Nhận phần đó vào kho nhận rồi **giảm ngay** cùng ngày theo **Mục đích xuất** đã chọn (thẻ kho hiện một cặp nhập / xuất "Biên bản chênh lệch") |
| Quy trách nhiệm (người, bên vận chuyển) | Như trên |
| Hao hụt trong định mức | Như trên |

Ba nguyên nhân cuối **bắt buộc** chọn Mục đích xuất (chiều giảm). Tài khoản đối ứng do kế toán khai ở danh mục Mục đích xuất; giá trị ghi theo giá vốn khi tính giá vốn tháng. Lập nhầm thì **Bỏ nhận** — bỏ lần cuối là bỏ chính biên bản đó (đầu xuất về số cũ, hai chứng từ nhận / giảm bị huỷ).

Cách lập: chọn phiếu *Đã xuất, chờ nhận* hoặc *Đang nhận* → **Biên bản**. Mỗi dòng ghi số, chọn nguyên nhân và (khi cần) Mục đích xuất, ghi nội dung biên bản → **Lập biên bản**. Một dòng chia cho hai nguyên nhân thì lập hai biên bản.

## Sửa sau khi duyệt xuất

Phiếu đã duyệt xuất ảnh hưởng cả bên nhận và phiếu xuất kho kiêm vận chuyển nội bộ, nên không sửa thẳng:

| Lúc | Làm gì |
|---|---|
| Đã duyệt xuất, **bên nhận chưa nhận** | **Lập điều chỉnh** (ghi lý do) → sửa → **Duyệt điều chỉnh**. Trong lúc điều chỉnh, bên nhận **bị khoá nhận**; sổ giữ bản cũ. Duyệt thì đảo phần xuất cũ (số âm) và ghi phần xuất mới |
| **Bên nhận đã nhận**, ghi nhầm số nhận | **Bỏ nhận** lần nhận cuối rồi nhận lại đúng số |
| **Bên nhận đã nhận**, sai phiếu | **Đề nghị điều chỉnh hai đầu** → bên nhận **xác nhận** → **Duyệt điều chỉnh**: đảo và ghi lại cả phần xuất, phần nhập |
| Muốn bỏ thay đổi | **Huỷ điều chỉnh**: phiếu về bản đã duyệt, sổ không đổi |

**Phiếu điện tử**: bấm **Ghi số phiếu điện tử** để lưu số phiếu XK-VCNB đã phát hành. Phiếu đã có số mà điều chỉnh thì khi duyệt phải ghi **số phiếu thay thế / điều chỉnh**. Lịch sử phiếu lưu số cũ → số mới.

Mọi lần điều chỉnh, biên bản chênh lệch đều nằm ở bảng **Lịch sử điều chỉnh / chênh lệch** cuối phiếu: ai lập, lý do, ai xác nhận, ai duyệt, đổi gì.

## Từ chối, huỷ

| Nút | Việc |
|---|---|
| Bỏ nhận | Huỷ **lần nhận cuối** (tồn bên nhận trừ lại phần đó); hết lần nhận thì phiếu về *chờ nhận* |
| Từ chối | Bên nhận không nhận hàng: huỷ phần xuất, bên chuyển được **trả lại tồn** |
| Huỷ phiếu | Huỷ cả hai phần (phiếu nháp: chỉ đổi trạng thái). Phiếu vẫn giữ lại để tra cứu, không xoá. Đang điều chỉnh thì huỷ điều chỉnh trước |

## Phiếu từ website bán hàng

Phiếu chuyển kho lập trên website vẫn tự vào sổ qua cầu nối như trước. Xem chung mọi phiếu chuyển, cả phần còn trên đường, ở **Bảng kê chuyển kho (HH01)**.

<!-- [2026-12-07 Nguyễn Văn Thủy] VD — chuyển kho không hoá đơn (đóng góp) -->
## Chuyển kho không hoá đơn
Hàng đã nhập kho trước nhưng **chưa có hoá đơn mua** (phiếu nhập lý do *Nhập mua chưa có chứng từ*) vẫn chuyển xuống cửa hàng để bán:
1. Ở phiếu chuyển kho chọn **Lý do: Chuyển kho không hoá đơn**. Chi nhánh xuất còn phiếu nhập chưa có hoá đơn thì form nhắc dưới ô Lý do.
2. Cửa hàng nhận hàng như thường; phiếu nhập kho của cửa hàng ghi *Nhận kho không hoá đơn*. Hạch toán như chuyển kho thường (giá vốn theo giá tạm tính, cập nhật khi có giá thực).
3. Theo dõi ở *Chờ nhập / chờ xuất* (KHO10), thẻ **Chuyển kho không hoá đơn**. Có hoá đơn → lập chứng từ mua từ phiếu nhập → phiếu chuyển tự rời danh sách.
Kho không bán thẳng cho khách: chỉ cửa hàng nhận hàng rồi mới bán.

<!-- [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124 (đóng góp) -->
## Cột Xuất VAT trên dòng hàng
Mỗi dòng phiếu chuyển kho có ô **Xuất VAT** (thay cột *Z* cũ), cùng tên với phân hệ Mua / Bán:
- **Tích** (mặc định) = chuyển hàng có hoá đơn — trừ tồn có hoá đơn ở kho xuất.
- **Bỏ tích** = chuyển hàng **không hoá đơn** (tồn Z). Ghi phiếu xong phần mềm hỏi **Tách hàng không xuất VAT** — các dòng bỏ tích sang phiếu chuyển kho số + "Z" (lý do *Chuyển kho không hoá đơn*, cùng ngày, kho). Chưa tách thì chưa duyệt xuất được.
- Phiếu **Chuyển kho không hoá đơn** (số đuôi Z): mọi dòng bỏ tích, khoá ô. Đổi phiếu sang lý do khác thì các dòng về có tích.

<!-- [2026-12-27 01:44 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2: thẩm quyền duyệt xuất trên phiếu; hạn mức và uỷ quyền theo giờ ở hộp Tài khoản -->
## Thẩm quyền duyệt xuất
Phiếu nháp có khối **Thẩm quyền duyệt xuất**, cho biết trước khi bấm duyệt:
- **Giá trị ước tính** của phiếu = số lượng × giá vốn bình quân tháng gần nhất đã tính giá vốn. Dòng chưa có giá vốn không cộng vào giá trị; phần mềm vẫn cho duyệt nhưng nhắc rằng hạn mức chưa xét đủ.
- **Kết luận**: bạn duyệt được hay không. Không được thì nói lý do bằng lời: vượt hạn mức duyệt của bạn, phân công của bạn không chứa kho của phiếu, phân công đã hết hiệu lực lúc mấy giờ, hoặc bạn chưa được giao quyền.
- **Vì sao?**: bấm để xem từng bước phần mềm đã xét.
- **Người duyệt được phiếu này**: những người khác có thể duyệt (không tính người lập, người sửa gần nhất).

Quản trị chọn **Xem như** để xem kết luận của một người khác trên cùng phiếu.

Máy chủ cũng kiểm như vậy khi bấm duyệt xuất (cả khi lập và duyệt xuất luôn). Bị từ chối thì phiếu giữ nguyên nháp, câu báo nêu đúng lý do và người duyệt được.

Phiếu đã duyệt xuất có khối **Thẩm quyền chữ ký xuất**: ai ký, lúc nào, và lúc ký **Đúng thẩm quyền** / **Không đúng thẩm quyền** / **Không kết luận được** (phiếu cũ trước khi có bằng chứng). Dòng **hôm nay** cho biết người ký còn quyền hay không; chữ ký vẫn đúng theo lúc ký dù sau đó bị thu hồi quyền.

### Giao hạn mức duyệt và uỷ quyền theo giờ
Vào **Hệ thống › Tài khoản**, mở một tài khoản, mục **Hạn mức duyệt và uỷ quyền có hạn**:
1. Chọn **Vai trò** và **Nơi** (toàn đơn vị, một chi nhánh hoặc một kho).
2. Nhập **Hạn mức duyệt (đ)** và / hoặc **Hiệu lực đến** (giờ hết uỷ quyền), bấm **Giao**. Việc rủi ro cao: phần mềm hỏi mật khẩu của bạn.
3. Bảng phía trên liệt kê các phân công còn hiệu lực có hạn mức hoặc giờ hết; bấm **Thu hồi** để bỏ.

Hạn mức chỉ áp cho quyền duyệt (như duyệt xuất phiếu chuyển kho). Hết giờ thì máy chủ tự từ chối, không cần ai thu hồi. Vai trò và nơi trùng một dòng đang có thì phần mềm giữ dòng cũ: thu hồi dòng cũ trước rồi giao lại.
