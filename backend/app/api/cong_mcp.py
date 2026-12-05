"""Cổng MCP (Model Context Protocol) — trợ lý AI ngoài (Hermes, OpenMausBot, Claude…) tra cứu ERP.

Streamable HTTP không trạng thái: mỗi POST /mcp là một lời JSON-RPC, trả JSON (GET → 405,
không mở luồng SSE). Chỉ ĐỌC: công cụ gọi lại chính các GET /api/v1 ngay trong tiến trình
bằng mã của người cấp, nên phân quyền + phạm vi dữ liệu do đúng code REST sẵn có quyết —
ở đây không viết lại luật nào.
"""

import re
from functools import lru_cache
from urllib.parse import parse_qsl

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response

from app.chuan_hoa_unicode import nfc
from app.middleware.auth import PHAM_VI_MCP, decode_token, qua_cong_mcp
from app.services.nhap_nhan_su import bo_dau

router = APIRouter()

TIEN_TO = "/api/v1"
# Không đưa ra cổng MCP: khoá/bí mật (ai-settings, backup, push), cổng khách (portal),
# tệp nhị phân (media).
_CAM = {"ai-settings", "backup", "push", "portal", "media"}
_GIOI_HAN = 30_000  # ký tự mỗi lần trả; quá thì cắt và nhắc lọc hẹp lại
_PHIEN_BAN = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")

_HUONG_DAN = (
    "ERP JAMA — chỉ đọc. Dữ liệu đã lọc theo quyền của tài khoản cấp mã kết nối. "
    "Gọi erp_tra_cuu('/auth/me') để biết mình đang mang danh ai, vai trò gì; "
    "erp_muc_luc(tu_khoa) để tìm đường dẫn; erp_tra_cuu(duong_dan, tham_so) để lấy dữ liệu. "
    "HTTP 403 = tài khoản không có quyền xem — báo lại người dùng, đừng thử đường khác."
)

CONG_CU = [
    {
        "name": "erp_muc_luc",
        "description": (
            "Liệt kê các đường dẫn tra cứu của ERP JAMA (lead, khách hàng, dự án, báo giá, "
            "hợp đồng, vật tư, nhà cung cấp, KPI, nhân sự, kế toán…), kèm mô tả và tham số lọc. "
            "Dùng trước erp_tra_cuu khi chưa biết đường dẫn."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "tu_khoa": {
                    "type": "string",
                    "description": "Từ khoá lọc, có dấu hay không dấu đều được (vd: lead, vật tư, kpi). Bỏ trống = tất cả.",
                }
            },
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "erp_tra_cuu",
        "description": (
            "Đọc dữ liệu ERP JAMA theo một đường dẫn lấy từ erp_muc_luc. Trả JSON. "
            "Chỗ {…} trong đường dẫn thay bằng mã (id) thật lấy từ lần tra trước."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "duong_dan": {"type": "string", "description": "Vd: /leads, /projects/{id}, /auth/me"},
                "tham_so": {"type": "object", "description": "Tham số lọc (mục [lọc: …] trong mục lục), vd {\"search\": \"Nguyễn\", \"limit\": 20}"},
            },
            "required": ["duong_dan"],
        },
        "annotations": {"readOnlyHint": True},
    },
]


@lru_cache(maxsize=1)
def _muc_luc(app) -> list[tuple[re.Pattern, str, str]]:
    """(mẫu khớp đường dẫn, dòng mô tả, dòng không dấu để tìm) của từng GET được phép."""
    out = []
    for path, ops in app.openapi()["paths"].items():
        get = ops.get("get")
        duong = path.removeprefix(TIEN_TO).rstrip("/")
        if not get or not duong.startswith("/") or duong == path or duong.split("/")[1] in _CAM:
            continue
        mo_ta = (get.get("description") or get.get("summary") or "").strip().split("\n")[0]
        loc = [p["name"] for p in get.get("parameters", []) if p.get("in") == "query"]
        dong = f"{duong} — {mo_ta}" + (f" [lọc: {', '.join(loc)}]" if loc else "")
        mau = re.compile(re.sub(r"\\\{.*?\\\}", "[^/]+", re.escape(duong)))
        out.append((mau, dong, bo_dau(dong)))
    return out


def _tim_muc_luc(app, args: dict) -> str:
    tu = bo_dau(nfc(str(args.get("tu_khoa") or ""))).split()
    dong = [d for _, d, khong_dau in _muc_luc(app) if all(t in khong_dau for t in tu)]
    return "\n".join(dong) or "Không có đường dẫn nào khớp — thử từ khoá ngắn hơn, hoặc bỏ trống để xem tất cả."


async def _tra_cuu(request: Request, ma: str, args: dict) -> tuple[str, bool]:
    """→ (nội dung, có lỗi không)."""
    duong, _, qs = nfc(str(args.get("duong_dan") or "")).strip().partition("?")
    duong = "/" + duong.removeprefix(TIEN_TO).strip("/")
    # Chỉ đường dẫn có trong mục lục; ".." và "%" bị chặn để không lách sang nhánh cấm.
    if ".." in duong or "%" in duong or not any(m.fullmatch(duong) for m, _, _ in _muc_luc(request.app)):
        return "Đường dẫn không có trong mục lục — gọi erp_muc_luc để xem đường dẫn hợp lệ.", True
    tham_so = dict(parse_qsl(qs))
    them = args.get("tham_so")
    if isinstance(them, dict):
        tham_so.update({k: v for k, v in them.items() if v is not None})
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=request.app, raise_app_exceptions=False),
        base_url="http://erp",
        follow_redirects=True,
    ) as c:
        r = await c.get(TIEN_TO + duong, params=tham_so, headers={"Authorization": f"Bearer {ma}"})
    if "application/json" not in r.headers.get("content-type", ""):
        return f"HTTP {r.status_code}: không phải dữ liệu JSON (tệp/CSV) — mở trên web ERP.", True
    text = r.text
    if len(text) > _GIOI_HAN:
        text = text[:_GIOI_HAN] + "\n…[đã cắt bớt — thêm tham số lọc hoặc limit nhỏ hơn]"
    return (text if r.is_success else f"HTTP {r.status_code}: {text}"), not r.is_success


def _loi(ma_so, code: int, message: str) -> JSONResponse:
    return JSONResponse({"jsonrpc": "2.0", "id": ma_so, "error": {"code": code, "message": message}})


@router.post("/mcp", include_in_schema=False)
async def cong_mcp(request: Request):
    ma = request.headers.get("authorization", "")
    ma = ma[7:].strip() if ma[:7].lower() == "bearer " else ""
    co = qua_cong_mcp.set(True)
    try:
        if not ma or decode_token(ma).get("pv") != PHAM_VI_MCP:
            raise HTTPException(
                status_code=401,
                detail="Cần mã kết nối MCP do quản trị viên ERP cấp",
                headers={"WWW-Authenticate": "Bearer"},
            )
        try:
            tin = await request.json()
        except ValueError:
            return _loi(None, -32700, "Parse error")
        if not isinstance(tin, dict):
            return _loi(None, -32600, "Không nhận lô (batch) JSON-RPC")
        if "id" not in tin or "method" not in tin:
            return Response(status_code=202)  # thông báo từ client — không cần đáp
        ma_so, ten, ts = tin["id"], tin["method"], tin.get("params")
        if not isinstance(ts, dict):
            ts = {}

        if ten == "initialize":
            pb = ts.get("protocolVersion")
            kq = {
                "protocolVersion": pb if pb in _PHIEN_BAN else _PHIEN_BAN[0],
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "jama-erp", "version": "1.0.0"},
                "instructions": _HUONG_DAN,
            }
        elif ten == "ping":
            kq = {}
        elif ten == "tools/list":
            kq = {"tools": CONG_CU}
        elif ten == "tools/call":
            a = ts.get("arguments")
            if not isinstance(a, dict):
                a = {}
            if ts.get("name") == "erp_muc_luc":
                text, loi = _tim_muc_luc(request.app, a), False
            elif ts.get("name") == "erp_tra_cuu":
                text, loi = await _tra_cuu(request, ma, a)
            else:
                return _loi(ma_so, -32602, f"Không có công cụ {ts.get('name')}")
            kq = {"content": [{"type": "text", "text": text}], "isError": loi}
        else:
            return _loi(ma_so, -32601, f"Method not found: {ten}")
        return JSONResponse({"jsonrpc": "2.0", "id": ma_so, "result": kq})
    finally:
        qua_cong_mcp.reset(co)
