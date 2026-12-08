"""Local Futu OpenD US-equity deal sync bridge for Xelboard."""

import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from futu import OpenSecTradeContext, RET_OK, TrdEnv, TrdMarket


def load_env_local() -> None:
    env_path = Path.cwd() / ".env.local"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def normalize_time(raw_time: object) -> str:
    text = str(raw_time or "").strip()
    for fmt in ("%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime(text, fmt).replace(tzinfo=timezone.utc)
            return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            continue
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def map_side(trd_side: object) -> str | None:
    s = str(trd_side or "").upper()
    if "BUY" in s:
        return "BUY"
    if "SELL" in s:
        return "SELL"
    return None


def main() -> int:
    load_env_local()

    host = os.environ.get("FUTU_OPEND_HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = int(os.environ.get("FUTU_OPEND_PORT", "11111").strip() or "11111")
    trd_env_name = os.environ.get("FUTU_TRD_ENV", "REAL").strip().upper()
    trd_env = TrdEnv.SIMULATE if trd_env_name == "SIMULATE" else TrdEnv.REAL
    days = int(os.environ.get("FUTU_DAYS", "90").strip() or "90")
    app_url = (os.environ.get("JOURNAL_APP_URL", "http://localhost:3000").strip() or "http://localhost:3000").rstrip("/")
    sync_token = os.environ.get("SYNC_TOKEN", "dev-sync-token").strip() or "dev-sync-token"

    end_dt = datetime.now()
    start_dt = end_dt - timedelta(days=days)
    start_str = start_dt.strftime("%Y-%m-%d")
    end_str = end_dt.strftime("%Y-%m-%d")

    trd_ctx = None
    try:
        trd_ctx = OpenSecTradeContext(
            filter_trdmarket=TrdMarket.US,
            host=host,
            port=port,
        )

        deals_by_id: dict[str, dict] = {}

        ret_hist, hist_df = trd_ctx.history_deal_list_query(
            start=start_str,
            end=end_str,
            trd_env=trd_env,
        )
        if ret_hist == RET_OK and hist_df is not None and not hist_df.empty:
            for row in hist_df.to_dict("records"):
                deal_id = str(row.get("deal_id") or "").strip()
                if deal_id:
                    deals_by_id[deal_id] = row
        elif ret_hist != RET_OK:
            print(f"[Futu] Warning querying history deals: {hist_df}", file=sys.stderr)

        ret_today, today_df = trd_ctx.deal_list_query(trd_env=trd_env)
        if ret_today == RET_OK and today_df is not None and not today_df.empty:
            for row in today_df.to_dict("records"):
                deal_id = str(row.get("deal_id") or "").strip()
                if deal_id:
                    deals_by_id[deal_id] = row
        elif ret_today != RET_OK:
            print(f"[Futu] Warning querying today deals: {today_df}", file=sys.stderr)

        fills: list[dict] = []
        for deal_id, row in deals_by_id.items():
            code = str(row.get("code") or "").strip().upper()
            ticker = code[3:] if code.startswith("US.") else code
            side = map_side(row.get("trd_side"))
            qty = float(row.get("qty") or 0)
            price = float(row.get("price") or 0)
            if not ticker or not side or qty <= 0 or price <= 0:
                continue

            fills.append(
                {
                    "externalFillId": f"futu-{deal_id}",
                    "broker": "Futu",
                    "ticker": ticker,
                    "side": side,
                    "quantity": qty,
                    "price": price,
                    "commission": 0,
                    "executedAt": normalize_time(row.get("create_time")),
                }
            )

        payload = json.dumps({"broker": "Futu", "fills": fills}).encode("utf-8")
        req = urllib.request.Request(
            f"{app_url}/api/sync",
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {sync_token}",
            },
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            print(f"[Futu] {body.get('message', 'Sync complete.')}")
        return 0
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="ignore")
        print(f"[Futu] Journal API HTTP {err.code}: {detail}", file=sys.stderr)
        return 1
    except Exception as err:
        print(f"[Futu] Sync failed: {err}", file=sys.stderr)
        return 1
    finally:
        if trd_ctx is not None:
            trd_ctx.close()


if __name__ == "__main__":
    raise SystemExit(main())
