"""JAMA HOME ERP Backend — FastAPI entry point."""

import asyncio
import contextlib
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import engine, Base

settings = get_settings()

# Sentry (tùy chọn): chỉ bật khi đặt SENTRY_DSN — không có thì bỏ qua êm.
if getattr(settings, "SENTRY_DSN", ""):
    try:
        import sentry_sdk
        sentry_sdk.init(dsn=settings.SENTRY_DSN, traces_sample_rate=0.1, environment=settings.APP_ENV)
        print("[OK] Sentry enabled")
    except ImportError:
        print("[WARN] SENTRY_DSN đặt rồi nhưng thiếu package sentry-sdk — pip install sentry-sdk")


async def _quet_lai_nfc_nen() -> None:
    """Nền (production): quét lại chuẩn hoá NFC MỘT lần sau deploy — dọn chữ tổ hợp mà bản
    CŨ (chưa có listener) ghi trong lúc migration a28 + khởi động (xem
    app/chuan_hoa_unicode.quet_lai_sau_deploy). Lỗi chỉ cảnh báo, không bao giờ làm sập app."""
    from app.chuan_hoa_unicode import quet_lai_sau_deploy

    try:
        kq = await quet_lai_sau_deploy()
    except Exception as e:  # noqa: BLE001 — cờ chưa ghi → lần khởi động sau thử lại
        print(f"[WARN] Quét lại chuẩn hoá NFC sau deploy lỗi (lần khởi động sau thử lại): {e}")
        return
    if kq is not None:
        print(f"[OK] Quét lại chuẩn hoá NFC sau deploy: {sum(kq.values())} dòng-cột ở {len(kq)} cột {kq}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """App startup/shutdown hooks."""
    # Security: ensure JWT secret is configured & strong
    _weak_secrets = {"change-me-to-a-random-64-char-string", "secret", "changeme"}
    if not settings.JWT_SECRET_KEY:
        print("[FATAL] JWT_SECRET_KEY is not set. Please set it in .env — refusing to start.")
        raise RuntimeError("JWT_SECRET_KEY must be set in environment")
    if settings.JWT_SECRET_KEY in _weak_secrets or len(settings.JWT_SECRET_KEY) < 32:
        print("[FATAL] JWT_SECRET_KEY is weak/placeholder. Generate a random 64-char string — refusing to start.")
        raise RuntimeError("JWT_SECRET_KEY must be a strong random value (>= 32 chars)")
    if settings.TELEGRAM_BOT_TOKEN and not settings.TELEGRAM_AUTH_SECRET:
        print("[WARN] TELEGRAM_AUTH_SECRET chưa đặt — /auth/telegram chỉ dựa rate-limit. Nên đặt bí mật chia sẻ với bot.")

    quet_lai_nfc: asyncio.Task | None = None
    if settings.APP_ENV == "production":
        # Production: start.sh/db_upgrade.py handles migrations before uvicorn starts.
        # Seed only if DB is empty (first boot) — seed_database is a no-op if users exist.
        from app.database import async_session
        from app.seed import seed_database, seed_vai_tro_phong_ban
        async with async_session() as db:
            try:
                await seed_database(db)
                # Chạy MỌI lần boot (idempotent) — DB prod có sẵn user nên
                # seed_database ở trên là no-op, riêng 4 vai trò phòng ban
                # (GĐ3) vẫn phải được bổ sung nếu còn thiếu.
                await seed_vai_tro_phong_ban(db)
                await db.commit()
            except Exception as e:
                print(f"[WARN] Seed error: {e}")
                await db.rollback()
        print(f"[OK] {settings.APP_NAME} started (production)")
        # Chuẩn hoá NFC (21/11/2026): chạy nền, tự chờ bản cũ tắt hẳn, có cờ nên chỉ một lần —
        # không làm chậm /health.
        quet_lai_nfc = asyncio.create_task(_quet_lai_nfc_nen())
    else:
        # Dev/test: run migrations + create_all + seed
        from app.models import User, Team, Lead, Activity, Project, Task, TaskActivity, Transaction, Commission, Payroll, SalaryAdvance  # noqa
        from app.models import Customer, Material, MaterialUsage  # noqa
        from app.models import SalaryGrade, FixedCost, VariableCost, CommissionStructure  # noqa
        from app.api.telegram_workflow import MaterialRequest  # noqa
        from app.models.contract import Contract  # noqa
        from app.models.quotation import Quotation  # noqa
        from app.models.notification import Notification, SystemSetting  # noqa
        from app.models.pricing import PriceItem  # noqa
        from app.models.audit import AuditLog  # noqa
        from app.models.attendance import AttendanceRecord  # noqa
        from app.models.approval import ApprovalRequest  # noqa
        from app.models.leave import LeaveBalance, LeaveRequest  # noqa
        from app.models.performance import KpiSnapshot, CoachingNote, ReviewCycle  # noqa
        from app.models.zalo import ZaloSession, ZaloGroup, ZaloMessage, ZaloSignal, ZaloStaff, ZaloDigest  # noqa
        from app.models.supplier import Supplier, SupplierQuote, PriceComparison  # noqa
        from app.models.estimation import Estimation, EstimationItem  # noqa
        from app.models.employee_profile import EmployeeProfile, EmployeeDocument  # noqa
        from app.models.handover import HandoverRecord  # noqa

        from app.migrate import run_migrations, stamp_head
        db_state = await run_migrations()

        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        if db_state == "fresh":
            # DB vừa được create_all dựng nguyên vẹn từ models — stamp head để
            # boot sau đi đường 'managed' thay vì chạy lại cả chuỗi migration.
            # Stamp FAIL mà chạy tiếp là hỏng ngầm VĨNH VIỄN: boot sau thấy có
            # bảng users nhưng không có version row → tưởng 'legacy' → stamp
            # baseline SAI trên schema đã mới nhất, migration tương lai không
            # bao giờ áp được nữa. Chết to, chết rõ ngay tại đây.
            if not await stamp_head():
                raise RuntimeError(
                    "Không stamp được alembic head cho DB mới dựng — sửa lỗi alembic "
                    "(xem log phía trên) rồi XÓA file DB (sqlite) để boot lại sạch, "
                    "hoặc chạy tay trong backend/: python -m alembic stamp head"
                )

        from app.database import async_session
        from app.seed import seed_database, seed_vai_tro_phong_ban
        async with async_session() as db:
            try:
                await seed_database(db)
                await seed_vai_tro_phong_ban(db)  # idempotent — thêm 4 vai trò phòng ban nếu thiếu
                await db.commit()
            except Exception as e:
                print(f"[WARN] Seed error: {e}")
                await db.rollback()

        print(f"[OK] {settings.APP_NAME} started (dev)")

    # ── Worker nhúng: chạy backup + job nền ngay trong tiến trình uvicorn ──
    # Railway prod chỉ chạy uvicorn (start.sh) → không có tiến trình worker
    # riêng → nhúng vòng lặp job nền vào lifespan để job định kỳ sống trên prod.
    # Chống chạy đôi: compose/VPS đặt EMBED_WORKER=false (đã có service worker
    # riêng); test đặt APP_ENV=test (không kích hoạt job nền trong pytest).
    worker_started = False
    if settings.EMBED_WORKER and settings.APP_ENV != "test":
        try:
            from app.worker import start_embedded
            await start_embedded()
            worker_started = True
            print("[OK] Worker nhúng đã chạy (backup + job nền)")
        except Exception as e:
            # Worker lỗi khi khởi động KHÔNG được giết app — chỉ log cảnh báo.
            print(f"[WARN] Không khởi động được worker nhúng: {e}")

    yield

    # Shutdown: lần quét NFC chưa xong thì huỷ (giao dịch rollback, cờ chưa ghi → lần sau quét lại)
    if quet_lai_nfc is not None and not quet_lai_nfc.done():
        quet_lai_nfc.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await quet_lai_nfc

    # Shutdown: dừng worker nhúng trước khi thoát (nếu đã chạy).
    if worker_started:
        try:
            from app.worker import stop_embedded
            await stop_embedded()
            print("[STOP] Worker nhúng đã dừng")
        except Exception as e:
            print(f"[WARN] Lỗi khi dừng worker nhúng: {e}")

    print(f"[STOP] {settings.APP_NAME} stopped")


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — list localhost (dev) + regex cho frontend Vercel (prod).
# allow_origin_regex khớp cả alias ổn định (frontend-jet-two-86) lẫn URL theo deployment
# (frontend-<hash>-jamacrm), nên không phải cập nhật CORS mỗi lần deploy frontend.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    # + tên miền chính thức crm.jamahome.vn (trỏ CNAME về Vercel — 07/08/2026)
    allow_origin_regex=r"https://(frontend-[a-z0-9-]+\.vercel\.app|crm\.jamahome\.vn)",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    # Phiên trượt: header gia hạn token phải được expose thì fetch() phía
    # frontend (khác origin) mới đọc được — thiếu dòng này là gia hạn câm lặng.
    expose_headers=["X-Phien-Moi"],
)

# Chuẩn hoá NFC chữ trong query string (21/11/2026): ô tìm kiếm gõ bằng bộ gõ «Unicode tổ
# hợp» vẫn khớp dữ liệu lưu dạng dựng sẵn — cho MỌI client (web, bot). Không đụng body
# (webhook ký HMAC trên byte gốc); chữ trong body chuẩn hoá tại chỗ so khớp.
from app.middleware.chuan_hoa_query import ChuanHoaQueryNFC  # noqa: E402

app.add_middleware(ChuanHoaQueryNFC)


# Security headers — áp cho mọi response
@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'"
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# Health check — lightweight liveness (no DB) so Railway healthcheck passes during cold start
@app.get("/health")
async def health():
    return {"status": "ok", "app": settings.APP_NAME}


# Readiness check — verifies DB connectivity
@app.get("/health/ready")
async def health_ready():
    from sqlalchemy import text
    from app.database import async_session
    try:
        async with async_session() as db:
            await db.execute(text("SELECT 1"))
    except Exception:
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=503, content={"status": "error", "app": settings.APP_NAME})
    return {"status": "ok", "app": settings.APP_NAME}


@app.get("/")
async def root():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "developer": "Dương Anh Thiện",
    }


# Register routers
from app.api.auth import router as auth_router
from app.api.leads import router as leads_router
from app.api.projects import router as projects_router
from app.api.dashboard import router as dashboard_router
from app.api.accounting import router as accounting_router
from app.api.ai import router as ai_router
from app.api.users import router as users_router
from app.api.customers import router as customers_router
from app.api.contracts import router as contracts_router
from app.api.quotations import router as quotations_router
from app.api.inventory import router as inventory_router
from app.api.pl import router as pl_router
from app.api.salary_grades import router as salary_grades_router
from app.api.fixed_costs import router as fixed_costs_router
from app.api.variable_costs import router as variable_costs_router
from app.api.commission_structures import router as commission_structures_router
from app.api.telegram_workflow import router as telegram_workflow_router
from app.api.notifications import router as notifications_router
from app.api.automation import router as automation_router
from app.api.ai_settings import router as ai_settings_router
from app.api.backup import router as backup_router
from app.api.instant_quote import router as instant_quote_router
from app.api.hr import router as hr_router
from app.api.kpi import router as kpi_router
from app.api.zalo import router as zalo_router
from app.api.portal import router as portal_router

app.include_router(auth_router, prefix="/api/v1")
app.include_router(leads_router, prefix="/api/v1")
app.include_router(projects_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1")
app.include_router(accounting_router, prefix="/api/v1")
app.include_router(ai_router, prefix="/api/v1")
app.include_router(users_router, prefix="/api/v1")
app.include_router(customers_router, prefix="/api/v1")
app.include_router(contracts_router, prefix="/api/v1")
app.include_router(quotations_router, prefix="/api/v1")
app.include_router(inventory_router, prefix="/api/v1")
app.include_router(pl_router, prefix="/api/v1")
app.include_router(salary_grades_router, prefix="/api/v1")
app.include_router(fixed_costs_router, prefix="/api/v1")
app.include_router(variable_costs_router, prefix="/api/v1")
app.include_router(commission_structures_router, prefix="/api/v1")
app.include_router(telegram_workflow_router, prefix="/api/v1")
app.include_router(notifications_router, prefix="/api/v1")
app.include_router(automation_router, prefix="/api/v1")
app.include_router(ai_settings_router, prefix="/api/v1")
app.include_router(backup_router, prefix="/api/v1")
app.include_router(instant_quote_router, prefix="/api/v1")
app.include_router(hr_router, prefix="/api/v1")
app.include_router(kpi_router, prefix="/api/v1")
app.include_router(zalo_router, prefix="/api/v1")
app.include_router(portal_router, prefix="/api/v1")

from app.api.feedback import router as feedback_router
app.include_router(feedback_router, prefix="/api/v1")

from app.api.audit import router as audit_router
app.include_router(audit_router, prefix="/api/v1")

from app.api.attendance import router as attendance_router
app.include_router(attendance_router, prefix="/api/v1")

from app.api.hr_profile import router as hr_profile_router
app.include_router(hr_profile_router, prefix="/api/v1")

from app.api.contract_templates import router as contract_templates_router
app.include_router(contract_templates_router, prefix="/api/v1")

from app.api.push import router as push_router
app.include_router(push_router, prefix="/api/v1")

from app.api.approvals import router as approvals_router
app.include_router(approvals_router, prefix="/api/v1")

from app.api.leaves import router as leaves_router
app.include_router(leaves_router, prefix="/api/v1")

from app.api.payroll import router as payroll_router
from app.api.suppliers import router as suppliers_router
from app.api.vat_tu import router as vat_tu_router
from app.api.gia_chuan_vat_tu import router as gia_chuan_vat_tu_router
from app.api.estimations import router as estimations_router
app.include_router(payroll_router, prefix="/api/v1")
app.include_router(suppliers_router, prefix="/api/v1")
app.include_router(vat_tu_router, prefix="/api/v1")
app.include_router(gia_chuan_vat_tu_router, prefix="/api/v1")
app.include_router(estimations_router, prefix="/api/v1")

# Bảng điều khiển Kinh doanh (13/10/2026) — đăng ký SAU dashboard_router để
# /dashboard/sales không bị route nào của dashboard bắt trước.
from app.api.sales_dashboard import router as sales_dashboard_router
app.include_router(sales_dashboard_router, prefix="/api/v1")

# Dữ liệu chung + Đối chiếu (20/11/2026) — cũng SAU dashboard_router như trên.
from app.api.du_lieu_chung import router as du_lieu_chung_router
app.include_router(du_lieu_chung_router, prefix="/api/v1")

# Kho ảnh công trình (Đợt 2, 23/10/2026).
from app.api.media import router as media_router
app.include_router(media_router, prefix="/api/v1")

# Chế độ thưởng + Hũ doanh số (23/10/2026).
from app.api.che_do_thuong import router as che_do_thuong_router
app.include_router(che_do_thuong_router, prefix="/api/v1")

# Cổng MCP cho trợ lý AI ngoài — Hermes, OpenMausBot… (05/12/2026). Ở gốc: POST /mcp.
from app.api.cong_mcp import router as mcp_router
app.include_router(mcp_router)
