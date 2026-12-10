"""Local Futu OpenD US-equity deal & active stop-order sync bridge for Xelboard."""

import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from futu import Currency, OpenSecTradeContext, RET_OK, TrdEnv, TrdMarket

ACTIVE_ORDER_STATUSES = {"SUBMITTED", "SUBMITTING", "WAITING_SUBMIT", "FILLED_PART"}
HISTORICAL_STOP_STATUSES = {
    "FILLED_ALL",
    "FILLED_PART",
    "CANCELLED_ALL",
    "CANCELLED_PART",
    "SUBMITTED",
    "SUBMITTING",
    "WAITING_SUBMIT",
}
STOP_ORDER_TYPES = {
    "STOP",
    "STOP_LIMIT",
    "TRAILING_STOP",
    "TRAILING_STOP_LIMIT",
    "MARKET_IF_TOUCHED",
    "LIMIT_IF_TOUCHED",
}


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


def parse_futu_datetime(raw_time: object) -> datetime | None:
    text = str(raw_time or "").strip()
    for fmt in ("%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(text, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def map_side(trd_side: object) -> str | None:
    s = str(trd_side or "").upper()
    if "BUY" in s:
        return "BUY"
    if "SELL" in s:
        return "SELL"
    return None


def strip_us_prefix(code: object) -> str:
    raw = str(code or "").strip().upper()
    return raw[3:] if raw.startswith("US.") else raw


def main() -> int:
    load_env_local()

    host = os.environ.get("FUTU_OPEND_HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = int(os.environ.get("FUTU_OPEND_PORT", "11111").strip() or "11111")
    trd_env_name = os.environ.get("FUTU_TRD_ENV", "REAL").strip().upper()
    trd_env = TrdEnv.SIMULATE if trd_env_name == "SIMULATE" else TrdEnv.REAL
    start_str = os.environ.get("FUTU_START_DATE", "").strip()
    start_dt = (
        datetime.strptime(start_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        if start_str
        else None
    )
    query_start = start_str or "2020-01-01"
    end_str = datetime.now().strftime("%Y-%m-%d")
    app_url = (
        os.environ.get("JOURNAL_APP_URL", "http://localhost:3000").strip()
        or "http://localhost:3000"
    ).rstrip("/")
    sync_token = os.environ.get("SYNC_TOKEN", "dev-sync-token").strip() or "dev-sync-token"

    trd_ctx = None
    try:
        trd_ctx = OpenSecTradeContext(
            filter_trdmarket=TrdMarket.US,
            host=host,
            port=port,
        )

        deals_by_id: dict[str, dict] = {}

        ret_hist, hist_df = trd_ctx.history_deal_list_query(
            start=query_start,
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
            ticker = strip_us_prefix(row.get("code"))
            side = map_side(row.get("trd_side"))
            qty = float(row.get("qty") or 0)
            price = float(row.get("price") or 0)
            exec_dt = parse_futu_datetime(row.get("create_time")) or datetime.now(timezone.utc)
            if start_dt and exec_dt < start_dt:
                continue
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
                    "executedAt": exec_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
            )

        open_stops: dict[str, float] = {}
        ret_orders, orders_df = trd_ctx.order_list_query(trd_env=trd_env)
        if ret_orders == RET_OK and orders_df is not None and not orders_df.empty:
            for row in orders_df.to_dict("records"):
                status = str(row.get("order_status") or "").upper()
                otype = str(row.get("order_type") or "").upper()
                if status not in ACTIVE_ORDER_STATUSES or otype not in STOP_ORDER_TYPES:
                    continue
                ticker = strip_us_prefix(row.get("code"))
                aux_val = row.get("aux_price")
                px_val = row.get("price")
                stop_px = float(aux_val) if aux_val not in (None, "", "N/A") and float(aux_val or 0) > 0 else float(px_val or 0)
                if ticker and stop_px > 0:
                    open_stops[ticker] = stop_px
        elif ret_orders != RET_OK:
            print(f"[Futu] Warning querying active orders: {orders_df}", file=sys.stderr)

        historical_stops: list[dict] = []
        ret_hist_orders, hist_orders_df = trd_ctx.history_order_list_query(
            start=query_start,
            end=end_str,
            trd_env=trd_env,
        )
        if (
            ret_hist_orders == RET_OK
            and hist_orders_df is not None
            and not hist_orders_df.empty
        ):
            for row in hist_orders_df.to_dict("records"):
                status = str(row.get("order_status") or "").upper()
                otype = str(row.get("order_type") or "").upper()
                if (
                    status not in HISTORICAL_STOP_STATUSES
                    or otype not in STOP_ORDER_TYPES
                ):
                    continue
                ticker = strip_us_prefix(row.get("code"))
                aux_val = row.get("aux_price")
                px_val = row.get("price")
                stop_px = (
                    float(aux_val)
                    if aux_val not in (None, "", "N/A") and float(aux_val or 0) > 0
                    else float(px_val or 0)
                )
                created_dt = parse_futu_datetime(row.get("create_time"))
                if ticker and stop_px > 0 and created_dt is not None:
                    historical_stops.append(
                        {
                            "ticker": ticker,
                            "stopPrice": stop_px,
                            "createdAt": created_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
                            "status": status,
                        }
                    )
            historical_stops.sort(key=lambda item: str(item["createdAt"]))
        elif ret_hist_orders != RET_OK:
            print(
                f"[Futu] Warning querying historical orders: {hist_orders_df}",
                file=sys.stderr,
            )

        live_prices: dict[str, float] = {}
        ret_pos, pos_df = trd_ctx.position_list_query(trd_env=trd_env)
        if ret_pos == RET_OK and pos_df is not None and not pos_df.empty:
            for row in pos_df.to_dict("records"):
                ticker = strip_us_prefix(row.get("code"))
                qty = float(row.get("qty") or 0)
                nom_px = row.get("nominal_price")
                if ticker and abs(qty) > 0 and nom_px not in (None, "", "N/A"):
                    val = float(nom_px)
                    if val > 0:
                        live_prices[ticker] = val
        elif ret_pos != RET_OK:
            print(f"[Futu] Warning querying positions: {pos_df}", file=sys.stderr)

        account_equity: float | None = None
        ret_acc, acc_df = trd_ctx.accinfo_query(trd_env=trd_env, currency=Currency.USD)
        if ret_acc == RET_OK and acc_df is not None and not acc_df.empty:
            raw_assets = acc_df.iloc[0].get("total_assets")
            if raw_assets not in (None, "", "N/A"):
                val = float(raw_assets)
                if val > 0:
                    account_equity = val
        elif ret_acc != RET_OK:
            print(f"[Futu] Warning querying account info: {acc_df}", file=sys.stderr)

        payload_dict: dict[str, object] = {
            "broker": "Futu",
            "fills": fills,
            "openStops": open_stops,
            "historicalStops": historical_stops,
            "livePrices": live_prices,
        }
        if start_str:
            payload_dict["pruneBefore"] = f"{start_str}T00:00:00Z"
        if account_equity is not None:
            payload_dict["accountEquity"] = account_equity

        payload = json.dumps(payload_dict).encode("utf-8")
        req = urllib.request.Request(
            f"{app_url}/api/sync",
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {sync_token}",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            eq_note = f", USD equity: ${account_equity:,.2f}" if account_equity else ""
            print(
                f"[Futu] {body.get('message', 'Sync complete.')} (Active stops: {len(open_stops)}{eq_note})"
            )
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
