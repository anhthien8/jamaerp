"""Cổng MCP: mã kết nối riêng, chỉ đọc, đi qua đúng phân quyền REST."""

import json

import pytest

from app.middleware.auth import create_mcp_token
from tests.conftest import auth_header


def _ma(user) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_mcp_token(user)}"}


async def _goi(client, user, method, params=None):
    r = await client.post(
        "/mcp", headers=_ma(user), json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    )
    assert r.status_code == 200, r.text
    return r.json()


async def _cong_cu(client, user, ten, **args):
    kq = (await _goi(client, user, "tools/call", {"name": ten, "arguments": args}))["result"]
    return kq["content"][0]["text"], kq["isError"]


@pytest.mark.asyncio
async def test_bat_tay_va_danh_sach_cong_cu(client, admin_user):
    kq = (await _goi(client, admin_user, "initialize", {"protocolVersion": "2025-06-18"}))["result"]
    assert kq["protocolVersion"] == "2025-06-18" and "tools" in kq["capabilities"]
    ten = [c["name"] for c in (await _goi(client, admin_user, "tools/list"))["result"]["tools"]]
    assert ten == ["erp_muc_luc", "erp_tra_cuu"]
    # Thông báo (không có id) → 202, không thân.
    r = await client.post("/mcp", headers=_ma(admin_user), json={"jsonrpc": "2.0", "method": "notifications/initialized"})
    assert r.status_code == 202
    assert (await _goi(client, admin_user, "khong/co"))["error"]["code"] == -32601


@pytest.mark.asyncio
async def test_chi_nhan_ma_mcp_va_ma_mcp_chi_dung_o_cong_mcp(client, admin_user):
    tin = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    assert (await client.post("/mcp", json=tin)).status_code == 401
    # Token đăng nhập thường không mở được cổng MCP…
    assert (await client.post("/mcp", headers=auth_header(admin_user), json=tin)).status_code == 401
    # …và mã MCP không gọi thẳng REST được (kể cả ngay sau một lời gọi qua cổng).
    await _cong_cu(client, admin_user, "erp_tra_cuu", duong_dan="/auth/me")
    assert (await client.get("/api/v1/auth/me", headers=_ma(admin_user))).status_code == 401
    assert (await client.post("/api/v1/auth/mcp-token", headers=_ma(admin_user))).status_code == 401


@pytest.mark.asyncio
async def test_tra_cuu_mang_danh_nguoi_cap_ma(client, admin_user, sales_user):
    text, loi = await _cong_cu(client, sales_user, "erp_tra_cuu", duong_dan="/api/v1/auth/me?x=1")
    assert not loi and json.loads(text)["email"] == sales_user.email
    # Phân quyền REST giữ nguyên: sale không xem được nhật ký hệ thống, admin thì được.
    text, loi = await _cong_cu(client, sales_user, "erp_tra_cuu", duong_dan="/audit-logs")
    assert loi and text.startswith("HTTP 403")
    _, loi = await _cong_cu(client, admin_user, "erp_tra_cuu", duong_dan="/audit-logs", tham_so={"limit": 5})
    assert not loi


@pytest.mark.asyncio
async def test_nhanh_cam_va_duong_la_bi_chan(client, admin_user):
    for duong in ("/ai-settings", "/ai-settings/my-key", "/backup/settings", "/leads/../ai-settings", "/khong-co"):
        text, loi = await _cong_cu(client, admin_user, "erp_tra_cuu", duong_dan=duong)
        assert loi and "mục lục" in text, duong
    # Tệp/CSV không trả qua MCP.
    text, loi = await _cong_cu(client, admin_user, "erp_tra_cuu", duong_dan="/leads/export")
    assert loi


@pytest.mark.asyncio
async def test_muc_luc_tim_khong_dau(client, admin_user):
    tat_ca, _ = await _cong_cu(client, admin_user, "erp_muc_luc")
    assert "/leads" in tat_ca and "ai-settings" not in tat_ca and "/backup" not in tat_ca
    text, _ = await _cong_cu(client, admin_user, "erp_muc_luc", tu_khoa="Vật tư")
    assert "/vat-tu" in text and "/leads —" not in text


@pytest.mark.asyncio
async def test_chi_admin_cap_duoc_ma(client, admin_user, sales_user):
    assert (await client.post("/api/v1/auth/mcp-token", headers=auth_header(sales_user))).status_code == 403
    r = await client.post("/api/v1/auth/mcp-token", headers=auth_header(admin_user))
    assert r.status_code == 200
    r2 = await client.post(
        "/mcp", headers={"Authorization": f"Bearer {r.json()['token']}"},
        json={"jsonrpc": "2.0", "id": 1, "method": "ping"},
    )
    assert r2.status_code == 200 and r2.json()["result"] == {}
