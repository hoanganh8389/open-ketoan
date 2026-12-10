// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: lớp AI dùng chung — nhà cung cấp đổi được (Claude qua SDK chính thức / kiểu OpenAI qua HTTP),
// cùng một đầu vào (câu lệnh + tệp) và đầu ra (chữ + số token). Phần nghiệp vụ không biết đang dùng hãng nào (đóng góp)
import Anthropic from '@anthropic-ai/sdk';
import { Errors } from '../../../core/errors.js';

export const NHA_CUNG_CAP = ['anthropic', 'openai'] as const;
export type NhaCungCap = (typeof NHA_CUNG_CAP)[number];
export const MUC_SUY_NGHI = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type MucSuyNghi = (typeof MUC_SUY_NGHI)[number];

export interface TepGui { ten: string; mime: string; base64: string }
export interface KetNoi { nhaCungCap: NhaCungCap; khoa: string; diaChi?: string; thoiGianChoMs?: number }
export interface YeuCauAi { heThong: string; noiDung: string; tep: TepGui[]; moHinh: string; mucSuyNghi?: MucSuyNghi; toiDaToken?: number }
export interface KetQuaAi { text: string; moHinh: string; tokenVao: number; tokenRa: number; ms: number; dungVi: string }

/** Loại tệp AI đọc được (ảnh chụp / scan / PDF). */
export const MIME_DOC_DUOC = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
type AnhMime = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';

/** Mô hình Claude dùng được tham số mức suy nghĩ (effort) và chuyển dự phòng khi từ chối (fallbacks "default"). */
const coEffort = (m: string) => /^claude-(opus|sonnet|fable|mythos)-[5-9]|^claude-haiku-5|^claude-opus-4-[678]/.test(m);
/** Trần token đầu ra theo đời mô hình (mô hình cũ không nhận 64.000). */
const tranToken = (m: string) => (/^claude-3-(haiku|opus|sonnet)|^claude-3-5/.test(m) ? 8_192 : /^claude-opus-4-(0|1)|^claude-opus-4-2025/.test(m) ? 32_000 : 64_000);
const coDuPhong = (m: string) => /^claude-(fable|mythos)-5|^claude-opus-5|^claude-sonnet-5-5/.test(m);

export async function goiAi(k: KetNoi, y: YeuCauAi): Promise<KetQuaAi> {
  if (!k.khoa) throw Errors.validation('Chưa đặt khoá API của nhà cung cấp AI (Hệ thống › Cấu hình AI)');
  return k.nhaCungCap === 'openai' ? goiOpenAi(k, y) : goiClaude(k, y);
}

async function goiClaude(k: KetNoi, y: YeuCauAi): Promise<KetQuaAi> {
  const client = new Anthropic({ apiKey: k.khoa, ...(k.diaChi ? { baseURL: k.diaChi } : {}), timeout: k.thoiGianChoMs ?? 600_000, maxRetries: 2 });
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...y.tep.map((t): Anthropic.Beta.BetaContentBlockParam => (t.mime === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: t.base64 }, title: t.ten }
      : { type: 'image', source: { type: 'base64', media_type: t.mime as AnhMime, data: t.base64 } })),
    { type: 'text', text: y.noiDung },
  ];
  const bd = Date.now();
  try {
    // [2026-12-03 04:30 PM Nguyễn Văn Thủy] HD — bảng giá nhiều trang làm kết quả (cả phần suy nghĩ) vượt 32.000 token → bị cắt:
    // trần 64.000; vẫn bị cắt thì tự đọc lại một lần ở mức suy nghĩ thấp (dành token cho kết quả) trước khi báo lỗi (đóng góp)
    const muc = [y.mucSuyNghi, ...(y.mucSuyNghi && y.mucSuyNghi !== 'low' && coEffort(y.moHinh) ? ['low' as const] : [])];
    let tokenVao = 0, tokenRa = 0;
    for (let i = 0; i < muc.length; i += 1) {
      // Đọc văn bản dài → stream để không vướng thời gian chờ HTTP; lấy trọn kết quả bằng finalMessage().
      const stream = client.beta.messages.stream({
        model: y.moHinh,
        max_tokens: y.toiDaToken ?? tranToken(y.moHinh),
        system: [{ type: 'text', text: y.heThong, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content }],
        ...(coEffort(y.moHinh) && muc[i] ? { output_config: { effort: muc[i] } } : {}),
        ...(coDuPhong(y.moHinh) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      });
      const msg = await stream.finalMessage();
      tokenVao += msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0) + (msg.usage.cache_creation_input_tokens ?? 0);
      tokenRa += msg.usage.output_tokens;
      if (msg.stop_reason === 'refusal') throw Errors.validation(`AI từ chối đọc tài liệu này${msg.stop_details?.explanation ? `: ${msg.stop_details.explanation}` : ''}`);
      const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
      const biCat = msg.stop_reason === 'max_tokens' && !text.trim().endsWith('}');
      if (!biCat) return { text, moHinh: msg.model, tokenVao, tokenRa, ms: Date.now() - bd, dungVi: `${msg.stop_reason ?? ''}${i ? ' (đọc lại mức suy nghĩ thấp)' : ''}` };
    }
    throw Errors.validation('Tài liệu quá dài, AI trả kết quả bị cắt (đã thử đọc lại) — tách tệp (ít trang hơn) rồi nhận diện lại');
  } catch (e) {
    throw loiClaude(e);
  }
}

function loiClaude(e: unknown): Error {
  if (e instanceof Anthropic.AuthenticationError) return Errors.validation('Khoá API Claude sai hoặc đã thu hồi — đặt lại khoá ở Hệ thống › Cấu hình AI');
  if (e instanceof Anthropic.PermissionDeniedError) return Errors.validation('Khoá API Claude không có quyền dùng mô hình này — chọn mô hình khác hoặc kiểm tra tài khoản');
  if (e instanceof Anthropic.NotFoundError) return Errors.validation('Không có mô hình này — kiểm tra tên mô hình ở Cấu hình AI');
  if (e instanceof Anthropic.RateLimitError) return Errors.validation('Nhà cung cấp AI báo quá giới hạn / hết hạn mức — thử lại sau ít phút hoặc nạp thêm hạn mức');
  if (e instanceof Anthropic.BadRequestError) return Errors.validation(`AI không nhận yêu cầu: ${e.message.slice(0, 300)}`);
  if (e instanceof Anthropic.APIConnectionError) return Errors.validation('Không kết nối được nhà cung cấp AI (mạng / quá thời gian chờ) — thử lại');
  if (e instanceof Anthropic.APIError) return Errors.validation(`Nhà cung cấp AI báo lỗi ${e.status ?? ''}: ${e.message.slice(0, 300)}`);
  return e instanceof Error ? e : new Error(String(e));
}

/** Kiểu OpenAI (OpenAI, Gemini, máy chủ nội bộ có API tương thích): POST {diaChi}/chat/completions. */
async function goiOpenAi(k: KetNoi, y: YeuCauAi): Promise<KetQuaAi> {
  const base = (k.diaChi || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), k.thoiGianChoMs ?? 600_000);
  const bd = Date.now();
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${k.khoa}` },
      body: JSON.stringify({
        model: y.moHinh,
        max_completion_tokens: y.toiDaToken ?? 32_000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: y.heThong },
          { role: 'user', content: [
            ...y.tep.map((t) => (t.mime === 'application/pdf'
              ? { type: 'file', file: { filename: t.ten, file_data: `data:application/pdf;base64,${t.base64}` } }
              : { type: 'image_url', image_url: { url: `data:${t.mime};base64,${t.base64}` } })),
            { type: 'text', text: y.noiDung },
          ] },
        ],
      }),
    });
  } catch (e) {
    throw Errors.validation(`Không kết nối được nhà cung cấp AI: ${(e as Error).name === 'AbortError' ? 'quá thời gian chờ' : (e as Error).message}`);
  } finally { clearTimeout(timer); }
  // nuot-loi: thân không phải JSON (cổng trung gian trả HTML…) → coi như rỗng, bên dưới vẫn báo lỗi theo mã HTTP
  const body = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string; refusal?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; model?: string; error?: { message?: string } } | null;
  if (!res.ok) {
    if (res.status === 401) throw Errors.validation('Khoá API sai hoặc đã thu hồi — đặt lại khoá ở Hệ thống › Cấu hình AI');
    if (res.status === 429) throw Errors.validation('Nhà cung cấp AI báo quá giới hạn / hết hạn mức — thử lại sau');
    throw Errors.validation(`Nhà cung cấp AI báo lỗi ${res.status}: ${(body?.error?.message ?? '').slice(0, 300)}`);
  }
  const c = body?.choices?.[0];
  if (c?.message?.refusal) throw Errors.validation(`AI từ chối đọc tài liệu này: ${c.message.refusal}`);
  return { text: c?.message?.content ?? '', moHinh: body?.model ?? y.moHinh, tokenVao: body?.usage?.prompt_tokens ?? 0, tokenRa: body?.usage?.completion_tokens ?? 0, ms: Date.now() - bd, dungVi: c?.finish_reason ?? '' };
}

/** Lấy đối tượng JSON trong câu trả lời (bỏ ```json … ``` hay chữ thừa trước / sau). */
export function layJson(text: string): Record<string, unknown> | null {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { const v = JSON.parse(t.slice(a, b + 1)) as unknown; return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}
