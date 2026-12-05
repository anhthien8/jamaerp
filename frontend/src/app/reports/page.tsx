'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { duongDangNhap } from '@/lib/dang-nhap';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/layout/Sidebar';
import { api, DashboardExecutive, AccountingSummary } from '@/lib/api';
import Link from 'next/link';
import { formatCurrency, mauNhat, STAGE_CONFIG } from '@/lib/utils';
import { labelOf, TX_CATEGORY_LABELS } from '@/lib/labels';
import { getPermissions, UserRole } from '@/lib/roles';
import AccessDenied from '@/components/ui/AccessDenied';
import LineIcon from '@/components/ui/LineIcon';

export default function ReportsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [dashboard, setDashboard] = useState<DashboardExecutive | null>(null);
  const [summary, setSummary] = useState<AccountingSummary | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  // Trước 12/08/2026 hai lời gọi bên dưới .catch(() => null) rồi thẻ hiện "Không có dữ liệu":
  // API sập mà người xem tưởng công ty không có số. Nay lỗi được giữ lại và nói rõ.
  const [failed, setFailed] = useState<string[]>([]);

  useEffect(() => {
    if (!loading && !user) router.push(duongDangNhap());
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      // GET /accounting/summary chỉ mở cho ai có quyền «Xem thu chi» — leader vào trang
      // này từng ăn 403 rồi banner đỏ "Chưa tải được thu chi" như thể hệ thống sập.
      // Không đủ quyền thì đừng gọi; thẻ Doanh thu sẽ nói rõ là chưa được cấp quyền.
      const coQuyenThuChi = getPermissions(user.role as UserRole).canViewPnL;
      Promise.allSettled([
        api.getExecutiveDashboard(),
        coQuyenThuChi ? api.getAccountingSummary() : Promise.resolve(null),
      ]).then(([d, s]) => {
        if (d.status === 'fulfilled') setDashboard(d.value);
        if (s.status === 'fulfilled' && s.value) setSummary(s.value);
        const hong = [
          d.status === 'rejected' && 'điều hành',
          s.status === 'rejected' && 'thu chi',
        ].filter(Boolean) as string[];
        if (hong.length) console.warn('Reports API error:', { d, s });
        setFailed(hong);
      }).finally(() => setLoadingData(false));
    }
  }, [user]);

  if (loading) return null;
  if (!user) return null;

  const perms = getPermissions(user.role as UserRole);
  if (!perms.canViewReports) return <AccessDenied />;

  return (
    <Sidebar>
      <div className="p-6 animate-in">
        <h1 className="text-2xl font-bold mb-6">Báo cáo</h1>

        {failed.length > 0 && (
          <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center justify-between gap-4">
            <span><LineIcon name="alert" size={16} color="currentColor" className="inline-block align-[-2px] mr-1.5" />Chưa tải được số liệu {failed.join(' và ')} — các ô ghi &quot;chưa tải được&quot; là do lỗi, không phải công ty không có số.</span>
            <button
              onClick={() => window.location.reload()}
              className="shrink-0 px-3 py-1.5 rounded-lg border border-red-500/30 hover:bg-red-500/15 transition-colors"
            >
              Tải lại
            </button>
          </div>
        )}

        {loadingData ? (
          <div className="flex items-center justify-center py-20 text-[var(--text-muted)]">
            <svg className="animate-spin h-6 w-6 mr-2" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
            Đang tải...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Revenue Summary */}
            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold mb-4">Doanh thu</h2>
              {summary ? (
                <>
                  <div className="text-3xl font-bold gold-gradient">{formatCurrency(summary.total_income)}</div>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">
                    Chi phí: {formatCurrency(summary.total_expense)} · Lợi nhuận: {formatCurrency(summary.net)}
                  </p>
                  {summary.by_category.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {summary.by_category.filter(c => c.type === 'income').map((item, i) => {
                        const pct = summary.total_income > 0 ? (item.total / summary.total_income) * 100 : 0;
                        return (
                          <div key={i} className="flex items-center gap-3">
                            <span className="text-xs w-20 text-[var(--text-muted)] truncate">{labelOf(TX_CATEGORY_LABELS, item.category)}</span>
                            <div className="flex-1 h-2 rounded-full bg-white/10">
                              <div className="h-full rounded-full bg-[var(--gold-500)]" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs font-medium w-16 text-right">{formatCurrency(item.total)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : !perms.canViewPnL ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Bạn chưa được cấp quyền xem số liệu thu chi. Liên hệ quản trị viên nếu công việc cần xem mục này.
                </p>
              ) : (
                <p className="text-sm text-red-300/80">Chưa tải được số liệu — bấm Tải lại ở đầu trang.</p>
              )}
            </div>

            {/* Conversion Funnel */}
            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold mb-4">Phễu quy trình</h2>
              {dashboard ? (
                <>
                  <div className="flex items-center gap-4 mb-4">
                    <div className="relative w-24 h-24">
                      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                        <circle cx="48" cy="48" r="40" fill="none" stroke="var(--border-default)" strokeWidth="6" />
                        <circle
                          cx="48" cy="48" r="40" fill="none"
                          stroke="#C9A96E"
                          strokeWidth="6"
                          strokeDasharray={`${dashboard.conversion_rate * 2.51} 251`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-lg font-bold">{dashboard.conversion_rate.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">Tỷ lệ chuyển đổi</p>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        {dashboard.total_contracts} HĐ / {dashboard.total_leads} leads
                      </p>
                    </div>
                  </div>
                  {/* Stage funnel */}
                  {dashboard.stage_funnel && (
                    <div className="space-y-1.5">
                      {Object.entries(dashboard.stage_funnel).map(([stage, count]) => {
                        const config = STAGE_CONFIG[stage];
                        const maxCount = Math.max(...Object.values(dashboard.stage_funnel));
                        const width = maxCount > 0 ? (count / maxCount) * 100 : 0;
                        return (
                          <div key={stage} className="flex items-center gap-2">
                            <span className="text-[10px] w-24 text-[var(--text-muted)] truncate">{config?.label || stage}</span>
                            <div className="flex-1 h-2 rounded-full bg-white/10">
                              <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: config?.color || '#6B7280' }} />
                            </div>
                            <span className="text-[10px] font-medium w-6 text-right">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-red-300/80">Chưa tải được số liệu — bấm Tải lại ở đầu trang.</p>
              )}
            </div>

            {/* Team Performance */}
            <div className="glass-card p-6 md:col-span-2">
              <h2 className="text-lg font-semibold mb-4">Hiệu suất đội nhóm</h2>
              {dashboard?.team_performance && dashboard.team_performance.length > 0 ? (
                <>
                  {/* Mobile card view */}
                  <div className="md:hidden space-y-3">
                    {dashboard.team_performance.map((team, i) => (
                      <div key={i} className="p-3 rounded-xl flex justify-between items-center" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-subtle)' }}>
                        <div>
                          <p className="font-medium text-sm">{team.team}</p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5">Chuyển đổi: {team.conversion.toFixed(1)}%</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-mono">{team.total_leads} leads</p>
                          <p className="text-xs text-[var(--gold-500)] font-semibold">{team.signed} ký HĐ</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Desktop table view */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                          <th className="text-left p-2 text-xs text-[var(--text-muted)]">Đội</th>
                          <th className="text-right p-2 text-xs text-[var(--text-muted)]">Leads</th>
                          <th className="text-right p-2 text-xs text-[var(--text-muted)]">Ký HĐ</th>
                          <th className="text-right p-2 text-xs text-[var(--text-muted)]">Chuyển đổi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.team_performance.map((team, i) => (
                          <tr key={i} className="border-b hover:bg-white/[0.03]" style={{ borderColor: 'var(--border-subtle)' }}>
                            <td className="p-2 font-medium">{team.team}</td>
                            <td className="p-2 text-right">{team.total_leads}</td>
                            <td className="p-2 text-right text-[var(--gold-500)]">{team.signed}</td>
                            <td className="p-2 text-right">{team.conversion.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">Chưa có dữ liệu đội nhóm</p>
              )}
            </div>

            {/* KPI Summary */}
            <div className="glass-card p-6 md:col-span-2">
              <h2 className="text-lg font-semibold mb-4">KPI tổng hợp</h2>
              {dashboard ? (() => {
                // Thân thiện hơn (05/12/2026): chia 2 nhóm, mỗi ô có icon + một dòng giải thích bằng lời thường,
                // bấm vào là mở đúng trang để xử lý (ô «Lead quá hạn» mở sẵn bộ lọc quá hạn).
                const sla = Math.round(dashboard.sla_compliance || 0);
                const tyLeQuaHan = dashboard.total_leads ? Math.round(dashboard.overdue_leads / dashboard.total_leads * 100) : 0;
                const nhom: { ten: string; o: { nhan: string; so: string | number; ghiChu: string; icon: string; mau: string; href?: string; thanh?: number }[] }[] = [
                  { ten: 'Khách hàng tiềm năng', o: [
                    { nhan: 'Tổng lead', so: dashboard.total_leads, ghiChu: 'Tất cả khách đang có trong quy trình', icon: 'users', mau: 'var(--info)', href: '/leads' },
                    { nhan: 'Lead mới tháng này', so: dashboard.total_leads_month, ghiChu: 'Khách mới vào từ đầu tháng', icon: 'sparkle', mau: 'var(--gold-500)', href: '/leads' },
                    { nhan: 'Lead quá hạn chăm', so: dashboard.overdue_leads, ghiChu: `${tyLeQuaHan}% số lead — cần gọi lại sớm`, icon: 'alert', mau: 'var(--danger)', href: '/leads?filter=overdue' },
                    { nhan: 'Chăm khách đúng hạn', so: `${sla}%`, ghiChu: 'Tỷ lệ tuân thủ SLA', icon: 'clock', mau: sla >= 80 ? 'var(--success)' : sla >= 60 ? 'var(--warning)' : 'var(--danger)', thanh: sla },
                  ] },
                  { ten: 'Hợp đồng & dự án', o: [
                    { nhan: 'Giá trị đang theo', so: formatCurrency(dashboard.pipeline_value), ghiChu: 'Giá trị pipeline, chưa chốt', icon: 'target', mau: 'var(--gold-500)', href: '/leads' },
                    { nhan: 'Hợp đồng đã ký', so: dashboard.total_contracts, ghiChu: 'Số hợp đồng', icon: 'file', mau: 'var(--info)', href: '/contracts' },
                    { nhan: 'Giá trị hợp đồng', so: formatCurrency(dashboard.total_contract_value), ghiChu: 'Tổng giá trị các hợp đồng', icon: 'money', mau: 'var(--success)', href: '/contracts' },
                    { nhan: 'Dự án đang chạy', so: dashboard.active_projects, ghiChu: 'Đang triển khai, thi công', icon: 'building', mau: 'var(--success)', href: '/projects' },
                  ] },
                ];
                return (
                  <div className="space-y-5">
                    {nhom.map(g => (
                      <div key={g.ten}>
                        <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)] mb-2">{g.ten}</p>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
                          {g.o.map(k => {
                            const noiDung = (
                              <>
                                <span className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center" style={{ background: mauNhat(k.mau, 15), color: k.mau }}>
                                  <LineIcon name={k.icon} size={18} color="currentColor" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm text-[var(--text-secondary)]">{k.nhan}</span>
                                  <span className="block text-2xl font-bold tabular-nums leading-tight mt-0.5" style={{ color: k.mau }}>{k.so}</span>
                                  {k.thanh != null && (
                                    <span className="block h-1.5 rounded-full mt-1.5 overflow-hidden" style={{ background: 'var(--surface-3)' }}>
                                      <span className="block h-full rounded-full" style={{ width: `${Math.min(100, k.thanh)}%`, background: k.mau }} />
                                    </span>
                                  )}
                                  <span className="block text-xs text-[var(--text-muted)] mt-1">{k.ghiChu}</span>
                                </span>
                                {k.href && <LineIcon name="arrowRight" size={16} color="var(--text-muted)" className="flex-shrink-0 self-center" />}
                              </>
                            );
                            const lop = 'flex items-start gap-3 p-4 rounded-2xl transition-colors';
                            const nen = { background: 'var(--surface-2)', border: '1px solid var(--border-subtle)' };
                            return k.href
                              ? <Link key={k.nhan} href={k.href} className={`${lop} hover:border-[var(--gold-500)]`} style={nen}>{noiDung}</Link>
                              : <div key={k.nhan} className={lop} style={nen}>{noiDung}</div>;
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })() : (
                <p className="text-sm text-red-300/80">Chưa tải được số liệu — bấm Tải lại ở đầu trang.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </Sidebar>
  );
}
