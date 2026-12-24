"""Checks Aurax for new purchases and prints an alert for each one.

Run by Hermes as a script-only scheduled job (no AI involved):

    hermes cron create "every 5m" --no-agent --script aurax_purchases_poll.py \
        --deliver whatsapp:<Aurax group id> --name aurax-purchases

Hermes delivers whatever this prints, exactly as printed, and stays silent when
it prints nothing. A non-zero exit would make Hermes send an error notice every
five minutes, so this always exits 0 and reports trouble itself, once.

Standard library only. Config and state live in ~/.hermes/admin_bridge/.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

BRIDGE_DIR = os.path.join(
    os.environ.get("HERMES_HOME") or os.path.expanduser("~/.hermes"), "admin_bridge"
)
ENV_PATH = os.path.join(BRIDGE_DIR, "aurax.env")
STATE_PATH = os.path.join(BRIDGE_DIR, "aurax_purchases_state.json")

DEFAULT_BASE_URL = "http://127.0.0.1:3000"
REQUEST_TIMEOUT_SECONDS = 15
# How many reported ids to remember. The cursor is moved back one second on
# every run (see next_state), so the same rows come back and must be skipped.
SEEN_LIMIT = 300
# Consecutive failed checks before saying so in the group: 6 x 5 min = 30 min.
FAILURES_BEFORE_WARNING = 6

# Currencies whose minor unit is not a hundredth.
ZERO_DECIMAL = {"JPY", "KRW", "VND", "CLP", "ISK", "HUF", "TWD", "UGX", "PYG", "XAF", "XOF"}
THREE_DECIMAL = {"KWD", "BHD", "OMR", "JOD", "TND"}

HEADINGS = {
    "membership": "💰 *New purchase*",
    "coins": "🪙 *Coin pack sold*",
    "store_new": "💰 *New purchase*",
    "store_renewal": "🔁 *Renewal*",
    "store_one_time": "💰 *New purchase*",
    "upi_claim": "🔎 *UPI payment to check*",
}
SOURCES = {
    "paddle": "Paddle",
    "upi": "UPI",
    "play_store": "Play Store",
    "app_store": "App Store",
    "store": "In-app purchase",
}


def format_amount(amount_minor, currency):
    if amount_minor is None or not currency:
        return None
    digits = 0 if currency in ZERO_DECIMAL else 3 if currency in THREE_DECIMAL else 2
    return f"{currency} {amount_minor / 10 ** digits:.{digits}f}"


def format_purchase(purchase: dict) -> str:
    amount = format_amount(purchase.get("amountMinor"), purchase.get("currency"))
    source = SOURCES.get(purchase.get("source"), "Purchase")
    return "\n".join([
        HEADINGS.get(purchase.get("kind"), "💰 *New purchase*"),
        f"{purchase.get('buyer') or 'Unknown user'} {'says they paid for' if purchase.get('kind') == 'upi_claim' else 'bought'} *{purchase.get('product') or 'a plan'}*",
        f"{amount} · {source}" if amount else f"{source} (amount not reported)",
    ])


def select_new(purchases: list, seen: list) -> list:
    """Purchases not reported yet, oldest first so they read in order."""
    known = set(seen)
    fresh = [p for p in purchases if p.get("id") and p["id"] not in known]
    return sorted(fresh, key=lambda p: (p.get("at") or "", p["id"]))


def _parse_time(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _format_time(value: datetime) -> str:
    return value.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{value.microsecond // 1000:03d}Z"


def next_state(state: dict, purchases: list, reported: list) -> dict:
    """State after a successful check."""
    after = state["after"]
    times = [p["at"] for p in purchases if p.get("at")]
    if times:
        # One second behind the newest row: the API returns rows strictly after
        # the cursor, so two purchases in the same instant could otherwise hide
        # one another. The seen list drops the repeats.
        newest = max(_parse_time(t) for t in times)
        after = _format_time(max(newest - timedelta(seconds=1), _parse_time(state["after"])))
    seen = (list(state.get("seen", [])) + [p["id"] for p in reported])[-SEEN_LIMIT:]
    return {"after": after, "seen": seen, "failures": 0, "warned": False, "ever_ok": True}


def failure_notice(state: dict):
    """Returns (new_state, text to print or None) after a failed check."""
    failures = int(state.get("failures", 0)) + 1
    new_state = {**state, "failures": failures}
    # Before the first success the route may simply not be deployed yet.
    if state.get("ever_ok") and not state.get("warned") and failures >= FAILURES_BEFORE_WARNING:
        new_state["warned"] = True
        minutes = failures * 5
        return new_state, f"⚠️ Aurax purchase check has been failing for {minutes} minutes. Purchases are not affected; alerts will catch up when it recovers."
    return new_state, None


def read_env(path: str) -> dict:
    values = {}
    try:
        with open(path, encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, value = line.split("=", 1)
                    values[key.strip()] = value.strip().strip('"').strip("'")
    except FileNotFoundError:
        pass
    return values


def load_state(path: str, now: datetime) -> dict:
    try:
        with open(path, encoding="utf-8") as handle:
            state = json.load(handle)
        _parse_time(state["after"])
        return state
    except (FileNotFoundError, ValueError, KeyError, TypeError):
        # First run: start from now, so the history is not replayed into chat.
        return {"after": _format_time(now), "seen": [], "failures": 0, "warned": False, "ever_ok": False}


def save_state(path: str, state: dict) -> None:
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    temp = f"{path}.tmp"
    with open(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as handle:
        json.dump(state, handle)
    os.replace(temp, path)


def fetch_purchases(base_url: str, key: str, after: str) -> list:
    query = urllib.parse.urlencode({"after": after, "limit": 100, "claims": 1})
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}/internal/bot/purchases?{query}",
        headers={"Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        payload = json.load(response)
    purchases = payload.get("purchases")
    if not isinstance(purchases, list):
        raise ValueError("unexpected response shape")
    return purchases


def run(now: datetime, env_path: str = ENV_PATH, state_path: str = STATE_PATH, fetch=fetch_purchases) -> str:
    """One check. Returns the text to deliver ('' for nothing)."""
    env = read_env(env_path)
    key = env.get("AURAX_BOT_API_KEY", "")
    if not key:
        return ""  # not set up yet

    state = load_state(state_path, now)
    try:
        purchases = fetch(env.get("AURAX_BOT_URL") or DEFAULT_BASE_URL, key, state["after"])
    except (urllib.error.URLError, OSError, ValueError):
        state, notice = failure_notice(state)
        save_state(state_path, state)
        return notice or ""

    fresh = select_new(purchases, state.get("seen", []))
    lines = [format_purchase(p) for p in fresh]
    if state.get("warned"):
        lines.insert(0, "✅ Aurax purchase check is working again.")
    save_state(state_path, next_state(state, purchases, fresh))
    return "\n\n".join(lines)


if __name__ == "__main__":
    try:
        output = run(datetime.now(timezone.utc))
    except Exception:  # never let Hermes see a failure exit; stay quiet instead
        output = ""
    if output:
        sys.stdout.write(output + "\n")
    sys.exit(0)
