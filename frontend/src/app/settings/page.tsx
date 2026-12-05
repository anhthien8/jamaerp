'use client';

import { useXacNhan } from '@/components/ui/XacNhan';
import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth';
import { duongDangNhap } from '@/lib/dang-nhap';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/layout/Sidebar';
import { api, AutomationSettings, AISettingsResponse, BackupSettingsResponse, TaskSlaConfig, MediaStatus } from '@/lib/api';
import { startGuidedTour } from '@/components/ui/GuidedTour';
import { useToast } from '@/components/ui/Toast';
import BatThongBaoMay from '@/components/BatThongBaoMay';
import LineIcon from '@/components/ui/LineIcon';
import { DoiAnhDaiDien } from '@/components/ui/Avatar';
import { DEPARTMENT_LABELS } from '@/lib/labels';

/** Dòng trạng thái của các khối Cài đặt. Câu báo vẫn mở đầu bằng ký hiệu ✅ ❌ ⏳ ⚠️ ✓ (nhiều chỗ ghép chuỗi),
 *  nhưng khi vẽ thì ký hiệu thành icon nét + màu theo theme — emoji mỗi máy vẽ một kiểu, và lệch tông với cả app. */
const KY_HIEU: [string, string, string][] = [
  ['✅', 'check', 'var(--success)'], ['❌', 'xCircle', 'var(--danger)'], ['⏳', 'hourglass', 'var(--text-muted)'],
  ['⚠️', 'alert', 'var(--warning)'], ['✓', 'tick', 'var(--success)'],
];
function TrangThai({ text }: { text: string }) {
  const tim = KY_HIEU.map(k => ({ vt: text.indexOf(k[0]), k })).filter(x => x.vt >= 0).sort((a, b) => a.vt - b.vt)[0];
  if (!tim) return <>{text}</>;
  const [kyHieu, icon, mau] = tim.k;
  return (
    <>
      {text.slice(0, tim.vt)}
      <span style={{ color: mau }}>
        <LineIcon name={icon} size={14} color="currentColor" className="inline-block align-[-2px] mr-1" />
        {text.slice(tim.vt + kyHieu.length).trimStart()}
      </span>
    </>
  );
}
import { useRoleLabels, deptLabel } from '@/lib/nhan-su';
import { RELEASES } from '@/lib/releases';

const AUTOMATION_ROLES = ['admin', 'executive'];

/** Tự đổi mật khẩu — mọi vai trò (giảm tải admin reset hộ). */
function ChangePasswordSection() {
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const save = async () => {
    setMessage(null);
    if (newPass.length < 6) { setMessage({ text: 'Mật khẩu mới cần ít nhất 6 ký tự', ok: false }); return; }
    if (newPass !== confirm) { setMessage({ text: 'Xác nhận mật khẩu không khớp', ok: false }); return; }
    setSaving(true);
    try {
      const r = await api.changePassword(oldPass, newPass);
      setMessage({ text: `✓ ${r.message}`, ok: true });
      setOldPass(''); setNewPass(''); setConfirm('');
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Đổi mật khẩu thất bại', ok: false });
    } finally { setSaving(false); }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[var(--gold-500)]';
  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><LineIcon name="lock" />Đổi mật khẩu</h2>
      <div className="space-y-3">
        <input type="password" placeholder="Mật khẩu hiện tại" value={oldPass} onChange={e => setOldPass(e.target.value)} className={inputCls} autoComplete="current-password" />
        <input type="password" placeholder="Mật khẩu mới (≥ 6 ký tự)" value={newPass} onChange={e => setNewPass(e.target.value)} className={inputCls} autoComplete="new-password" />
        <input type="password" placeholder="Nhập lại mật khẩu mới" value={confirm} onChange={e => setConfirm(e.target.value)} className={inputCls} autoComplete="new-password" />
        <button onClick={save} disabled={saving || !oldPass || !newPass}
          className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50">
          {saving ? 'Đang lưu...' : 'Đổi mật khẩu'}
        </button>
        {message && <p className="text-xs" style={{ color: message.ok ? 'var(--success)' : 'var(--danger)' }}><TrangThai text={message.text} /></p>}
        <p className="text-[11px] text-[var(--text-muted)]">Quên mật khẩu? Đăng xuất rồi bấm &quot;Quên mật khẩu?&quot; ở trang đăng nhập — mã xác nhận gửi qua Telegram đã liên kết.</p>
      </div>
    </div>
  );
}

/** Khóa AI cá nhân (13/08/2026): không bắt buộc — hệ thống đã có khóa Groq chung.
 *  User thêm khóa riêng thì AI ưu tiên dùng khóa của họ trước (đỡ đốt quota chung). */
function MyAIKeySection() {
  const [keySet, setKeySet] = useState(false);
  const [masked, setMasked] = useState('');
  const [newKey, setNewKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    api.getMyLlmKey()
      .then(r => { setKeySet(r.set); setMasked(r.masked); })
      .catch(() => setMessage({ text: 'Không tải được trạng thái khóa — thử tải lại trang', ok: false }));
  }, []);

  const save = async (value: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api.updateMyLlmKey(value);
      setKeySet(r.set); setMasked(r.masked); setNewKey('');
      setMessage({ text: r.set ? '✓ Đã lưu khóa cá nhân — AI sẽ ưu tiên dùng khóa của bạn' : '✓ Đã xóa khóa cá nhân — AI dùng khóa chung của hệ thống', ok: true });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Lưu khóa thất bại', ok: false });
    } finally { setBusy(false); }
  };

  const testKey = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api.testMyLlmKey();
      setMessage(r.status === 'ok'
        ? { text: `✓ Khóa hoạt động — AI trả lời: "${r.reply || ''}"`, ok: true }
        : { text: `Khóa chưa chạy được: ${r.detail || 'lỗi không rõ'}`, ok: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Kiểm tra thất bại', ok: false });
    } finally { setBusy(false); }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[var(--gold-500)] font-mono';
  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><LineIcon name="zap" />Khóa AI cá nhân</h2>
      <div className="space-y-3">
        <p className="text-xs text-[var(--text-secondary)]">
          Không bắt buộc — hệ thống đã có khóa AI chung. Nếu bạn thêm khóa riêng (tạo miễn phí tại{' '}
          <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer" className="text-[var(--gold-500)] hover:underline">console.groq.com</a>),
          các tính năng AI sẽ <strong>ưu tiên dùng khóa của bạn</strong>; khóa lỗi thì tự quay về khóa chung.
        </p>
        {keySet && (
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/10">
            <span className="text-xs font-mono text-[var(--text-secondary)]">Đang dùng: {masked}</span>
            <div className="flex gap-2">
              <button onClick={testKey} disabled={busy}
                className="text-[11px] px-2.5 py-1 rounded bg-white/5 border border-white/10 hover:bg-white/10 disabled:opacity-50">
                Kiểm tra
              </button>
              <button onClick={() => save('')} disabled={busy}
                className="text-[11px] px-2.5 py-1 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-50">
                Xóa khóa
              </button>
            </div>
          </div>
        )}
        <input type="password" placeholder={keySet ? 'Dán khóa mới để thay (gsk_...)' : 'Dán khóa Groq của bạn (gsk_...)'}
          value={newKey} onChange={e => setNewKey(e.target.value)} className={inputCls} autoComplete="off" />
        <button onClick={() => save(newKey.trim())} disabled={busy || !newKey.trim()}
          className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50">
          {busy ? 'Đang xử lý...' : 'Lưu khóa'}
        </button>
        {message && <p className="text-xs" style={{ color: message.ok ? 'var(--success)' : 'var(--danger)' }}><TrangThai text={message.text} /></p>}
      </div>
    </div>
  );
}

/** Tự liên kết Telegram: chat với bot → gõ /id → dán số vào đây (spec HR Phase 1). */
function TelegramLinkSection({ userId, initialTgId }: { userId: string; initialTgId: number | null }) {
  const [tgId, setTgId] = useState<string>(initialTgId ? String(initialTgId) : '');
  const [linked, setLinked] = useState<number | null>(initialTgId);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const save = async () => {
    const raw = tgId.trim();
    const parsed = raw === '' ? null : Number(raw);
    if (raw !== '' && (!Number.isInteger(parsed) || (parsed as number) <= 0)) {
      setMessage({ text: 'Telegram ID phải là dãy số (gõ /id với bot để lấy)', ok: false });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await api.updateUser(userId, { telegram_user_id: parsed } as Record<string, unknown>);
      setLinked(parsed);
      // Đồng bộ user trong localStorage để sidebar/trang khác thấy ngay
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('jama_user');
        if (stored) {
          const u = JSON.parse(stored);
          u.telegram_user_id = parsed;
          localStorage.setItem('jama_user', JSON.stringify(u));
        }
      }
      setMessage({
        text: parsed ? '✅ Đã liên kết! Gõ /start với bot để kiểm tra.' : 'Đã gỡ liên kết Telegram.',
        ok: true,
      });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Lưu thất bại', ok: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><LineIcon name="send" />Telegram Bot</h2>
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--text-secondary)]">Trạng thái</span>
          <span className="font-mono">
            {linked ? <span className="text-emerald-400"><LineIcon name="check" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />Đã liên kết ({linked})</span> : <span className="text-[var(--text-muted)]">— Chưa liên kết</span>}
          </span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            placeholder="Dán Telegram ID của bạn (vd: 123456789)"
            value={tgId}
            onChange={e => setTgId(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border text-sm font-mono"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
            style={{ background: 'var(--gold-500)' }}
          >
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
        {message && (
          <p className="text-xs" style={{ color: message.ok ? 'var(--success)' : 'var(--danger)' }}><TrangThai text={message.text} /></p>
        )}
        <div className="text-xs text-[var(--text-muted)] space-y-1">
          <p className="font-medium text-[var(--text-secondary)]">Cách lấy Telegram ID (1 phút):</p>
          <p>1. Mở Telegram, tìm bot công ty (hỏi Admin tên bot nếu chưa biết)</p>
          <p>2. Nhắn <code className="px-1 rounded bg-white/10">/id</code> — bot trả về dãy số User ID của bạn</p>
          <p>3. Dán số đó vào ô trên → Lưu → nhắn <code className="px-1 rounded bg-white/10">/start</code> với bot để nhận briefing hàng ngày</p>
        </div>
      </div>
    </div>
  );
}

/** Zalo Listener config (admin) — spec 09. QR đăng nhập tài khoản Zalo cá nhân
 *  chuyên dụng + quản lý nhóm theo dõi + xem tín hiệu. LISTEN-ONLY. */
function ZaloSection() {
  const { toast } = useToast();
  const [session, setSession] = useState<import('@/lib/api').ZaloSessionInfo | null>(null);
  const [groups, setGroups] = useState<import('@/lib/api').ZaloGroupInfo[]>([]);
  const [signals, setSignals] = useState<import('@/lib/api').ZaloSignalInfo[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, g, sig] = await Promise.all([api.zaloSession(), api.zaloGroups(), api.zaloSignals('new')]);
      setSession(s); setGroups(g.items); setSignals(sig.items);
    } catch { /* demo/chưa cấu hình */ }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  // Poll khi đang chờ quét QR (5s) để bắt QR ingest service đẩy về
  useEffect(() => {
    if (session?.status === 'awaiting_qr' || session?.status === 'qr_ready') {
      const t = setInterval(() => { void api.zaloSession().then(setSession).catch(() => {}); }, 5000);
      return () => clearInterval(t);
    }
  }, [session?.status]);

  const doLogin = async () => {
    setBusy(true);
    try { const r = await api.zaloLogin(); toast(r.message, 'info'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Lỗi', 'error'); }
    finally { setBusy(false); }
  };
  const doLogout = async () => {
    setBusy(true);
    try { await api.zaloLogout(); toast('Đã đăng xuất Zalo', 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Lỗi', 'error'); }
    finally { setBusy(false); }
  };
  const toggleGroup = async (g: import('@/lib/api').ZaloGroupInfo) => {
    try { await api.zaloUpdateGroup(g.id, { monitoring: !g.monitoring }); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Lỗi', 'error'); }
  };
  const setKind = async (g: import('@/lib/api').ZaloGroupInfo, kind: string) => {
    try { await api.zaloUpdateGroup(g.id, { kind }); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Lỗi', 'error'); }
  };
  const setDept = async (g: import('@/lib/api').ZaloGroupInfo, department: string) => {
    try { await api.zaloUpdateGroup(g.id, { department }); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Lỗi', 'error'); }
  };

  const STATUS_LABEL: Record<string, { text: string; color: string }> = {
    logged_out: { text: 'Chưa đăng nhập', color: 'var(--text-muted)' },
    awaiting_qr: { text: 'Đang chờ mã QR...', color: '#FBBF24' },
    qr_ready: { text: 'Quét mã QR bằng Zalo', color: '#FBBF24' },
    logged_in: { text: 'Đã đăng nhập', color: '#34D399' },
    error: { text: 'Lỗi', color: '#F87171' },
  };
  const st = session ? STATUS_LABEL[session.status] : STATUS_LABEL.logged_out;

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="message" />Zalo — Trợ lý lắng nghe</h2>
      <p className="text-xs text-[var(--text-muted)] mb-4">
        Tài khoản Zalo chuyên dụng nghe nhóm nội bộ/khách → phân tích AI → báo gấp Telegram + tóm tắt cuối ngày (xem trang <a href="/tro-ly-zalo" className="underline">Trợ lý Zalo</a>). Không mở Zalo Web/PC bằng tài khoản này kẻo phiên nghe bị ngắt.
        <b className="text-[var(--text-secondary)]"> Chỉ nghe, không gửi tin.</b>
      </p>

      {/* Trạng thái phiên + QR */}
      <div className="rounded-xl p-4 mb-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-subtle)' }}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-sm font-semibold" style={{ color: st.color }}>{st.text}</div>
            {session?.account_name && <div className="text-xs text-[var(--text-muted)]">Tài khoản: {session.account_name}</div>}
            <div className="text-xs mt-0.5" style={{ color: session?.ingest_online ? '#34D399' : '#F87171' }}>
              {session?.ingest_online ? '● Ingest Service đang chạy' : '○ Ingest Service ngoại tuyến (chưa dựng/chưa chạy)'}
            </div>
          </div>
          <div className="flex gap-2">
            {session?.status === 'logged_in' ? (
              <button onClick={doLogout} disabled={busy} className="px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-40" style={{ borderColor: 'var(--border-subtle)', color: '#F87171' }}>Đăng xuất</button>
            ) : (
              <button
                onClick={doLogin}
                disabled={busy || !session?.ingest_online}
                title={!session?.ingest_online ? 'Cần deploy dịch vụ zalo-listener lên Railway trước khi đăng nhập' : ''}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'var(--gold-500)' }}
              >
                {busy ? '...' : !session?.ingest_online ? 'Chưa sẵn sàng' : 'Đăng nhập Zalo (QR)'}
              </button>
            )}
          </div>
        </div>
        {!session?.ingest_online && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs mb-3">
            Ingest Service chưa được deploy. Cần chạy Node.js service (<code>zalo-listener</code>) trên Railway để đăng nhập Zalo. Xem <code>zalo-listener/README.md</code>.
          </div>
        )}
        {session?.qr_image && (session.status === 'awaiting_qr' || session.status === 'qr_ready') && (
          <div className="flex flex-col items-center gap-2 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={session.qr_image} alt="QR đăng nhập Zalo" className="w-48 h-48 rounded-lg bg-white p-2" />
            <p className="text-xs text-[var(--text-muted)]">Mở Zalo trên điện thoại → Cá nhân → Quét mã QR</p>
          </div>
        )}
        {session?.status === 'awaiting_qr' && !session?.qr_image && (
          <p className="text-xs text-center text-[var(--text-muted)] py-2">Đang chờ Ingest Service tạo mã QR... (làm mới sau vài giây)</p>
        )}
        {session?.error_msg && <p className="text-xs text-[#F87171] mt-1">{session.error_msg}</p>}
      </div>

      {/* Nhóm theo dõi */}
      {groups.length > 0 && (
        <div className="mb-4">
          <div className="text-sm font-semibold mb-1">Nhóm Zalo ({groups.filter(g => g.monitoring).length}/{groups.length} đang nghe)</div>
          <p className="text-[11px] text-[var(--text-muted)] mb-2">
            Nhóm mới về ở trạng thái <b>Tắt</b>. Bật nhóm cần nghe và gắn phòng — trưởng phòng chỉ thấy nhóm của phòng mình.
          </p>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {groups.map(g => (
              <div key={g.id} className="flex items-center justify-between gap-2 p-2 rounded-lg" style={{ background: 'var(--surface-2)' }}>
                <div className="min-w-0">
                  <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>{g.name}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {g.member_count != null ? `${g.member_count} người · ` : ''}{g.new_signals} tín hiệu mới
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
                  <select value={g.department || ''} onChange={e => setDept(g, e.target.value)}
                    className="text-[10px] px-1.5 py-1 rounded bg-white/5 border border-white/10">
                    <option value="">Chưa gắn phòng</option>
                    {['EXEC', 'SALES', 'DESIGN', 'ACCT', 'OPS', 'PURCHASING', 'HR', 'PM'].map(d => (
                      <option key={d} value={d}>{DEPARTMENT_LABELS[d] || d}</option>
                    ))}
                  </select>
                  <select value={g.kind} onChange={e => setKind(g, e.target.value)}
                    className="text-[10px] px-1.5 py-1 rounded bg-white/5 border border-white/10">
                    <option value="internal">Nội bộ</option>
                    <option value="customer">Khách</option>
                  </select>
                  <button onClick={() => toggleGroup(g)}
                    className="text-[10px] px-2 py-1 rounded font-semibold"
                    style={{ background: g.monitoring ? 'rgba(52,211,153,0.15)' : 'rgba(107,114,128,0.15)', color: g.monitoring ? '#34D399' : '#9CA3AF' }}>
                    {g.monitoring ? 'Đang nghe' : 'Tắt'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tín hiệu gần đây */}
      {signals.length > 0 && (
        <div>
          <div className="text-sm font-semibold mb-2">Tín hiệu mới ({signals.length})</div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {signals.map(s => (
              <div key={s.id} className="flex items-start justify-between gap-2 p-2 rounded-lg text-xs" style={{ background: 'var(--surface-2)' }}>
                <div className="min-w-0">
                  <span className="font-semibold" style={{ color: 'var(--gold-500)' }}>[{s.group_name}]</span> {s.summary}
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button onClick={() => api.zaloActSignal(s.id, 'actioned').then(load)} aria-label="Đã xử lý" title="Đã xử lý" className="w-8 h-8 rounded-lg inline-flex items-center justify-center" style={{ background: 'rgba(52,211,153,0.15)', color: 'var(--success)' }}><LineIcon name="tick" size={14} color="currentColor" /></button>
                  <button onClick={() => api.zaloActSignal(s.id, 'dismissed').then(load)} aria-label="Bỏ qua" title="Bỏ qua" className="w-8 h-8 rounded-lg inline-flex items-center justify-center" style={{ background: 'rgba(107,114,128,0.15)', color: 'var(--text-muted)' }}><LineIcon name="x" size={14} color="currentColor" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-[10px] text-[var(--text-muted)] mt-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <LineIcon name="alert" size={16} className="inline-block align-[-2px] mr-1.5" />Automation Zalo vi phạm ToS — tài khoản có thể bị khóa. Dùng account phụ chuyên dụng, không dùng account thật. Xem <code>docs/specs/09</code>.
      </p>
    </div>
  );
}

/** Cổng MCP (05/12/2026): trợ lý AI ngoài (Hermes, OpenMausBot, Claude…) ĐỌC dữ liệu ERP bằng quyền của
 *  người cấp mã. Mã không lưu ở server — chỉ hiện một lần ở đây; thu hồi = «Đăng xuất các thiết bị khác». */
function McpSection() {
  const { toast } = useToast();
  const [ma, setMa] = useState('');
  const [han, setHan] = useState(0);
  const [dang, setDang] = useState(false);
  // Tên miền đang mở app (crm.jamahome.vn) — next.config chuyển tiếp /mcp sang backend.
  const MCP_URL = `${window.location.origin}/mcp`;

  const tao = async () => {
    setDang(true);
    try { const r = await api.capMaMcp(); setMa(r.token); setHan(r.han_ngay); }
    catch (e) { toast(e instanceof Error ? e.message : 'Lỗi', 'error'); }
    finally { setDang(false); }
  };
  const chep = (ten: string, text: string) =>
    navigator.clipboard.writeText(text).then(() => toast(`Đã chép ${ten}`, 'success'), () => toast('Không chép được', 'error'));

  const mau: [string, string][] = [
    ['cấu hình Hermes', `mcp_servers:\n  jama-erp:\n    url: ${MCP_URL}\n    headers:\n      Authorization: "Bearer ${ma}"\n`],
    ['cấu hình OpenMausBot', JSON.stringify({ 'jama-erp': { type: 'http', url: MCP_URL, headers: { Authorization: `Bearer ${ma}` }, enabled: true } }, null, 2)],
    ['mã kết nối', ma],
  ];
  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="link" />Kết nối trợ lý AI (MCP)</h2>
      <p className="text-xs text-[var(--text-muted)] mb-4">
        Cho Hermes, OpenMausBot, Claude… tra cứu ERP. Trợ lý chỉ đọc, và chỉ thấy đúng những gì tài khoản của bạn thấy.
      </p>
      <p className="text-xs mb-3">Địa chỉ: <code className="break-all">{MCP_URL}</code></p>
      {ma && (
        <div className="space-y-2 mb-3">
          <p className="text-xs" style={{ color: 'var(--warning)' }}>
            Mã chỉ hiện lần này, dùng được {han} ngày. Ai cầm mã đều đọc được dữ liệu như bạn — đừng gửi qua nhóm chat.
          </p>
          <div className="flex flex-wrap gap-2">
            {mau.map(([ten, text]) => (
              <button key={ten} onClick={() => chep(ten, text)}
                className="px-3 py-1.5 rounded-full border border-white/10 text-xs flex items-center gap-1.5 hover:bg-white/5">
                <LineIcon name="copy" size={14} />Chép {ten}
              </button>
            ))}
          </div>
        </div>
      )}
      <button onClick={tao} disabled={dang}
        className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50">
        {dang ? 'Đang tạo...' : ma ? 'Tạo mã khác' : 'Tạo mã kết nối'}
      </button>
      <p className="text-[11px] text-[var(--text-muted)] mt-3">
        Lộ mã? Bấm «Đăng xuất các thiết bị khác» — mọi mã đã cấp hết hiệu lực ngay.
      </p>
    </div>
  );
}

function OfficeCheckinSection() {
  const xacNhan = useXacNhan();
  const { toast } = useToast();
  const [networks, setNetworks] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radius, setRadius] = useState('20');
  const [requireGps, setRequireGps] = useState(true);
  const [fieldDepts, setFieldDepts] = useState('OPS, PM');
  const [deviceEnabled, setDeviceEnabled] = useState(false);
  const [keyMasked, setKeyMasked] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [webhookPath, setWebhookPath] = useState('/api/v1/attendance/device-webhook');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Tải cấu hình LỖI mà vẫn cho bấm Lưu = ghi đè config thật bằng form rỗng
  const [loadFailed, setLoadFailed] = useState(false);

  const loadConfig = useCallback(() => {
    api.getOfficeConfig().then(cfg => {
      setNetworks(cfg.office.networks.join('\n'));
      setLat(cfg.office.lat != null ? String(cfg.office.lat) : '');
      setLng(cfg.office.lng != null ? String(cfg.office.lng) : '');
      setRadius(String(cfg.office.radius_m));
      setRequireGps(cfg.office.require_gps ?? true);
      setFieldDepts((cfg.office.field_departments ?? ['OPS', 'PM']).join(', '));
      setDeviceEnabled(cfg.device.enabled);
      setKeyMasked(cfg.device.api_key_masked);
      setWebhookPath(cfg.device.webhook_path);
      setLoadFailed(false);
      setLoaded(true);
    }).catch(() => { setLoadFailed(true); setLoaded(true); });
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  const save = async () => {
    setSaving(true);
    try {
      await api.updateOfficeConfig({
        networks: networks.split('\n').map(s => s.trim()).filter(Boolean),
        lat: lat ? Number(lat) : null,
        lng: lng ? Number(lng) : null,
        radius_m: Number(radius) || 20,
        require_gps: requireGps,
        field_departments: fieldDepts.split(',').map(s => s.trim().toUpperCase()).filter(Boolean),
      });
      toast('Đã lưu cấu hình văn phòng', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Lưu thất bại', 'error');
    } finally { setSaving(false); }
  };

  const rotate = async () => {
    if (!await xacNhan('Tạo khóa mới sẽ VÔ HIỆU khóa cũ — máy chấm công đang nối phải cập nhật lại. Tiếp tục?')) return;
    try {
      const res = await api.rotateDeviceKey();
      setNewKey(res.api_key);
      setKeyMasked(`${res.api_key.slice(0, 6)}****${res.api_key.slice(-4)}`);
      setDeviceEnabled(true);
      toast('Đã tạo khóa — sao chép ngay, khóa chỉ hiện MỘT LẦN', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Tạo khóa thất bại', 'error');
    }
  };

  const inputStyle = { background: 'var(--surface-2)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' } as const;

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="clock" />Chấm công văn phòng</h2>
      <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>
        Nhân viên bấm Vào ca (web hoặc Telegram): hệ thống đối chiếu IP mạng công ty + GPS điện thoại với
        tọa độ văn phòng — trùng thì bảng công gắn nhãn <span style={{ color: 'var(--success)' }}>✓VP</span>. Bật «Bắt buộc GPS» thì
        <b> ngoài bán kính sẽ không vào ca được</b> (trừ bộ phận hiện trường và người dùng mạng văn phòng). Chưa lưu tọa độ = không chặn ai.
      </p>
      {!loaded ? <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Đang tải…</p> : loadFailed ? (
        <div className="text-sm flex items-center justify-between gap-2" style={{ color: 'var(--text-secondary)' }}>
          <span><LineIcon name="alert" size={16} className="inline-block align-[-2px] mr-1.5" />Chưa tải được cấu hình — không cho lưu để khỏi ghi đè nhầm.</span>
          <button onClick={loadConfig} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}>Tải lại</button>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-muted)' }}>IP mạng công ty (mỗi dòng 1 IP hoặc dải CIDR — hỏi nhà mạng/IT lấy IP tĩnh)</label>
            <textarea value={networks} onChange={e => setNetworks(e.target.value)} rows={2}
              placeholder={'113.161.72.10\n192.168.1.0/24'}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none font-mono" style={inputStyle} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-muted)' }}>Vĩ độ VP</label>
              <input value={lat} onChange={e => setLat(e.target.value)} placeholder="10.7769" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={inputStyle} />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-muted)' }}>Kinh độ VP</label>
              <input value={lng} onChange={e => setLng(e.target.value)} placeholder="106.7009" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={inputStyle} />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-muted)' }}>Bán kính (m)</label>
              <input value={radius} onChange={e => setRadius(e.target.value)} inputMode="numeric" placeholder="20" className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={inputStyle} />
            </div>
          </div>
          <button type="button"
            onClick={() => {
              if (!navigator.geolocation) { toast('Trình duyệt không hỗ trợ định vị', 'error'); return; }
              navigator.geolocation.getCurrentPosition(
                pos => {
                  setLat(pos.coords.latitude.toFixed(6));
                  setLng(pos.coords.longitude.toFixed(6));
                  toast(`Đã lấy vị trí (sai số ~${Math.round(pos.coords.accuracy)} m) — bấm Lưu để áp dụng`, 'success');
                },
                () => toast('Không lấy được vị trí — cho phép Vị trí cho trình duyệt rồi thử lại', 'error'),
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
              );
            }}
            className="text-xs px-3 py-1.5 rounded-lg"
            style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}>
            <LineIcon name="pin" size={16} className="inline-block align-[-2px] mr-1.5" />Lấy vị trí hiện tại làm tọa độ VP (đứng tại văn phòng rồi bấm)
          </button>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={requireGps} onChange={e => setRequireGps(e.target.checked)} />
            Bắt buộc GPS — ngoài bán kính không vào ca được
          </label>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-muted)' }}>Bộ phận hiện trường — được vào ca ở bất kỳ đâu (mã bộ phận, cách nhau dấu phẩy)</label>
            <input value={fieldDepts} onChange={e => setFieldDepts(e.target.value)} placeholder="OPS, PM" className="w-full px-3 py-2 rounded-lg text-sm outline-none font-mono" style={inputStyle} />
          </div>
          <button onClick={() => void save()} disabled={saving}
            className="w-full py-2.5 rounded-xl text-sm font-semibold min-h-[44px]"
            style={{ background: 'rgba(201,169,110,0.12)', color: 'var(--gold-500)', border: '1px solid rgba(201,169,110,0.3)' }}>
            {saving ? 'Đang lưu…' : 'Lưu cấu hình văn phòng'}
          </button>

          <div className="pt-3 mt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-sm font-semibold mb-1">API máy chấm công · <span className={`inline-block w-2 h-2 rounded-full align-middle ${deviceEnabled ? 'bg-emerald-500' : 'bg-gray-400'}`} /> {deviceEnabled ? 'đang bật' : 'chưa bật'}</p>
            <p className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
              Máy chấm công (hoặc phần mềm trung gian) bắn từng lượt quẹt về hệ thống — nhiều lượt/ngày
              tự gộp: sớm nhất = vào ca, muộn nhất = tan ca.
            </p>
            <div className="text-xs font-mono px-3 py-2 rounded-lg mb-2 break-all" style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
              POST {webhookPath}<br />
              Header: X-Device-Key: {newKey || keyMasked || '(bấm «Tạo khóa» bên dưới)'}<br />
              {'Body: {"email": "nv@jamahome.vn", "event_time": "2026-09-09T08:00:00", "direction": "in|out|auto"}'}
            </div>
            {newKey && (
              <div className="flex items-center gap-2 mb-2">
                <button onClick={() => { navigator.clipboard.writeText(newKey); toast('Đã sao chép khóa', 'success'); }}
                  className="text-xs px-3 py-1.5 rounded-lg font-semibold" style={{ background: '#C9A96E', color: '#1a1a1a' }}><LineIcon name="clipboard" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />Sao chép khóa</button>
                <span className="text-[10px]" style={{ color: '#F87171' }}>Khóa chỉ hiện một lần — rời trang là mất!</span>
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={() => void rotate()} className="flex-1 py-2 rounded-lg text-xs font-semibold min-h-[36px]"
                style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}>
                <LineIcon name="key" size={16} className="inline-block align-[-2px] mr-1.5" />{keyMasked ? 'Tạo khóa mới (vô hiệu khóa cũ)' : 'Tạo khóa'}
              </button>
              {keyMasked && (
                <button onClick={() => void api.toggleDevice(!deviceEnabled).then(r => { setDeviceEnabled(r.enabled); toast(r.enabled ? 'Đã bật API máy chấm công' : 'Đã tắt API máy chấm công', 'success'); })}
                  className="py-2 px-3 rounded-lg text-xs font-semibold min-h-[36px]"
                  style={{ background: 'var(--surface-2)', color: deviceEnabled ? '#F87171' : '#34d399', border: '1px solid var(--border-subtle)' }}>
                  {deviceEnabled ? 'Tắt' : 'Bật'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


function BackupSection() {
  const [data, setData] = useState<BackupSettingsResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  // Kiểu thông báo để tô màu đúng theme: xanh thành công / đỏ lỗi / mặc định đang chạy
  const [msgType, setMsgType] = useState<'info' | 'success' | 'error'>('info');
  const [form, setForm] = useState({
    enabled: true,
    hour: 5,
    retention_days: 30,
    telegram_chat_id: '',
  });

  const load = useCallback(() => {
    api.getBackupSettings().then(s => {
      setData(s);
      setForm({
        enabled: s.enabled,
        hour: s.hour,
        retention_days: s.retention_days,
        telegram_chat_id: s.telegram_chat_id || '',
      });
    }).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = useCallback(async () => {
    setSaving(true);
    setMessage('');
    try {
      const updated = await api.updateBackupSettings({
        enabled: form.enabled,
        hour: form.hour,
        retention_days: form.retention_days,
        telegram_chat_id: form.telegram_chat_id.trim(),
      });
      setData(updated);
      setForm({
        enabled: updated.enabled,
        hour: updated.hour,
        retention_days: updated.retention_days,
        telegram_chat_id: updated.telegram_chat_id || '',
      });
      setMessage('✅ Đã lưu cài đặt sao lưu');
      setMsgType('success');
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi lưu cài đặt'}`);
      setMsgType('error');
    } finally {
      setSaving(false);
    }
  }, [form]);

  const backupNow = useCallback(async () => {
    setRunning(true);
    setMessage('⏳ Đang sao lưu...');
    setMsgType('info');
    try {
      const res = await api.runBackupNow();
      if (res.status === 'success') {
        setMessage(`✅ Đã sao lưu ${res.file_name} (${res.size_mb} MB)${res.sent_telegram ? ' — đã gửi vào nhóm Telegram' : ''}`);
        setMsgType('success');
        load(); // cập nhật khối trạng thái "gần nhất"
      } else {
        setMessage(`❌ ${res.reason}`);
        setMsgType('error');
      }
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi sao lưu'}`);
      setMsgType('error');
    } finally {
      setRunning(false);
    }
  }, [load]);

  if (!data) return null;

  const toggle = (checked: boolean, onChange: (v: boolean) => void) => (
    <button
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${checked ? 'bg-[var(--gold-500)]' : 'bg-white/15'}`}
      aria-checked={checked}
      role="switch"
    >
      <span className={`absolute left-0.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );

  // Màu chữ thông báo hành động (lưu / sao lưu ngay)
  const msgColor = msgType === 'success' ? 'var(--success)' : msgType === 'error' ? 'var(--danger)' : 'var(--text-secondary)';

  // Định dạng thời gian giờ VN dạng "dd/MM HH:mm" từ chuỗi ISO
  const fmtVN = (iso: string | null) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      const day = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });
      const time = d.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });
      return `${day} ${time}`;
    } catch { return iso; }
  };

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="save" />Sao lưu dữ liệu tự động</h2>
      <p className="text-xs text-[var(--text-muted)] mb-4">
        Sao lưu toàn bộ database mỗi sáng và gửi file vào nhóm Telegram. Bản local cũ hơn số ngày lưu trữ sẽ tự xóa.
      </p>

      <div className="space-y-4">
        {/* Trạng thái lần sao lưu gần nhất — màu theo kết quả thật */}
        {data.last_status === 'never' ? (
          <div className="rounded-lg p-3 text-sm border border-white/10 bg-white/5 text-[var(--text-muted)]">
            Sao lưu gần nhất: Chưa từng chạy
          </div>
        ) : (
          <div
            className="rounded-lg p-3 text-sm border"
            style={{
              color: data.last_status === 'success' ? 'var(--success)' : 'var(--danger)',
              borderColor: data.last_status === 'success' ? 'var(--success)' : 'var(--danger)',
              background: data.last_status === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)',
            }}
          >
            Sao lưu gần nhất: {fmtVN(data.last_run_at)} — {data.last_status === 'success'
              ? `Thành công${data.last_size_mb != null ? ` (${data.last_size_mb} MB)` : ''}`
              : `${data.last_detail || 'Thất bại'}`}
          </div>
        )}

        {/* Bật/tắt sao lưu hằng ngày + chọn giờ */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Sao lưu hàng ngày</p>
            <p className="text-xs text-[var(--text-muted)]">Chạy tự động mỗi ngày vào giờ đã chọn</p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="text-sm text-[var(--text-secondary)]">lúc</span>
            <select
              value={form.hour}
              onChange={e => setForm(f => ({ ...f, hour: parseInt(e.target.value, 10) }))}
              className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[var(--gold-500)]"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>
              ))}
            </select>
            <span className="text-sm text-[var(--text-secondary)]">giờ VN</span>
            {toggle(form.enabled, v => setForm(f => ({ ...f, enabled: v })))}
          </div>
        </div>

        {/* Số ngày giữ bản local */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Thời gian giữ bản local</p>
            <p className="text-xs text-[var(--text-muted)]">Bản backup cũ hơn sẽ tự xóa khỏi máy chủ (1–180 ngày)</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <input
              type="number" min={1} max={180} value={form.retention_days}
              onChange={e => setForm(f => ({ ...f, retention_days: Math.max(1, Math.min(180, parseInt(e.target.value, 10) || 1)) }))}
              className="w-20 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-sm text-right focus:outline-none focus:border-[var(--gold-500)]"
            />
            <span className="text-sm text-[var(--text-secondary)]">ngày</span>
          </div>
        </div>

        {/* Nhóm Telegram nhận file backup */}
        <div className="pt-3 border-t border-white/5">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div>
              <p className="text-sm flex items-center gap-2"><LineIcon name="send" />Chat ID nhóm Telegram nhận backup</p>
              <p className="text-xs text-[var(--text-muted)]">
                {data.telegram_configured
                  ? 'Đã cấu hình — file backup sẽ được gửi vào nhóm này sau mỗi lần sao lưu'
                  : 'Chưa cấu hình — backup chỉ lưu local, chưa gửi Telegram'}
              </p>
            </div>
          </div>
          <input
            type="text"
            value={form.telegram_chat_id}
            onChange={e => setForm(f => ({ ...f, telegram_chat_id: e.target.value.trim() }))}
            placeholder="-1001234567890 (gõ /id trong nhóm để lấy)"
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm font-mono focus:outline-none focus:border-[var(--gold-500)]"
          />
          <p className="text-xs text-[var(--text-muted)] mt-2">
            Tạo nhóm Telegram riêng tư, thêm bot làm admin, gõ <code className="px-1 rounded bg-white/10">/id</code> để lấy Chat ID. File backup chứa toàn bộ dữ liệu — chỉ thêm người thật sự cần vào nhóm.
          </p>
        </div>

        {/* Nút hành động */}
        <div className="flex items-center gap-2 pt-2 border-t border-white/5 flex-wrap">
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
          </button>
          <button
            onClick={backupNow}
            disabled={running}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10 disabled:opacity-50"
          >
            {running ? <><LineIcon name="hourglass" size={16} className="inline-block align-[-2px] mr-1.5" />Đang sao lưu...</> : <><LineIcon name="save" size={16} className="inline-block align-[-2px] mr-1.5" />Sao lưu ngay</>}
          </button>
          {message && <span className="text-xs" style={{ color: msgColor }}><TrangThai text={message} /></span>}
        </div>
      </div>
    </div>
  );
}

// Nhận nhà cung cấp từ tiền tố khoá — dán nhầm nhà thì backend bỏ qua model đó
function nccKhoa(masked: string): string | null {
  if (masked.startsWith('gsk_')) return 'Groq';
  if (masked.startsWith('sk-ant-')) return 'Claude (Anthropic)';
  if (masked.startsWith('sk-or-')) return 'OpenRouter';
  if (masked.startsWith('AIza')) return 'Gemini';
  if (masked.startsWith('sk-')) return 'OpenAI';
  return null;
}
function nccModel(model: string): string | null {
  if (model.startsWith('groq/')) return 'Groq';
  if (model.startsWith('anthropic/') || model.startsWith('claude-')) return 'Claude (Anthropic)';
  if (model.startsWith('openrouter/')) return 'OpenRouter';
  if (model.startsWith('gemini/')) return 'Gemini';
  if (model.startsWith('openai/') || model.startsWith('gpt-')) return 'OpenAI';
  return null;
}
function lechKhoa(model: string, masked: string): boolean {
  if (!model || !masked || model.startsWith('ollama')) return false;
  const k = nccKhoa(masked), m = nccModel(model);
  if (!m) return k === 'Groq' || k === 'Claude (Anthropic)';
  return k !== m;
}
type Preset = { label: string; model: string; tra_phi?: boolean };
function PresetOptions({ presets }: { presets: Preset[] }) {
  const free = presets.filter(p => !p.tra_phi), paid = presets.filter(p => p.tra_phi);
  return (
    <>
      <optgroup label="Miễn phí / dùng thử">
        {free.map(p => <option key={p.model} value={p.model}>{p.label}</option>)}
      </optgroup>
      {paid.length > 0 && (
        <optgroup label="Trả phí theo lượt — cần API key riêng">
          {paid.map(p => <option key={p.model} value={p.model}>{p.label}</option>)}
        </optgroup>
      )}
    </>
  );
}

function AISettingsSection() {
  const [data, setData] = useState<AISettingsResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    llm_model: '',
    llm_api_key: '',
  });
  // Chuỗi dự phòng: thử lần lượt từ trên xuống. api_key trống = giữ khoá đã lưu
  const [duPhong, setDuPhong] = useState<{ model: string; api_key: string; masked: string }[]>([]);

  useEffect(() => {
    api.getAISettings().then(s => {
      setData(s);
      setForm(f => ({
        ...f,
        llm_model: s.llm_model,
      }));
      setDuPhong((s.fallbacks ?? (s.llm_fallback_model ? [{ model: s.llm_fallback_model, api_key_masked: s.llm_fallback_api_key_masked, api_key_set: s.llm_fallback_api_key_set }] : []))
        .map(x => ({ model: x.model, api_key: '', masked: x.api_key_masked })));
    }).catch(() => {
      // Fallback: vẫn hiện form để admin cấu hình (trước đây return null làm section biến mất)
      setData({
        llm_model: '', llm_api_key_masked: '', llm_api_key_set: false,
        llm_fallback_model: '', llm_fallback_api_key_masked: '', llm_fallback_api_key_set: false,
        presets: [
          { label: 'Groq — GPT-OSS 120B (free)', model: 'groq/openai/gpt-oss-120b' },
          { label: 'OpenCode — DeepSeek V4.1 Flash (free có thời hạn)', model: 'opencode/deepseek-v4.1-flash-free' },
          { label: 'Ollama local', model: 'ollama/llama3.2' },
        ],
      });
    });
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setMessage('');
    try {
      const payload: Parameters<typeof api.updateAISettings>[0] = {
        llm_model: form.llm_model,
        fallbacks: duPhong.filter(x => x.model.trim()).map(x => ({ model: x.model.trim(), api_key: x.api_key })),
      };
      // Chỉ gửi key khi người dùng nhập mới (tránh ghi đè bằng chuỗi rỗng)
      if (form.llm_api_key) payload.llm_api_key = form.llm_api_key;

      const updated = await api.updateAISettings(payload);
      setData(updated);
      setForm(f => ({ ...f, llm_api_key: '' }));
      setDuPhong((updated.fallbacks ?? []).map(x => ({ model: x.model, api_key: '', masked: x.api_key_masked })));
      setMessage('✅ Đã lưu — áp dụng ngay cho toàn bộ AI agents & bot Telegram');
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi lưu cài đặt'}`);
    } finally {
      setSaving(false);
    }
  }, [form, duPhong]);

  // Test chạy trên cấu hình ĐÃ LƯU ở server — sửa mà chưa bấm Lưu thì nhắc, kẻo tưởng đang thử bản mới
  const chuaLuu = !!data && (
    !!form.llm_api_key || form.llm_model !== data.llm_model || duPhong.some(x => x.api_key) ||
    duPhong.filter(x => x.model.trim()).map(x => x.model.trim()).join('|') !==
      (data.fallbacks ?? []).map(x => x.model).join('|'));

  const test = useCallback(async () => {
    setTesting(true);
    setMessage('⏳ Đang test kết nối AI...');
    const nhac = chuaLuu ? 'Bạn có thay đổi CHƯA LƯU — kết quả dưới đây là của cấu hình đã lưu. Bấm «Lưu cấu hình AI» rồi test lại.\n' : '';
    try {
      const res = await api.testAIConnection();
      if (res.ket_qua?.length) {
        setMessage(nhac + res.ket_qua.map((x, i) =>
          `${i === 0 ? 'Chính' : `Dự phòng ${i}`} · ${x.model} (${x.key_masked || 'không khoá'}): ` +
          (x.status === 'ok' ? `OK — "${x.reply || '…'}"` : `LỖI — ${x.detail}`)).join('\n'));
      } else if (res.status === 'ok') {
        setMessage(`${nhac}✅ Model "${res.model}" phản hồi: "${res.reply}"`);
      } else {
        setMessage(`${nhac}❌ Lỗi kết nối: ${res.detail}`);
      }
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi test'}`);
    } finally {
      setTesting(false);
    }
  }, [chuaLuu]);

  if (!data) return null;

  const inputCls = 'w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[var(--gold-500)]';

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="brain" />Cấu hình AI Model (toàn hệ thống)</h2>
      <p className="text-xs text-[var(--text-muted)] mb-1">
        Khóa Groq lấy ở console.groq.com/keys; khóa OpenCode (DeepSeek) lấy ở opencode.ai/auth → API Keys.
      </p>
      <p className="text-xs text-[var(--text-muted)] mb-4">
        Áp dụng cho 5 AI agents và toàn bộ bot Telegram của mọi role. Model chính lỗi/hết quota → tự chuyển sang model dự phòng → hết thì dùng rule-based.
      </p>

      <div className="space-y-4">
        <div>
          <label className="text-sm block mb-1">Model chính (khuyến nghị chọn model free)</label>
          <select
            value={data.presets.some(p => p.model === form.llm_model) ? form.llm_model : '_custom'}
            onChange={e => {
              if (e.target.value !== '_custom') setForm(f => ({ ...f, llm_model: e.target.value }));
            }}
            className={inputCls}
          >
            <PresetOptions presets={data.presets} />
            <option value="_custom">Tùy chỉnh (nhập bên dưới)</option>
          </select>
          <input
            type="text"
            value={form.llm_model}
            onChange={e => setForm(f => ({ ...f, llm_model: e.target.value }))}
            placeholder="vd: groq/openai/gpt-oss-120b"
            className={`${inputCls} mt-2 font-mono text-xs`}
          />
        </div>

        <div>
          <label className="text-sm block mb-1">
            API Key chính {data.llm_api_key_set && <span className="text-xs text-[var(--text-muted)]">(hiện tại: {data.llm_api_key_masked})</span>}
          </label>
          <input
            type="password"
            value={form.llm_api_key}
            onChange={e => setForm(f => ({ ...f, llm_api_key: e.target.value }))}
            placeholder={data.llm_api_key_set ? 'Nhập key mới để thay đổi' : 'Dán API key (Groq gsk_ / OpenAI sk- / Claude sk-ant- ...)'}
            className={inputCls}
          />
        </div>

        {lechKhoa(form.llm_model, data.llm_api_key_masked) && (
          <p className="text-xs" style={{ color: 'var(--danger, #f87171)' }}>
            Khoá chính là khoá {nccKhoa(data.llm_api_key_masked) ?? 'không rõ nhà'} nhưng model chính thuộc {nccModel(form.llm_model) ?? 'nhà khác'} — dán khoá đúng nhà cung cấp, nếu không model chính sẽ bị bỏ qua.
          </p>
        )}
        <p className="text-xs text-[var(--text-muted)]">
          ChatGPT Plus/Pro và Claude Pro/Max là gói chat, không cắm vào app được. Muốn dùng GPT hoặc Claude cần API key trả theo lượt: OpenAI tạo ở platform.openai.com/api-keys, Claude tạo ở console.anthropic.com. Ảnh CCCD chỉ gửi tới Groq, OpenAI, Claude, Gemini.
        </p>

        <div>
          <label className="text-sm block mb-1">Chuỗi model dự phòng — thử lần lượt từ trên xuống</label>
          <div className="space-y-2">
            {duPhong.map((x, i) => (
              <div key={i} className="rounded-xl border border-white/10 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-muted)] w-5">{i + 1}.</span>
                  <select
                    value={data.presets.some(p => p.model === x.model) ? x.model : '_custom'}
                    onChange={e => { const v = e.target.value; if (v !== '_custom') setDuPhong(d => d.map((y, j) => j === i ? { ...y, model: v } : y)); }}
                    className={inputCls}
                  >
                    <PresetOptions presets={data.presets} />
                    <option value="_custom">Tùy chỉnh (nhập bên dưới)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setDuPhong(d => d.filter((_, j) => j !== i))}
                    className="shrink-0 p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10"
                    aria-label="Xoá dự phòng"
                  ><LineIcon name="xCircle" size={16} /></button>
                </div>
                <input
                  type="text"
                  value={x.model}
                  onChange={e => { const v = e.target.value; setDuPhong(d => d.map((y, j) => j === i ? { ...y, model: v } : y)); }}
                  placeholder="vd: opencode/deepseek-v4.1-flash"
                  className={`${inputCls} font-mono text-xs`}
                />
                <input
                  type="password"
                  value={x.api_key}
                  onChange={e => { const v = e.target.value; setDuPhong(d => d.map((y, j) => j === i ? { ...y, api_key: v } : y)); }}
                  placeholder={x.masked ? `Đã lưu ${x.masked} — nhập để thay` : 'Khoá API (trống = mượn khoá cùng nhà cung cấp)'}
                  className={inputCls}
                />
              </div>
            ))}
          </div>
          {duPhong.length < (data.max_fallbacks ?? 5) && (
            <button
              type="button"
              onClick={() => setDuPhong(d => [...d, { model: data.presets.find(p => !d.some(y => y.model === p.model) && p.model !== form.llm_model)?.model ?? '', api_key: '', masked: '' }])}
              className="mt-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10"
            ><LineIcon name="plus" size={16} className="inline-block align-[-2px] mr-1.5" />Thêm model dự phòng</button>
          )}
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-white/5 flex-wrap">
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu cấu hình AI'}
          </button>
          <button
            onClick={test}
            disabled={testing}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10 disabled:opacity-50"
          >
            <LineIcon name="zap" size={16} className="inline-block align-[-2px] mr-1.5" />Test kết nối
          </button>
        </div>
        {message && <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line"><TrangThai text={message} /></p>}
      </div>
    </div>
  );
}

/** Kho ảnh công trình (23/10/2026): nhóm Telegram lưu ảnh + bản sao Drive. */
function KhoAnhSection({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [st, setSt] = useState<MediaStatus | null>(null);
  const [msg, setMsg] = useState('');

  const loadStatus = useCallback(() => {
    api.getMediaStatus().then(setSt).catch(() => {});
  }, []);
  useEffect(() => { loadStatus(); }, [loadStatus]);

  const thu = async () => {
    setMsg('⏳ Đang gửi ảnh thử…');
    try {
      await api.testMedia();
      setMsg('✅ Đã gửi 1 ảnh thử vào nhóm Kho ảnh — mở Telegram để xem');
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : 'Lỗi'}`);
    }
  };
  const thuLaiDrive = async () => {
    try {
      const r = await api.retryMediaMirror();
      setMsg(`✅ Đã xếp lại ${r.requeued} ảnh lỗi — worker sẽ sao lại trong ≤5 phút`);
      loadStatus();
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : 'Lỗi'}`);
    }
  };

  return (
    <div className="pt-3 border-t border-white/5 space-y-2">
      <div>
        <p className="text-sm"><LineIcon name="camera" size={16} className="inline-block align-[-2px] mr-1.5" />Nhóm Telegram Kho ảnh công trình</p>
        <p className="text-xs text-[var(--text-muted)]">
          Supergroup «JAMA Công trình» bật Chủ đề (Topics), bot là quản trị viên có quyền quản lý chủ đề.
          Mỗi dự án 1 chủ đề, bot tự tạo. Lưu cài đặt rồi bấm «Thử gửi 1 ảnh».
        </p>
      </div>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value.trim())}
        placeholder="Chat ID nhóm Kho ảnh, vd: -1001234567890"
        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm font-mono focus:outline-none focus:border-[var(--gold-500)]"
      />
      {st && (
        <div className="text-xs text-[var(--text-muted)] space-y-0.5">
          <p>
            Kho ảnh: {st.storage_chat_configured ? <><LineIcon name="check" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />đã gắn nhóm</> : <><LineIcon name="alert" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />chưa gắn nhóm — tải ảnh sẽ báo lỗi</>} · {st.total} ảnh
          </p>
          <p>
            Bản sao Google Drive: {st.drive_configured
              ? <><LineIcon name="check" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />bật · đã sao {st.done}, chờ {st.pending}, lỗi {st.error}</>
              : <><LineIcon name="pause" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />chưa cấu hình (ảnh vẫn lưu ở Telegram)</>}
          </p>
          {st.last_error && <p className="text-red-400 break-all">Lỗi gần nhất: {st.last_error}</p>}
        </div>
      )}
      <div className="flex gap-2 flex-wrap">
        <button onClick={thu} className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs hover:bg-white/10">
          <LineIcon name="sparkle" size={16} className="inline-block align-[-2px] mr-1.5" />Thử gửi 1 ảnh
        </button>
        {st && st.error > 0 && (
          <button onClick={thuLaiDrive} className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs hover:bg-white/10">
            <LineIcon name="refresh" size={16} className="inline-block align-[-2px] mr-1.5" />Sao lại ảnh lỗi sang Drive
          </button>
        )}
      </div>
      {msg && <p className="text-xs"><TrangThai text={msg} /></p>}
    </div>
  );
}

function AutomationSection() {
  const [settings, setSettings] = useState<AutomationSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    followup_reminder_days: 3,
    lead_recall_days: 7,
    lead_recall_enabled: true,
    payment_reminder_days: 3,
    bod_report_enabled: true,
    bod_report_hour: 8,
    telegram_group_chat_id: '',
    storage_telegram_chat_id: '',
    group_briefing_enabled: true,
    zalo_digest_enabled: true,
    zalo_digest_hour: 17,
    zalo_unanswered_hours: 2,
  });

  useEffect(() => {
    api.getAutomationSettings().then(s => {
      setSettings(s);
      setForm({
        followup_reminder_days: parseInt(s.followup_reminder_days, 10) || 3,
        lead_recall_days: parseInt(s.lead_recall_days, 10) || 7,
        lead_recall_enabled: s.lead_recall_enabled === 'true',
        payment_reminder_days: parseInt(s.payment_reminder_days, 10) || 3,
        bod_report_enabled: s.bod_report_enabled === 'true',
        bod_report_hour: parseInt(s.bod_report_hour, 10) || 8,
        telegram_group_chat_id: s.telegram_group_chat_id || '',
        storage_telegram_chat_id: s.storage_telegram_chat_id || '',
        group_briefing_enabled: s.group_briefing_enabled !== 'false',
        zalo_digest_enabled: s.zalo_digest_enabled !== 'false',
        zalo_digest_hour: parseInt(s.zalo_digest_hour || '', 10) || 17,
        zalo_unanswered_hours: parseInt(s.zalo_unanswered_hours || '', 10) || 2,
      });
    }).catch(() => {});
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setMessage('');
    try {
      await api.updateAutomationSettings(form);
      setMessage('✅ Đã lưu cài đặt');
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi lưu cài đặt'}`);
    } finally {
      setSaving(false);
    }
  }, [form]);

  const runNow = useCallback(async () => {
    setMessage('⏳ Đang chạy automation...');
    try {
      await api.runAutomation('all');
      setMessage('✅ Đã chạy automation (nhắc CSKH, thu hồi lead, nhắc thanh toán)');
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi'}`);
    }
  }, []);

  const sendReport = useCallback(async () => {
    setMessage('⏳ Đang gửi báo cáo...');
    try {
      await api.sendBodReport('daily');
      setMessage('✅ Đã gửi báo cáo ngày cho BOD');
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi'}`);
    }
  }, []);

  const sendGroupBriefing = useCallback(async () => {
    setMessage('⏳ Đang gửi briefing vào nhóm...');
    try {
      const res = await api.sendGroupBriefing();
      if (res.status === 'completed') setMessage('✅ Đã gửi briefing vào nhóm Telegram');
      else setMessage(`⚠️ Không gửi được: ${res.reason || res.status} — kiểm tra Chat ID nhóm & bot đã vào nhóm chưa`);
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi'}`);
    }
  }, []);

  if (!settings) return null;

  const numInput = (value: number, onChange: (v: number) => void, min: number, max: number) => (
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={e => onChange(Math.max(min, Math.min(max, parseInt(e.target.value, 10) || min)))}
      className="w-16 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-sm text-right focus:outline-none focus:border-[var(--gold-500)]"
    />
  );

  const toggle = (checked: boolean, onChange: (v: boolean) => void) => (
    <button
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${checked ? 'bg-[var(--gold-500)]' : 'bg-white/15'}`}
      aria-checked={checked}
      role="switch"
    >
      <span className={`absolute left-0.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="zap" />Tự động hóa CSKH &amp; Báo cáo</h2>
      <p className="text-xs text-[var(--text-muted)] mb-4">
        Hệ thống tự động nhắc chăm sóc khách hàng, thu hồi lead quá hạn và gửi báo cáo BOD hàng ngày.
      </p>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Nhắc chăm sóc KH sau</p>
            <p className="text-xs text-[var(--text-muted)]">Gửi nhắc nhở khi lead chưa được liên hệ</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {numInput(form.followup_reminder_days, v => setForm(f => ({ ...f, followup_reminder_days: v })), 1, 90)}
            <div className="w-32 flex items-center justify-between">
              <span className="text-sm text-[var(--text-secondary)]">ngày</span>
              <span className="w-11 flex-shrink-0" />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Thu hồi lead quá hạn</p>
            <p className="text-xs text-[var(--text-muted)]">Tự động chuyển lead cho sale khác khi quá hạn chăm sóc</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {numInput(form.lead_recall_days, v => setForm(f => ({ ...f, lead_recall_days: v })), 1, 90)}
            <div className="w-32 flex items-center justify-between">
              <span className="text-sm text-[var(--text-secondary)]">ngày</span>
              {toggle(form.lead_recall_enabled, v => setForm(f => ({ ...f, lead_recall_enabled: v })))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Nhắc thanh toán hợp đồng</p>
            <p className="text-xs text-[var(--text-muted)]">Nhắc kế toán các đợt thanh toán còn đang chờ</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {numInput(form.payment_reminder_days, v => setForm(f => ({ ...f, payment_reminder_days: v })), 1, 90)}
            <div className="w-32 flex items-center justify-between">
              <span className="text-sm text-[var(--text-secondary)]">ngày sau ký</span>
              <span className="w-11 flex-shrink-0" />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Báo cáo BOD tự động</p>
            <p className="text-xs text-[var(--text-muted)]">Gửi hàng ngày · thứ Hai (tuần) · mùng 1 (tháng) qua Telegram</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {numInput(form.bod_report_hour, v => setForm(f => ({ ...f, bod_report_hour: v })), 0, 23)}
            <div className="w-32 flex items-center justify-between">
              <span className="text-sm text-[var(--text-secondary)]">giờ</span>
              {toggle(form.bod_report_enabled, v => setForm(f => ({ ...f, bod_report_enabled: v })))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Trợ lý Zalo — tóm tắt cuối ngày</p>
            <p className="text-xs text-[var(--text-muted)]">Gửi Telegram: BGĐ nhận mọi nhóm, trưởng phòng nhận nhóm phòng mình</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {numInput(form.zalo_digest_hour, v => setForm(f => ({ ...f, zalo_digest_hour: v })), 0, 23)}
            <div className="w-32 flex items-center justify-between">
              <span className="text-sm text-[var(--text-secondary)]">giờ</span>
              {toggle(form.zalo_digest_enabled, v => setForm(f => ({ ...f, zalo_digest_enabled: v })))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Trợ lý Zalo — báo «khách chờ»</p>
            <p className="text-xs text-[var(--text-muted)]">Nhóm khách: tin cuối là của khách mà chưa ai trả lời sau số giờ này → báo gấp</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {numInput(form.zalo_unanswered_hours, v => setForm(f => ({ ...f, zalo_unanswered_hours: v })), 1, 48)}
            <span className="w-32 text-sm text-[var(--text-secondary)]">giờ</span>
          </div>
        </div>

        <div className="pt-3 border-t border-white/5">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div>
              <p className="text-sm"><LineIcon name="megaphone" size={16} className="inline-block align-[-2px] mr-1.5" />Nhóm Telegram công ty</p>
              <p className="text-xs text-[var(--text-muted)]">
                Bot gửi briefing công việc hàng ngày vào nhóm (không kèm số liệu tài chính)
              </p>
            </div>
            {toggle(form.group_briefing_enabled, v => setForm(f => ({ ...f, group_briefing_enabled: v })))}
          </div>
          <input
            type="text"
            value={form.telegram_group_chat_id}
            onChange={e => setForm(f => ({ ...f, telegram_group_chat_id: e.target.value.trim() }))}
            placeholder="Chat ID nhóm, vd: -1001234567890 (gõ /id trong nhóm để lấy)"
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm font-mono focus:outline-none focus:border-[var(--gold-500)]"
          />
        </div>

        <KhoAnhSection
          value={form.storage_telegram_chat_id}
          onChange={v => setForm(f => ({ ...f, storage_telegram_chat_id: v }))}
        />

        <div className="flex items-center gap-2 pt-2 border-t border-white/5 flex-wrap">
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
          </button>
          <button
            onClick={runNow}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10"
          >
            <LineIcon name="play" size={16} className="inline-block align-[-2px] mr-1.5" />Chạy ngay
          </button>
          <button
            onClick={sendReport}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10"
          >
            <LineIcon name="chart" size={16} className="inline-block align-[-2px] mr-1.5" />Gửi báo cáo ngày
          </button>
          <button
            onClick={sendGroupBriefing}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10"
          >
            <LineIcon name="megaphone" size={16} className="inline-block align-[-2px] mr-1.5" />Gửi briefing nhóm
          </button>
          {message && <span className="text-xs text-[var(--text-secondary)]"><TrangThai text={message} /></span>}
        </div>
      </div>
    </div>
  );
}

// ── SLA đầu việc dự án (13/10/2026) ─────────────────────────────────────────
// Số ngày chuẩn để hoàn thành từng đầu việc, tính từ lúc việc bắt đầu chạy
// (có người nhận hoặc chuyển «Đang làm»). Trễ hơn → nhắc người làm, trễ quá
// số ngày leo thang → nhắc thêm trưởng phòng & PM dự án.
const SLA_PHONG_LABELS: Record<string, string> = {
  design: 'Thiết kế',
  quotation: 'Báo giá',
  procurement: 'Thu mua',
  construction: 'Thi công',
  accounting: 'Kế toán',
  sales: 'Kinh doanh',
};

function TaskSlaSection() {
  const [cfg, setCfg] = useState<TaskSlaConfig | null>(null);
  const [dauViec, setDauViec] = useState<Record<string, number>>({});
  const [phongBan, setPhongBan] = useState<Record<string, number>>({});
  const [leoThang, setLeoThang] = useState(2);
  const [bat, setBat] = useState(true);
  const [moRong, setMoRong] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.getTaskSla().then(c => {
      setCfg(c);
      setDauViec({ ...c.dau_viec });
      setPhongBan({ ...c.phong_ban });
      setLeoThang(c.leo_thang_ngay);
      setBat(c.bat);
    }).catch(() => {});
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setMessage('');
    try {
      const c = await api.updateTaskSla({
        dau_viec: dauViec, phong_ban: phongBan, leo_thang_ngay: leoThang, bat,
      });
      setCfg(prev => prev ? { ...prev, ...c } : prev);
      setMessage('✅ Đã lưu chuẩn SLA');
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi lưu SLA'}`);
    } finally {
      setSaving(false);
    }
  }, [dauViec, phongBan, leoThang, bat]);

  const chayNgay = useCallback(async () => {
    setMessage('⏳ Đang quét đầu việc trễ hạn...');
    try {
      const r = await api.runTaskAlerts();
      setMessage(`✅ Đã nhắc: ${r.task_overdue} việc quá hạn · ${r.task_sla_breach} việc vượt SLA`);
    } catch (e) {
      setMessage(`❌ ${e instanceof Error ? e.message : 'Lỗi'}`);
    }
  }, []);

  if (!cfg) return null;

  const oNgay = (value: number, onChange: (v: number) => void, max = 180) => (
    <input
      type="number"
      min={1}
      max={max}
      value={value}
      onChange={e => onChange(Math.max(1, Math.min(max, parseInt(e.target.value, 10) || 1)))}
      className="w-14 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-sm text-right focus:outline-none focus:border-[var(--gold-500)]"
    />
  );

  return (
    <div className="glass-card p-6">
      <h2 className="text-lg font-semibold mb-1 flex items-center gap-2"><LineIcon name="clock" />Chuẩn thời gian đầu việc (SLA)</h2>
      <p className="text-xs text-[var(--text-muted)] mb-4">
        Số ngày chuẩn để làm xong một đầu việc, tính từ khi việc bắt đầu chạy. Trễ hơn chuẩn, hệ thống
        nhắc người đảm nhận trong app + Telegram; trễ thêm {leoThang} ngày thì nhắc cả trưởng phòng và PM dự án.
      </p>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Bật nhắc vượt SLA</p>
            <p className="text-xs text-[var(--text-muted)]">Tắt thì chỉ còn nhắc «quá hạn chốt» theo hạn thoả thuận</p>
          </div>
          <button
            onClick={() => setBat(!bat)}
            className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${bat ? 'bg-[var(--gold-500)]' : 'bg-white/15'}`}
            aria-checked={bat}
            role="switch"
          >
            <span className={`absolute left-0.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${bat ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm">Leo thang lên trưởng phòng sau</p>
            <p className="text-xs text-[var(--text-muted)]">Trễ bao nhiêu ngày thì trưởng phòng &amp; PM dự án cũng nhận thông báo</p>
          </div>
          {oNgay(leoThang, setLeoThang, 30)}
        </div>

        <div className="pt-3 border-t border-white/5">
          <p className="text-sm mb-2">Theo phòng (dùng cho đầu việc tự đặt tên)</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.keys(cfg.mac_dinh_phong_ban).map(k => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-secondary)]">{SLA_PHONG_LABELS[k] || k}</span>
                {oNgay(phongBan[k] ?? cfg.mac_dinh_phong_ban[k], v => setPhongBan(p => ({ ...p, [k]: v })))}
              </div>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-white/5">
          <button
            onClick={() => setMoRong(!moRong)}
            className="text-sm flex items-center gap-2 hover:text-[var(--gold-500)]"
          >
            {moRong ? '▾' : '▸'} Từng đầu việc mẫu ({Object.keys(cfg.mac_dinh_dau_viec).length} việc)
          </button>
          {moRong && (
            <div className="mt-2 space-y-1.5 max-h-72 overflow-y-auto pr-1">
              {Object.keys(cfg.mac_dinh_dau_viec).map(ten => {
                const ngay = dauViec[ten] ?? cfg.mac_dinh_dau_viec[ten];
                const khacMacDinh = ngay !== cfg.mac_dinh_dau_viec[ten];
                return (
                  <div key={ten} className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)] truncate" title={ten}>
                      {ten}
                      {khacMacDinh && (
                        <span className="text-[10px] text-[var(--gold-500)] ml-1">(mặc định {cfg.mac_dinh_dau_viec[ten]}n)</span>
                      )}
                    </span>
                    {oNgay(ngay, v => setDauViec(p => ({ ...p, [ten]: v })))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-white/5 flex-wrap">
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--gold-500)] text-black text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu chuẩn SLA'}
          </button>
          <button
            onClick={chayNgay}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10"
          >
            <LineIcon name="play" size={16} className="inline-block align-[-2px] mr-1.5" />Quét &amp; nhắc ngay
          </button>
          {message && <span className="text-xs text-[var(--text-secondary)]"><TrangThai text={message} /></span>}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user, loading, capNhatUser } = useAuth();
  const roleOf = useRoleLabels();
  const { toast } = useToast();
  const router = useRouter();

  // Ai đăng nhập cũng vào được Cài đặt (liên kết Telegram, xem lại hướng dẫn, thông tin cá nhân).
  // Các mục quản trị (AI Model, Zalo, Backup, Automation) đã tự gate theo role bên trong.
  useEffect(() => {
    if (!loading && !user) router.push(duongDangNhap());
  }, [user, loading, router]);

  if (loading || !user) return null;

  const groupLabel = (icon: string, label: string, desc: string) => (
    <div className="flex items-center gap-2.5 mb-4 mt-2">
      <LineIcon name={icon} size={16} />
      <span className="text-sm font-semibold tracking-wide" style={{ color: 'var(--text-secondary)' }}>{label}</span>
      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>— {desc}</span>
      <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
    </div>
  );

  return (
    <Sidebar>
      <div className="p-6 animate-in">
        <h1 className="text-2xl font-bold mb-1 flex items-center gap-2.5"><LineIcon name="settings" size={22} />Cài đặt</h1>
        <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>Tài khoản cá nhân, tích hợp và cấu hình hệ thống</p>

        {/* ── Nhóm 1: Cá nhân — mọi vai trò ── */}
        <div className="max-w-5xl">
          {groupLabel('user', 'Cá nhân', 'hồ sơ, mật khẩu, liên kết Telegram')}
          <div className="columns-1 lg:columns-2 gap-6 [&>*]:mb-6 [&>*]:break-inside-avoid">
            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><LineIcon name="user" />Thông tin cá nhân</h2>
              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <DoiAnhDaiDien
                    userId={user.id}
                    name={user.full_name}
                    url={user.avatar_url}
                    className="w-16 h-16 rounded-2xl text-2xl"
                    style={{ background: 'linear-gradient(135deg, #C9A96E, #1A535C)' }}
                    choGo
                    onDoi={(url) => {
                      capNhatUser({ avatar_url: url });
                      toast(url ? 'Đã cập nhật ảnh đại diện' : 'Đã gỡ ảnh đại diện', 'success');
                    }}
                  />
                  <div>
                    <p className="font-semibold text-lg">{user.full_name}</p>
                    <p className="text-sm text-[var(--text-secondary)]">{user.email}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {roleOf(user.role).label} · {deptLabel(user.department)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <ChangePasswordSection />
            <BatThongBaoMay />
            <TelegramLinkSection userId={user.id} initialTgId={user.telegram_user_id ?? null} />
            <MyAIKeySection />
          </div>
        </div>

        {/* ── Nhân sự — Chế độ thưởng (23/10/2026), admin sửa / kế toán xem ── */}
        {(user.role === 'admin' || user.role === 'accountant') && (
          <div className="max-w-5xl">
            {groupLabel('wallet', 'Nhân sự', 'chế độ thưởng, điểm JAMA')}
            <Link href="/che-do-thuong" className="glass-card p-5 flex items-center justify-between gap-4 hover:border-[var(--gold-500)]/40 transition-colors">
              <div className="min-w-0">
                <div className="font-semibold flex items-center gap-2"><LineIcon name="wallet" />Chế độ thưởng</div>
                <p className="text-xs text-[var(--text-muted)] mt-1">Hũ doanh số, chuyên cần, phản hồi khách, khách đánh giá, ngôi sao quý — bật/tắt theo tháng hoặc quý.</p>
              </div>
              <span className="text-[var(--text-muted)] shrink-0">›</span>
            </Link>
          </div>
        )}

        {/* ── Nhóm 2: Tích hợp — admin ── */}
        {user.role === 'admin' && (
          <div className="max-w-5xl">
            {groupLabel('zap', 'Tích hợp', 'AI, Zalo — kết nối dịch vụ ngoài')}
            <div className="columns-1 lg:columns-2 gap-6 [&>*]:mb-6 [&>*]:break-inside-avoid">
              <AISettingsSection />
              <ZaloSection />
              <OfficeCheckinSection />
              <McpSection />
            </div>
          </div>
        )}

        {/* ── Nhóm 3: Hệ thống — tự động hóa, sao lưu, thông tin ── */}
        <div className="max-w-5xl">
          {groupLabel('shield', 'Hệ thống', 'tự động hóa, sao lưu, phiên bản')}
          <div className="columns-1 lg:columns-2 gap-6 [&>*]:mb-6 [&>*]:break-inside-avoid">
          {AUTOMATION_ROLES.includes(user.role) && <AutomationSection />}
          {AUTOMATION_ROLES.includes(user.role) && <TaskSlaSection />}
          {user.role === 'admin' && <BackupSection />}

          {/* System */}
          <div className="glass-card p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><LineIcon name="info" />Thông tin hệ thống</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between items-center gap-3">
                <span className="text-[var(--text-secondary)] flex-shrink-0">Phiên bản</span>
                <a href="/changelog" className="font-mono text-[var(--gold-500)] hover:underline text-right">Beta {RELEASES[0]?.date?.slice(0, 5) || ''} — Có gì mới?</a>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Backend</span>
                <span className="font-mono">FastAPI</span>
              </div>
              {user.role === 'admin' && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">AI Model</span>
                  <span className="font-mono text-xs">Cấu hình tại mục &quot;Cấu hình AI Model&quot;</span>
                </div>
              )}
              <div className="flex justify-between pt-2 mt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-[var(--text-secondary)]">Phát triển bởi</span>
                <span className="gold-gradient font-medium">Dương Anh Thiện</span>
              </div>
            </div>
            <button
              onClick={startGuidedTour}
              className="mt-4 w-full py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 min-h-[44px] flex items-center justify-center gap-2"
              style={{ background: 'rgba(201,169,110,0.12)', color: 'var(--gold-500)', border: '1px solid rgba(201,169,110,0.3)' }}
            >
              <LineIcon name="compass" size={16} color="#C9A96E" />Xem lại hướng dẫn từng bước theo vai trò
            </button>
            <button
              onClick={() => router.push('/huong-dan')}
              className="mt-2 w-full py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 min-h-[44px] flex items-center justify-center gap-2"
              style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
            >
              <LineIcon name="info" size={16} color="#C9A96E" />Mở Sổ tay sử dụng đầy đủ
            </button>
          </div>
          </div>
        </div>
      </div>
    </Sidebar>
  );
}
