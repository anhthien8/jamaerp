'use client';

import { useXacNhan } from '@/components/ui/XacNhan';
import { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import Avatar from '@/components/ui/Avatar';
import SearchModal from '@/components/ui/SearchModal';
import NotificationCenter from '@/components/ui/NotificationCenter';
import NhacBatThongBao from '@/components/ui/NhacBatThongBao';
import InstallBanner from '@/components/ui/InstallBanner';
import OnboardingChecklist from '@/components/ui/OnboardingChecklist';
import GuidedTour from '@/components/ui/GuidedTour';
import TroLyHoiDap from '@/components/ui/TroLyHoiDap';
import BottomNav from '@/components/layout/BottomNav';
import TaoNhanh from '@/components/layout/TaoNhanh';
import ChamHienGhiChu from '@/components/ui/ChamHienGhiChu';
import { getRoleLabel, loadCustomRoles, UserRole, duocXemTroLyZalo } from '@/lib/roles';
import { SHOW_SALES_DASHBOARD } from '@/lib/features';
import { duocDoiChieu, duocXemDuLieuChung } from '@/lib/du-lieu-chung';
import { BRAND_NAME, BRAND_SLOGAN } from '@/lib/brand';
import LineIcon from '@/components/ui/LineIcon';
import JamaLoader from '@/components/ui/JamaLoader';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';

// ── SVG Icons (reusable) ──────────────────────────────────────────────
const Icon = {
  dashboard: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>,
  guide: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>,
  pipeline: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>,
  projects: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7-6H4a2 2 0 0 0-2 2v16z" /><path d="M14 2v6h6" /></svg>,
  customers: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
  contracts: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>,
  quotations: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5H2v7l6.29 6.29c.94.94 2.48.94 3.42 0l4.58-4.58c.94-.94.94-2.48 0-3.42L9 5z" /><circle cx="6" cy="9" r="1" /></svg>,
  inventory: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></svg>,
  accounting: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1v22" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>,
  hr: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>,
  pnl: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>,
  finance: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2" /><line x1="1" y1="10" x2="23" y2="10" /></svg>,
  reports: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20v-6" /></svg>,
  users: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" y1="8" x2="19" y2="14" /><line x1="22" y1="11" x2="16" y2="11" /></svg>,
  settings: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>,
  more: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></svg>,
  bell: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>,
  attendance: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>,
  approvals: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>,
  kpi: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 20V10" /><path d="M12 20V4" /><path d="M6 20v-6" /><line x1="4" y1="20" x2="20" y2="20" /></svg>,
  zalo: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>,
  aiTienHoa: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4.5a3.5 3.5 0 0 0-6.8 1.2A3.5 3.5 0 0 0 4 12a3.5 3.5 0 0 0 1.2 6.3A3.5 3.5 0 0 0 12 19.5" /><path d="M12 4.5a3.5 3.5 0 0 1 6.8 1.2A3.5 3.5 0 0 1 20 12a3.5 3.5 0 0 1-1.2 6.3A3.5 3.5 0 0 1 12 19.5" /><path d="M12 4.5v15" /></svg>,
  salesDashboard: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 12l4-4" /><path d="M12 2v2" /><path d="M22 12h-2" /><path d="M4 12H2" /></svg>,
};

// Vai trò xem được Bảng điều khiển Kinh doanh. PHẢI khớp `VAI_TRO_XEM` trong
// backend/app/api/sales_dashboard.py — lệch nhau là người ta thấy menu rồi nhận 403.
const VAI_TRO_SALE_DASHBOARD = ['admin'];

// ── All nav items (flat list) ────────────────────────────────────────
// `perm` = gác theo ô ma trận phân quyền; `roles` = gác theo vai trò (dùng cho
// màn đang thử nghiệm, chưa có ô ma trận riêng). Thiếu cả hai ⇒ ai cũng thấy.
type NavItem = {
  href: string; label: string; icon: ReactNode; perm?: string; roles?: string[];
  /** Gác theo hàm (vd. trưởng phòng = vai + phòng ban) khi `roles` không đủ diễn tả. */
  check?: (user: { role?: string | null; department?: string | null } | null) => boolean;
};

const ALL_ITEMS: NavItem[] = [
  { href: '/', label: 'Tổng quan', icon: Icon.dashboard },
  { href: '/viec-cua-toi', label: 'Việc của tôi', icon: Icon.attendance },
  { href: '/attendance', label: 'Chấm công', icon: Icon.attendance },
  { href: '/approvals', label: 'Phê duyệt', icon: Icon.approvals },
  { href: '/leads', label: 'Quy trình', icon: Icon.pipeline, perm: 'canViewLeads' },
  // Chốt V3 22/10/2026: báo giá tức thì mở cho MỌI người (bảng giá vẫn chỉ Admin sửa).
  { href: '/quote-tool', label: 'Báo giá tức thì', icon: Icon.quotations },
  { href: '/projects', label: 'Dự án', icon: Icon.projects, perm: 'canViewProjects' },
  // Dữ liệu chung 20/11/2026 — BGĐ xem + thao tác; 26/11/2026 thêm trưởng phòng 4 phòng (chỉ xem).
  // Khớp cổng GET backend (api/du_lieu_chung.py): VAI_TRO_BGD hoặc phong_truong_phong() — cùng tập với Đối chiếu.
  { href: '/du-lieu-chung', label: 'Dữ liệu chung', icon: <LineIcon name="eye" size={20} color="currentColor" />, check: duocXemDuLieuChung },
  // Đối chiếu — BGĐ + trưởng phòng KD/Thiết kế/Dự toán–Thu mua/Thi công (chỉ phòng mình)
  { href: '/doi-chieu', label: 'Đối chiếu', icon: <LineIcon name="clipboard" size={20} color="currentColor" />, check: duocDoiChieu },
  { href: '/customers', label: 'Khách hàng', icon: Icon.customers },
  { href: '/contracts', label: 'Hợp đồng', icon: Icon.contracts, perm: 'canViewContracts' },
  { href: '/quotations', label: 'Báo giá', icon: Icon.quotations, perm: 'canViewQuotations' },
  { href: '/vat-tu', label: 'Vật tư', icon: Icon.inventory, perm: 'canViewProjects' },
  { href: '/inventory', label: 'Kho vật tư', icon: Icon.inventory, perm: 'canViewInventory' },
  { href: '/suppliers', label: 'Nhà cung cấp', icon: Icon.inventory, perm: 'canViewInventory' },
  { href: '/accounting', label: 'Kế toán', icon: Icon.accounting, perm: 'canViewAccounting' },
  { href: '/hr', label: 'Nhân sự', icon: Icon.hr, perm: 'canViewHR' },
  // Trước 12/08/2026 mục này KHÔNG gán quyền nào ⇒ Kế toán (canViewKPI tắt) thấy menu
  // rồi bấm vào bị trang đá về Tổng quan. Gán quyền cho menu khớp với chốt của trang.
  { href: '/kpi', label: 'KPI', icon: Icon.kpi, perm: 'canViewKPI' },
  // Chế độ thưởng 23/10/2026 — khớp _quan_tri() backend (che_do_thuong.py): admin sửa, kế toán xem/chốt
  { href: '/che-do-thuong', label: 'Chế độ thưởng', icon: Icon.kpi, roles: ['admin', 'accountant'] },
  // Bảng điều khiển Kinh doanh — bản thử nghiệm, chỉ admin (xem lib/features.ts)
  ...(SHOW_SALES_DASHBOARD
    ? [{ href: '/sale-dashboard', label: 'Bảng KD', icon: Icon.salesDashboard, roles: VAI_TRO_SALE_DASHBOARD }]
    : []),
  // AI Tiến Hoá 13/11/2026 — khớp _chi_quan_tri() backend (api/ai.py): chỉ admin
  { href: '/ai-tien-hoa', label: 'AI Tiến Hoá', icon: Icon.aiTienHoa, roles: ['admin'] },
  // Trợ lý Zalo — BGĐ + trưởng phòng; khớp pham_vi_zalo() backend (zalo_assistant.py)
  { href: '/tro-ly-zalo', label: 'Trợ lý Zalo', icon: Icon.zalo, check: duocXemTroLyZalo },
  { href: '/pl', label: 'P&L', icon: Icon.pnl, perm: 'canViewPnL' },
  // Trước 13/08/2026 mục này gán 'canViewAccounting' ⇒ trưởng phòng/sale thấy menu
  // nhưng 4 API trang gọi đều gác canViewPnL → toàn 403. Menu phải khớp cổng backend.
  { href: '/finance', label: 'Tài chính', icon: Icon.finance, perm: 'canViewPnL' },
  { href: '/reports', label: 'Báo cáo', icon: Icon.reports, perm: 'canViewReports' },
  // Trước 12/08/2026 mục này gán nhầm quyền 'canViewReports' — trưởng phòng, sale, kế toán,
  // giám sát đều thấy "Góp ý" trong menu, bấm vào thì trang tự đá về Tổng quan (link chết).
  // Từ 05/12/2026 mở cho mọi người: ai cũng gửi được góp ý trên web; người có quyền xem toàn công ty,
  // còn lại trang tự chuyển sang «Góp ý của tôi» (máy chủ quyết, xem app/feedback/page.tsx).
  { href: '/feedback', label: 'Góp ý', icon: Icon.reports },
  { href: '/permissions', label: 'Phân quyền', icon: Icon.users, perm: 'canManageUsers' },
  { href: '/users', label: 'Tài khoản', icon: Icon.users, perm: 'canManageUsers' },
  { href: '/huong-dan', label: 'Sổ tay', icon: Icon.guide },
  // Cài app + bật thông báo 21/11/2026 — mọi người đã đăng nhập
  { href: '/cai-app', label: 'Cài app & thông báo', icon: <LineIcon name="smartphone" size={20} color="currentColor" /> },
  { href: '/changelog', label: 'Có gì mới', icon: Icon.bell },
  { href: '/settings', label: 'Cài đặt', icon: Icon.settings },
];

// ── Menu 2 tầng (24/10/2026) ──────────────────────────────────────────
// Trước đây 26 mục xếp phẳng + «Xem thêm» theo vai trò → người dùng than «lộn xộn».
// Nay gom theo khối công việc; mục nào bị chặn quyền thì tự ẩn, khối rỗng thì ẩn cả khối,
// khối chỉ còn 1 mục thì hiện thẳng mục đó (khỏi bấm 2 lần).
type NavGroup = { key: string; label: string; icon: string; hrefs: string[] };
const NAV_GROUPS: NavGroup[] = [
  { key: 'hang-ngay', label: 'Việc hằng ngày', icon: 'clipboard', hrefs: ['/viec-cua-toi', '/approvals', '/attendance', '/projects', '/du-lieu-chung', '/doi-chieu', '/kpi'] },
  { key: 'kinh-doanh', label: 'Kinh doanh', icon: 'handshake', hrefs: ['/leads', '/customers', '/quote-tool', '/quotations', '/contracts', '/sale-dashboard', '/tro-ly-zalo'] },
  { key: 'vat-tu', label: 'Kho hàng', icon: 'package', hrefs: ['/vat-tu', '/inventory', '/suppliers'] },
  { key: 'tai-chinh', label: 'Tài chính', icon: 'wallet', hrefs: ['/accounting', '/pl', '/finance', '/reports'] },
  { key: 'nhan-su', label: 'Nhân sự', icon: 'users', hrefs: ['/hr', '/che-do-thuong', '/permissions', '/users'] },
  // AI Tiến Hoá dời từ Kinh doanh sang đây 24/11/2026 — công cụ quản trị, chỉ admin thấy (roles ở ALL_ITEMS)
  { key: 'tro-giup', label: 'Trợ giúp', icon: 'compass', hrefs: ['/huong-dan', '/cai-app', '/changelog', '/feedback', '/ai-tien-hoa', '/settings'] },
];
const NAV_OPEN_KEY = 'jama_nav_open';

function laTrangDangMo(pathname: string, href: string) {
  return pathname === href || (href !== '/' && pathname.startsWith(href));
}

// Trang chính của role — prefetch sau login để cú bấm đầu trên 4G không chờ (spec 08 §1.3)
const ROLE_MAIN_ROUTE: Record<string, string> = {
  admin: '/leads', executive: '/pl', leader: '/leads', data_entry: '/leads',
  supervisor: '/projects', accountant: '/accounting',
};

// Trang không có khung menu (khách/đăng nhập).
const KHONG_KHUNG = ['/login', '/portal', '/bao-gia'];

/** Mỗi trang vẫn bọc <Sidebar>…</Sidebar> như cũ, nhưng từ 24/10/2026 thẻ này
 *  chỉ là vỏ rỗng: khung thật (AppShell) nằm ở app/layout.tsx nên KHÔNG bị gỡ ra
 *  dựng lại mỗi lần chuyển trang. Trước đó mỗi cú bấm menu tải lại thông báo,
 *  lead, dự án, vai trò tuỳ chỉnh → trang khựng. */
export default function Sidebar({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const xacNhan = useXacNhan();
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, effectivePermissions } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [outdoorTheme, setOutdoorTheme] = useState(false);

  // Khôi phục chế độ Ngoài trời đã chọn (localStorage)
  useEffect(() => {
    const saved = localStorage.getItem('jama_theme');
    if (saved === 'outdoor') {
      void Promise.resolve().then(() => setOutdoorTheme(true));
      document.documentElement.setAttribute('data-theme', 'outdoor');
    }
  }, []);
  // Track desktop breakpoint (1024px = lg) — SSR-safe
  const isDesktop = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia('(min-width: 1024px)');
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => false, // SSR fallback
  );

  // Global keyboard shortcut: Ctrl+K / Cmd+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Esc đóng cửa sổ đè trên cùng (24/11/2026). App có ~48 cửa sổ tự dựng không nghe phím Esc; thay vì sửa từng cái,
  // Esc «bấm hộ» vào nền của cửa sổ trên cùng — đúng thao tác bấm ra ngoài để đóng. Cửa sổ cố ý không đóng khi bấm
  // ra ngoài (form dài) thì Esc cũng không đóng. Đang gõ dở trong ô nhập: Esc lần đầu chỉ rời ô, lần hai mới đóng.
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const ds = [...document.querySelectorAll<HTMLElement>('div.fixed.inset-0')]
        .filter(el => ['z-50', 'z-[60]', 'z-[70]', 'z-[80]'].some(z => el.classList.contains(z)));
      const tren = ds[ds.length - 1];
      if (!tren) return;
      const dangGo = document.activeElement as HTMLElement | null;
      if (dangGo && tren.contains(dangGo) && /^(INPUT|TEXTAREA|SELECT)$/.test(dangGo.tagName)) { dangGo.blur(); return; }
      (tren.querySelector<HTMLElement>(':scope > .absolute.inset-0') ?? tren).click();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  // Close mobile sidebar on route change
  useEffect(() => {
    void Promise.resolve().then(() => setMobileOpen(false));
  }, [pathname]);

  // Prefetch trang chính của role — 4G yếu vẫn mở tức thì (spec 08 §1.3)
  useEffect(() => {
    if (!user) return;
    const main = ROLE_MAIN_ROUTE[user.role];
    if (main && main !== pathname) router.prefetch(main);
  }, [user, pathname, router]);

  // Vai trò tùy chỉnh: tải định nghĩa quyền rồi render lại menu — thiếu bước này
  // user vai trò custom bị gate theo quyền data_entry (sai phân quyền).
  const [, bumpCustomRoles] = useState(0);
  useEffect(() => {
    loadCustomRoles().then(has => { if (has) bumpCustomRoles(t => t + 1); });
  }, []);

  // effectivePermissions (KHÔNG phải getPermissions(role) trần): quyền riêng của
  // từng người phải hiện ra MENU, không thì admin tích thêm chức năng cho ai đó
  // mà họ vẫn không thấy mục nào — đúng lỗi user báo 22/09 «cập nhật chức năng
  // tài khoản thì không sử dụng được».
  const perms = user ? effectivePermissions : null;

  const navSections = useMemo(() => {
    if (!perms) return [];
    const allowed = ALL_ITEMS.filter(item => {
      if (item.roles && !item.roles.includes(user?.role || '')) return false;
      if (item.check && !item.check(user)) return false;
      if (!item.perm) return true;
      return (perms as unknown as Record<string, unknown>)[item.perm] === true;
    });
    const sections: { group: NavGroup | null; items: NavItem[] }[] = [];
    const home = allowed.find(i => i.href === '/');
    if (home) sections.push({ group: null, items: [home] });
    for (const g of NAV_GROUPS) {
      const items = g.hrefs.map(h => allowed.find(i => i.href === h)).filter((i): i is NavItem => Boolean(i));
      if (items.length > 0) sections.push({ group: g, items });
    }
    return sections;
  }, [perms, user]);

  // Khối nào đang mở: người dùng bấm thì nhớ vào máy; chưa bấm bao giờ thì mở khối chứa trang đang xem.
  const [navOpen, setNavOpen] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try { return JSON.parse(localStorage.getItem(NAV_OPEN_KEY) || '{}'); } catch { return {}; }
  });
  const toggleGroup = (key: string, dangMo: boolean) => {
    setNavOpen(prev => {
      const next = { ...prev, [key]: !dangMo };
      try { localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(next)); } catch { /* bộ nhớ đầy/ẩn danh */ }
      return next;
    });
  };

  // Menu tài khoản khi bấm vào ảnh đại diện góc dưới
  const [accountOpen, setAccountOpen] = useState(false);
  const { toast } = useToast();
  const dangXuatMayKhac = async () => {
    setAccountOpen(false);
    if (!await xacNhan('Đăng xuất tài khoản khỏi mọi điện thoại/máy tính khác? Máy này vẫn giữ đăng nhập.')) return;
    try {
      const r = await api.logoutOtherDevices();
      toast(r.message || 'Đã đăng xuất các thiết bị khác', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không đăng xuất được, thử lại sau', 'error');
    }
  };
  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      // Khung thanh bên được vẽ 2 lần (máy tính + điện thoại) nên không dùng ref: dò thuộc tính data-
      if (!(e.target as Element | null)?.closest?.('[data-account-menu]')) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);
  useEffect(() => {
    void Promise.resolve().then(() => setAccountOpen(false));
  }, [pathname]);

  // Lớp phủ logo khi bấm sang trang khác — bắt ở pha capture vì <Link> của Next
  // gọi preventDefault ở pha bubble. Tắt khi đường dẫn đổi xong (hoặc sau 10s).
  const [dangChuyen, setDangChuyen] = useState(false);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      setDangChuyen(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  useEffect(() => {
    void Promise.resolve().then(() => setDangChuyen(false));
  }, [pathname]);
  useEffect(() => {
    if (!dangChuyen) return;
    const t = setTimeout(() => setDangChuyen(false), 10_000);
    return () => clearTimeout(t);
  }, [dangChuyen]);

  if (!user || KHONG_KHUNG.some(p => pathname.startsWith(p))) return <>{children}</>;
  const sidebarContent = (
    <>
      {/* Brand — logo thật của công ty (public/jama-logo.png, đã cắt đệm trong suốt) */}
      <div className="flex items-center px-4 h-16 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/jama-logo.png" alt="JAMA HOME" className="h-8 w-auto animate-fade" />
      </div>

      {/* Search button */}
      <div className="px-3 pt-4 pb-2">
        <button
          onClick={() => setSearchOpen(true)}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-all"
          style={{ background: 'var(--surface-2)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
          </svg>
          <span className="flex-1 text-left text-xs">Tìm kiếm...</span>
          <kbd className="text-[10px] font-mono px-1 py-0.5 rounded" style={{ background: 'var(--surface-3)', color: 'var(--text-disabled)' }}>
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Nav — 2 tầng: khối → mục */}
      <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto" aria-label="Menu chính">
        {navSections.map(({ group, items }) => {
          // Không có khối, hoặc khối chỉ còn 1 mục → hiện thẳng
          if (!group || items.length === 1) {
            return items.map(item => <NavLink key={item.href} item={item} active={laTrangDangMo(pathname, item.href)} />);
          }
          const coTrangDangMo = items.some(i => laTrangDangMo(pathname, i.href));
          const dangMo = navOpen[group.key] ?? coTrangDangMo;
          return (
            <div key={group.key} className="pt-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.key, dangMo)}
                aria-expanded={dangMo}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors hover:bg-[var(--surface-2)]"
                style={{ color: coTrangDangMo ? 'var(--gold-400)' : 'var(--text-secondary)' }}
              >
                <LineIcon name={group.icon} size={18} color="currentColor" />
                <span className="flex-1 text-left font-semibold">{group.label}</span>
                {!dangMo && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: 'var(--surface-2)', color: 'var(--text-muted)' }}>{items.length}</span>
                )}
                <span className="transition-transform duration-200" style={{ transform: dangMo ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                  <LineIcon name="chevronDown" size={14} color="currentColor" />
                </span>
              </button>
              {dangMo && (
                <div className="ml-[21px] pl-2 border-l space-y-0.5 mb-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  {items.map(item => <NavLink key={item.href} item={item} active={laTrangDangMo(pathname, item.href)} sub />)}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ☀️ Chế độ Ngoài trời — giám sát/PM đọc được dưới nắng (spec 08 §2.2) */}
      <div className="px-3 mb-2">
        <button
          onClick={() => {
            const next = outdoorTheme ? '' : 'outdoor';
            setOutdoorTheme(!outdoorTheme);
            // Tắt hiệu ứng chuyển màu trong lúc đổi theme. Không tắt thì MỌI phần tử có transition cùng chạy một lượt
            // (đo 24/11: ~1.200 hiệu ứng trên trang Quy trình 111 thẻ) → giao diện khựng 1–2 giây.
            const html = document.documentElement;
            html.classList.add('dang-doi-theme');
            requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove('dang-doi-theme')));
            if (next) document.documentElement.setAttribute('data-theme', next);
            else document.documentElement.removeAttribute('data-theme');
            localStorage.setItem('jama_theme', next);
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[0.6875rem] font-semibold transition-all cursor-pointer select-none"
          style={{
            background: outdoorTheme ? 'rgba(251,191,36,0.15)' : 'var(--surface-elevated)',
            border: '1px solid var(--border-subtle)',
            color: outdoorTheme ? '#B45309' : 'var(--text-muted)',
          }}
          title={outdoorTheme ? 'Tắt chế độ Ngoài trời' : 'Bật chế độ Ngoài trời — dễ đọc dưới nắng'}
        >
          <LineIcon name={outdoorTheme ? 'sun' : 'moon'} size={14} color="currentColor" />
          <span>{outdoorTheme ? 'NGOÀI TRỜI' : 'TRONG NHÀ'}</span>
        </button>
      </div>

      {/* User — bấm vào để mở menu tài khoản (Hồ sơ 360° của tôi, Cài đặt, Đăng xuất) */}
      <div className="px-3 py-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <div data-account-menu className="relative">
          {accountOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl p-1.5 z-10 animate-fade"
              style={{ background: 'var(--surface-1)', border: '1px solid var(--border-default, var(--border-subtle))', boxShadow: '0 12px 32px rgba(0,0,0,0.35)' }}
            >
              <AccountItem href={`/hr/nhan-vien?id=${user.id}`} icon="user" label="Hồ sơ 360° của tôi" hint="Thông tin, giấy tờ, chấm công, lương" />
              <AccountItem href="/settings" icon="camera" label="Đổi ảnh đại diện" />
              <AccountItem href="/settings" icon="settings" label="Cài đặt tài khoản" hint="Mật khẩu, Telegram, thông báo" />
              <AccountItem href="/cai-app" icon="download" label="Cài app & bật thông báo" hint="Nhận nhắc việc ngay trên điện thoại" />
              <AccountItem href="/huong-dan" icon="compass" label="Sổ tay hướng dẫn" />
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                type="button"
                role="menuitem"
                onClick={dangXuatMayKhac}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-colors hover:bg-[var(--surface-2)]"
                style={{ color: 'var(--text-primary)' }}
              >
                <LineIcon name="smartphone" size={16} color="var(--gold-400)" />
                <span className="min-w-0">
                  <span className="block font-medium">Đăng xuất các thiết bị khác</span>
                  <span className="block text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>Khi mất điện thoại hoặc lỡ đăng nhập máy lạ</span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { setAccountOpen(false); logout(); }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors hover:bg-[rgba(248,113,113,0.1)]"
                style={{ color: 'var(--danger)' }}
              >
                <LineIcon name="logout" size={16} color="currentColor" />
                <span className="font-medium">Đăng xuất</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setAccountOpen(o => !o)}
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            className="w-full flex items-center gap-3 p-1.5 -m-1.5 rounded-xl text-left transition-colors hover:bg-[var(--surface-2)]"
            title="Tài khoản của tôi"
          >
            <Avatar name={user.full_name} url={user.avatar_url} className="w-9 h-9 rounded-xl text-xs" fallback="U" />
            <div className="flex-1 min-w-0">
              <p className="text-[0.8125rem] font-medium text-[var(--text-primary)] truncate">{user.full_name}</p>
              <p className="text-[0.6875rem] text-[var(--text-disabled)]">{getRoleLabel(user.role as UserRole)}</p>
            </div>
            <span className="transition-transform duration-200" style={{ transform: accountOpen ? 'rotate(180deg)' : 'rotate(0deg)', color: 'var(--text-muted)' }}>
              <LineIcon name="chevronDown" size={14} color="currentColor" />
            </span>
          </button>
        </div>
        <p className="text-center text-[9px] mt-2 leading-tight px-1" style={{ color: 'var(--text-muted)' }}>
          {BRAND_NAME} · {BRAND_SLOGAN}
        </p>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen">
      {/* Thanh trên mobile: nền đặc phía sau nút menu + chuông. Thiếu nó thì hai nút
          `fixed` đè lên tiêu đề trang khi cuộn («Xin chào» bị nút menu che, 23/10/2026). */}
      <div
        className="fixed top-0 left-0 right-0 z-30 h-14 flex items-center justify-center lg:hidden"
        style={{ background: 'var(--surface-1)', borderBottom: '1px solid var(--border-subtle)' }}
      >
        {/* Tên trang đang mở (24/11) — chữ «JAMA HOME» cố định không cho biết mình đang ở đâu */}
        <span className="text-sm font-semibold tracking-wide truncate max-w-[52%]" style={{ color: 'var(--gold-400)' }}>
          {ALL_ITEMS.filter(i => laTrangDangMo(pathname, i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.label || 'JAMA HOME'}
        </span>
      </div>

      {/* Tìm kiếm trên điện thoại — trước đây chỉ mở được bằng Ctrl+K hoặc qua menu */}
      <button
        onClick={() => setSearchOpen(true)}
        className="fixed top-[9px] right-[60px] z-40 p-2 rounded-xl lg:hidden"
        aria-label="Tìm kiếm"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-primary)" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
        </svg>
      </button>

      {/* Mobile hamburger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="fixed top-[9px] left-4 z-50 p-2 rounded-xl lg:hidden"
        style={{ background: 'var(--surface-2)', border: '1px solid var(--border-subtle)' }}
        aria-label="Mở menu"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-primary)" strokeWidth="2" strokeLinecap="round">
          <path d="M3 12h18M3 6h18M3 18h18" />
        </svg>
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
        </div>
      )}

      {/* Desktop sidebar */}
      <aside
        style={{
          width: 256,
          transition: 'width 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="fixed top-0 left-0 h-full z-40 hidden lg:flex flex-col border-r bg-[var(--surface-1)]"
        role="navigation"
        aria-label="Main navigation"
      >
        {sidebarContent}

        {/* Sidebar always expanded — no collapse toggle */}
      </aside>

      {/* Mobile sidebar */}
      <aside
        style={{
          transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="fixed top-0 left-0 w-64 h-full z-50 flex flex-col border-r bg-[var(--surface-1)] lg:hidden"
      >
        {sidebarContent}
      </aside>

      {/* Single main — children rendered ONCE */}
      <main
        className="flex-1 min-w-0 min-h-screen pt-14 lg:pt-0 pb-16 lg:pb-0"
        style={{
          marginLeft: isDesktop ? 256 : 0,
          transition: 'margin-left 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Mode Banner — chỉ máy tính (24/11): trên điện thoại dải này chiếm 56px đầu MỌI màn hình mà không đổi bao giờ */}
        <div className="hidden lg:flex mx-4 mt-4 px-4 lg:pr-14 py-2.5 rounded-xl items-center justify-between" style={{ background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.15)' }}>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-emerald-400">CHẾ ĐỘ LÀM VIỆC</span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>— Dữ liệu thật từ hệ thống</span>
          </div>
        </div>
        {/* Đã cài app nhưng chưa bật thông báo → nhắc 1 dòng (21/11/2026) */}
        <NhacBatThongBao />
        {/* Chưa cài app, trang có thanh nút dính đáy (/doi-chieu) → mời cài ở đầu trang,
            trong dòng nội dung (không đè tiêu đề như bản `fixed`). Các trang khác: bản đáy ở layout. */}
        <InstallBanner trongTrang />
        {children}
        {dangChuyen && (
          <div
            className="fixed inset-x-0 bottom-0 top-14 lg:top-0 z-30 flex items-center justify-center"
            style={{ left: isDesktop ? 256 : 0, background: 'color-mix(in srgb, var(--surface-0) 72%, transparent)' }}
          >
            <JamaLoader />
          </div>
        )}
      </main>

      {/* Global Search Modal */}
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Notification Center */}
      <NotificationCenter />

      {/* Onboarding Checklist (first login) */}
      <OnboardingChecklist />
      <GuidedTour />

      {/* Trợ lý hỏi đáp — nút tròn góc phải (24/11/2026) */}
      <TroLyHoiDap />

      {/* Bottom nav mobile — thao tác chính trong tầm ngón cái */}
      <BottomNav perms={effectivePermissions} trangChinh={ROLE_MAIN_ROUTE[user?.role || '']} />

      {/* Nút «+» tạo nhanh (chỉ điện thoại) + bong bóng ghi chú `title` cho màn hình cảm ứng */}
      <TaoNhanh perms={effectivePermissions} user={user} />
      <ChamHienGhiChu />
    </div>
  );
}

function NavLink({ item, active, sub }: { item: NavItem; active: boolean; sub?: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 px-3 ${sub ? 'py-2' : 'py-2.5'} rounded-xl text-sm transition-colors duration-200 relative ${active ? '' : 'text-[var(--text-tertiary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]'}`}
      style={{
        background: active ? 'rgba(201,169,110,0.1)' : undefined,
        color: active ? 'var(--gold-400)' : undefined,
      }}
    >
      {active && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full" style={{ background: 'var(--gold-500)' }} />}
      {!sub && <span className="flex-shrink-0">{item.icon}</span>}
      <span className="font-medium">{item.label}</span>
    </Link>
  );
}

function AccountItem({ href, icon, label, hint }: { href: string; icon: string; label: string; hint?: string }) {
  return (
    <Link href={href} role="menuitem" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors hover:bg-[var(--surface-2)]" style={{ color: 'var(--text-primary)' }}>
      <LineIcon name={icon} size={16} color="var(--gold-400)" />
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{hint}</span>}
      </span>
    </Link>
  );
}
