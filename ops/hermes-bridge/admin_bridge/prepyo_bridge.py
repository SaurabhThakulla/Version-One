"""Prepyo's payment and issue queues on WhatsApp.

Two callers share this module:

  * prepyo_poll.py, run by Hermes every few minutes with no AI: finds payment
    requests and issue reports that have not been announced yet and posts each
    one to the Prepyo WhatsApp group.
  * the admin_bridge plugin: the /ok, /no, /reply, /done and /pending commands,
    which Hermes runs directly, without the model.

Everything goes through Prepyo's /api/v1/bot routes, which are the dashboard's
own review handlers behind a shared key. Nothing here decides anything about a
payment; it only carries the admin's decision.

Standard library only. Config and state live in ~/.hermes/admin_bridge/.
"""

from __future__ import annotations

import contextlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

BRIDGE_DIR = os.path.join(
    os.environ.get("HERMES_HOME") or os.path.expanduser("~/.hermes"), "admin_bridge"
)
ENV_PATH = os.path.join(BRIDGE_DIR, "prepyo.env")
STATE_PATH = os.path.join(BRIDGE_DIR, "prepyo_state.json")
GROUPS_PATH = os.path.join(BRIDGE_DIR, "groups.json")
TMP_DIR = os.path.join(BRIDGE_DIR, "tmp")

DEFAULT_WHATSAPP_BRIDGE_URL = "http://127.0.0.1:3010"
REQUEST_TIMEOUT_SECONDS = 20
# Consecutive failed checks before saying so in the group: 6 x 5 min = 30 min.
FAILURES_BEFORE_WARNING = 6
# Closed items are kept this long so a late "/ok P12" gets a useful answer.
CLOSED_ITEMS_KEPT = 200
QUOTE_LIMIT = 700

PROOF_EXTENSIONS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}

CODE_PATTERN = re.compile(r"^([PR])-?(\d+)$", re.IGNORECASE)


class BridgeError(Exception):
    """A request that Prepyo or the WhatsApp bridge refused or could not serve."""

    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.status = status


# --------------------------------------------------------------------------- config


def read_env(path: str = ENV_PATH) -> dict:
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


def prepyo_group(path: str = GROUPS_PATH):
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle).get("prepyo")
    except (FileNotFoundError, ValueError):
        return None


# --------------------------------------------------------------------------- HTTP


def _request(method: str, url: str, headers: dict, body=None, raw: bool = False):
    data = None
    headers = dict(headers)
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            payload = response.read()
            if raw:
                return payload, response.headers.get_content_type()
            return json.loads(payload or b"{}")
    except urllib.error.HTTPError as error:
        message = f"HTTP {error.code}"
        with contextlib.suppress(Exception):
            detail = json.loads(error.read() or b"{}").get("error")
            if isinstance(detail, dict) and detail.get("message"):
                message = str(detail["message"])
            elif isinstance(detail, str) and detail:
                message = detail
        raise BridgeError(message, error.code) from None
    except (urllib.error.URLError, OSError, ValueError) as error:
        raise BridgeError(f"could not reach the server ({type(error).__name__})") from None


class PrepyoClient:
    def __init__(self, base_url: str, key: str, request=_request):
        self.base = base_url.rstrip("/") + "/api/v1/bot"
        self.headers = {"Authorization": f"Bearer {key}"}
        self._request = request

    def pending_payments(self) -> list:
        return self._request("GET", f"{self.base}/payments?status=pending&limit=100", self.headers).get("payments") or []

    def payment_proof(self, payment_id: str):
        return self._request("GET", f"{self.base}/payments/{urllib.parse.quote(payment_id)}/proof", self.headers, raw=True)

    def review_payment(self, payment_id: str, approve: bool, note: str = "") -> dict:
        return self._request("PATCH", f"{self.base}/payments/{urllib.parse.quote(payment_id)}/review",
                             self.headers, {"approve": approve, "note": note})

    def open_reports(self) -> list:
        return self._request("GET", f"{self.base}/reports?status=open&limit=100", self.headers).get("reports") or []

    def report(self, report_id: str) -> dict:
        return self._request("GET", f"{self.base}/reports/{urllib.parse.quote(report_id)}", self.headers).get("report") or {}

    def reply_report(self, report_id: str, message: str, resolve: bool = False) -> dict:
        return self._request("POST", f"{self.base}/reports/{urllib.parse.quote(report_id)}/replies",
                             self.headers, {"message": message, "resolve": resolve})

    def resolve_report(self, report_id: str) -> dict:
        return self._request("PATCH", f"{self.base}/reports/{urllib.parse.quote(report_id)}/resolve", self.headers)


class WhatsAppSender:
    """Posts through the local Hermes WhatsApp bridge, which owns the session."""

    def __init__(self, bridge_url: str, chat_id: str, request=_request):
        self.url = bridge_url.rstrip("/")
        self.chat_id = chat_id
        self._request = request

    def text(self, message: str) -> None:
        self._request("POST", f"{self.url}/send", {}, {"chatId": self.chat_id, "message": message})

    def image(self, path: str, caption: str) -> None:
        self._request("POST", f"{self.url}/send-media", {},
                      {"chatId": self.chat_id, "filePath": path, "mediaType": "image", "caption": caption})


# --------------------------------------------------------------------------- state


def empty_state() -> dict:
    return {"next": {"P": 1, "R": 1}, "items": {}, "primed": False, "failures": 0, "warned": False}


def load_state(path: str = STATE_PATH) -> dict:
    try:
        with open(path, encoding="utf-8") as handle:
            state = json.load(handle)
        if isinstance(state.get("items"), dict) and isinstance(state.get("next"), dict):
            return {**empty_state(), **state}
    except (FileNotFoundError, ValueError):
        pass
    return empty_state()


def save_state(state: dict, path: str = STATE_PATH) -> None:
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    temp = f"{path}.tmp"
    with open(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as handle:
        json.dump(state, handle)
    os.replace(temp, path)


@contextlib.contextmanager
def state_lock(path: str = STATE_PATH):
    """The checker and a command can run at the same moment; one waits."""
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    handle = open(f"{path}.lock", "w")
    try:
        try:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX)
        except ImportError:  # not POSIX (tests on Windows): no second process there
            pass
        yield
    finally:
        handle.close()


def code_for(state: dict, kind: str, item_id: str):
    for code, item in state["items"].items():
        if item["kind"] == kind and item["id"] == item_id:
            return code
    return None


def assign_code(state: dict, kind: str, item_id: str, label: str) -> str:
    prefix = "P" if kind == "payment" else "R"
    code = f"{prefix}{state['next'][prefix]}"
    state["next"][prefix] += 1
    state["items"][code] = {"kind": kind, "id": item_id, "label": label, "open": True, "replies": 0}
    return code


def prune_closed(state: dict) -> None:
    closed = [code for code, item in state["items"].items() if not item.get("open")]
    for code in closed[:-CLOSED_ITEMS_KEPT] if len(closed) > CLOSED_ITEMS_KEPT else []:
        del state["items"][code]


def parse_code(text: str):
    match = CODE_PATTERN.match((text or "").strip())
    return f"{match.group(1).upper()}{int(match.group(2))}" if match else None


# --------------------------------------------------------------------------- text


def quote(message: str) -> str:
    message = " ".join((message or "").split())
    return message if len(message) <= QUOTE_LIMIT else message[: QUOTE_LIMIT - 1].rstrip() + "…"


def payment_label(payment: dict) -> str:
    return f"{payment.get('planName') or 'plan'} for {payment.get('userName') or 'a learner'}"


def local_phone(raw: str) -> str:
    """A phone number without its country code (Nepal +977, India +91).

    The same rule as the web app's localPhone, for requests that were sent with
    the international form a browser autofilled.
    """
    raw = raw or ""
    international = bool(re.match(r"\s*(\+|00)", raw))
    digits = re.sub(r"\D", "", raw)
    if re.match(r"\s*00", raw):
        digits = digits[2:]
    for country in ("977", "91"):
        national = digits[len(country):]
        if digits.startswith(country) and (len(national) == 10 or (international and len(national) >= 7)):
            return national
    return digits if international else raw.strip()


def format_payment(code: str, payment: dict) -> str:
    who = payment.get("userName") or "Unknown learner"
    if payment.get("phoneNumber"):
        who += f" · {local_phone(payment['phoneNumber'])}"
    days = payment.get("effectiveDays")
    plan = f"*{payment.get('planName') or 'Plan'}*" + (f" ({days} days)" if days else "")
    lines = [
        f"💳 *Payment {code}*",
        who,
        f"{plan} · NPR {payment.get('amountNpr', '?')} · {payment.get('gateway') or '?'}",
        f"Txn: {payment.get('transactionId') or '-'}",
    ]
    if not payment.get("hasProof"):
        lines.append("⚠️ No screenshot attached")
    lines += ["", f"/ok {code}  or  /no {code} reason"]
    return "\n".join(lines)


def format_report(code: str, report: dict) -> str:
    return "\n".join([
        f"🛠 *Issue {code}* from {report.get('userName') or 'a learner'}",
        f"Page: {report.get('path') or 'unknown'}",
        f"“{quote(report.get('message'))}”",
        "",
        f"/reply {code} your answer  or  /done {code}",
    ])


def format_learner_reply(code: str, report: dict, message: str) -> str:
    return "\n".join([
        f"💬 *New reply on {code}* from {report.get('userName') or 'the learner'}",
        f"“{quote(message)}”",
        "",
        f"/reply {code} your answer  or  /done {code}",
    ])


def format_pending(state: dict) -> str:
    open_items = [(code, item) for code, item in state["items"].items() if item.get("open")]
    if not open_items:
        return "Nothing is waiting. ✅"
    order = sorted(open_items, key=lambda pair: (pair[0][0], int(pair[0][1:])))
    payments = [f"{code}  {item['label']}" for code, item in order if item["kind"] == "payment"]
    reports = [f"{code}  {item['label']}" for code, item in order if item["kind"] == "report"]
    lines = []
    # The examples use codes that are really in the list, never invented ones.
    if payments:
        first = payments[0].split()[0]
        lines += [f"💳 *Payments waiting ({len(payments)})*", *payments, f"/ok {first}  or  /no {first} reason", ""]
    if reports:
        first = reports[0].split()[0]
        lines += [f"🛠 *Issues open ({len(reports)})*", *reports, f"/reply {first} your answer  or  /done {first}", ""]
    return "\n".join(lines).rstrip()


# --------------------------------------------------------------------------- the check


def sync(state: dict, payments: list, reports: list, client=None) -> list:
    """Brings state in line with the two queues and returns the alerts to send.

    Each alert is {"text", "proof_of": payment id or None, "commit": callable}.
    `commit` records the alert as sent; the caller runs it only after WhatsApp
    accepted the message, so a failed send is retried on the next check.
    """
    alerts = []
    first_run = not state.get("primed")

    pending_ids = {p["id"] for p in payments}
    open_ids = {r["id"] for r in reports}
    for item in state["items"].values():
        # Reviewed or resolved somewhere else, usually on the website.
        if item.get("open") and item["id"] not in (pending_ids if item["kind"] == "payment" else open_ids):
            item["open"] = False

    for payment in sorted(payments, key=lambda p: p.get("createdAt") or ""):
        if code_for(state, "payment", payment["id"]):
            continue
        if first_run:
            assign_code(state, "payment", payment["id"], payment_label(payment))
            continue

        def commit(payment=payment):
            return assign_code(state, "payment", payment["id"], payment_label(payment))

        code = f"P{state['next']['P'] + sum(1 for a in alerts if a['kind'] == 'payment')}"
        alerts.append({"kind": "payment", "text": format_payment(code, payment),
                       "proof_of": payment["id"] if payment.get("hasProof") else None, "commit": commit})

    for report in sorted(reports, key=lambda r: r.get("createdAt") or ""):
        code = code_for(state, "report", report["id"])
        label = f"{report.get('userName') or 'a learner'}: {quote(report.get('message'))[:60]}"
        replies = int(report.get("replyCount") or 0)

        if code is None:
            if first_run:
                state["items"][assign_code(state, "report", report["id"], label)]["replies"] = replies
                continue

            def commit(report=report, label=label, replies=replies):
                new_code = assign_code(state, "report", report["id"], label)
                state["items"][new_code]["replies"] = replies
                return new_code

            code = f"R{state['next']['R'] + sum(1 for a in alerts if a['kind'] == 'report')}"
            alerts.append({"kind": "report", "text": format_report(code, report), "proof_of": None, "commit": commit})
            continue

        item = state["items"][code]
        if replies > int(item.get("replies") or 0):
            if report.get("lastFromLearner") and client is not None:
                thread = client.report(report["id"]).get("replies") or []
                learner = [r for r in thread if not r.get("fromStaff")]
                message = learner[-1].get("message") if learner else ""

                def commit(item=item, replies=replies):
                    item["replies"] = replies

                alerts.append({"kind": "reply", "text": format_learner_reply(code, report, message),
                               "proof_of": None, "commit": commit})
            else:
                item["replies"] = replies  # the newest message is ours; nothing to announce

    if first_run:
        state["primed"] = True
        waiting = sum(1 for item in state["items"].values() if item.get("open"))
        if waiting:
            alerts.append({"kind": "summary", "proof_of": None, "commit": lambda: None,
                           "text": "👋 Prepyo review is connected.\n\n" + format_pending(state)})
    prune_closed(state)
    return alerts


def save_proof(client: PrepyoClient, payment_id: str, tmp_dir: str = TMP_DIR):
    """Downloads a payment screenshot to a private temp file; None if unusable."""
    try:
        data, content_type = client.payment_proof(payment_id)
    except BridgeError:
        return None
    extension = PROOF_EXTENSIONS.get(content_type)
    if not extension or not data:
        return None
    os.makedirs(tmp_dir, mode=0o700, exist_ok=True)
    path = os.path.join(tmp_dir, f"proof-{re.sub(r'[^A-Za-z0-9_-]', '', payment_id)[:40]}.{extension}")
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as handle:
        handle.write(data)
    return path


def run_check(client, sender, state_path: str = STATE_PATH, tmp_dir: str = TMP_DIR) -> str:
    """One pass. Returns text for Hermes to deliver ('' normally): only used to
    say that the check itself is failing, since alerts are sent directly."""
    with state_lock(state_path):
        state = load_state(state_path)
        try:
            payments, reports = client.pending_payments(), client.open_reports()
            alerts = sync(state, payments, reports, client)
        except BridgeError:
            state["failures"] = int(state.get("failures", 0)) + 1
            notice = ""
            if state.get("primed") and not state.get("warned") and state["failures"] >= FAILURES_BEFORE_WARNING:
                state["warned"] = True
                notice = (f"⚠️ Prepyo check has been failing for {state['failures'] * 5} minutes. "
                          "Use the admin website until it recovers.")
            save_state(state, state_path)
            return notice

        recovered = bool(state.get("warned"))
        state["failures"], state["warned"] = 0, False
        if recovered:
            with contextlib.suppress(BridgeError):
                sender.text("✅ Prepyo check is working again.")

        for alert in alerts:
            proof = save_proof(client, alert["proof_of"], tmp_dir) if alert["proof_of"] else None
            try:
                if proof:
                    sender.image(proof, alert["text"])
                else:
                    text = alert["text"]
                    if alert["proof_of"]:
                        text += "\n⚠️ The screenshot could not be loaded; check it on the website."
                    sender.text(text)
            except BridgeError:
                break  # WhatsApp is down: keep the rest unannounced and retry next time
            finally:
                if proof:
                    with contextlib.suppress(OSError):
                        os.remove(proof)
            alert["commit"]()
            save_state(state, state_path)

        save_state(state, state_path)
        return ""


# --------------------------------------------------------------------------- commands

USAGE = {
    "ok": "/ok {code}",
    "no": "/no {code} reason",
    "reply": "/reply {code} your answer",
    "done": "/done {code}",
}


def open_codes(state: dict, kind: str) -> list:
    codes = [code for code, item in state["items"].items() if item["kind"] == kind and item.get("open")]
    return sorted(codes, key=lambda code: int(code[1:]))


def usage(name: str, state: dict, kind: str) -> str:
    """How to use a command, written with the codes that are really waiting."""
    codes = open_codes(state, kind)
    what = "payment" if kind == "payment" else "issue"
    if not codes:
        return f"No {what} is waiting right now."
    hint = "Use: " + USAGE[name].format(code=codes[0])
    if len(codes) > 1:
        hint += f"\nWaiting {what}s: {', '.join(codes)}"
    return hint


def _split(raw_args: str):
    """(code or None, the remaining text). Text with no code in front is all text."""
    text = (raw_args or "").strip()
    parts = text.split(None, 1)
    code = parse_code(parts[0]) if parts else None
    if code is None:
        return None, text
    return code, (parts[1].strip() if len(parts) > 1 else "")


def _lookup(state: dict, code: str, kind: str, name: str):
    """Returns (item, None) or (None, message to show)."""
    prefix = "P" if kind == "payment" else "R"
    if code is None or not code.startswith(prefix):
        return None, usage(name, state, kind)
    item = state["items"].get(code)
    if item is None or item["kind"] != kind:
        return None, f"I don't know {code}.\n" + usage(name, state, kind)
    return item, None


def handle_command(name: str, raw_args: str, client, state_path: str = STATE_PATH) -> str:
    """Runs one admin command and returns the reply text. Never raises."""
    try:
        with state_lock(state_path):
            state = load_state(state_path)
            try:
                return _run_command(name, raw_args, client, state)
            finally:
                save_state(state, state_path)
    except BridgeError as error:
        return f"⚠️ Could not do that: {error}"
    except Exception as error:  # a reply always beats a silent failure in chat
        return f"⚠️ Something went wrong ({type(error).__name__}). Nothing was changed that I know of; check the website."


def _run_command(name: str, raw_args: str, client, state: dict) -> str:
    if name == "pending":
        sync(state, client.pending_payments(), client.open_reports(), client=None)
        return format_pending(state)

    code, rest = _split(raw_args)

    if name in ("ok", "no"):
        # A payment always needs its code typed: money is never moved on a guess.
        item, problem = _lookup(state, code, "payment", name)
        if item is None:
            return problem
        approve = name == "ok"
        try:
            result = client.review_payment(item["id"], approve, "" if approve else rest)
        except BridgeError as error:
            if error.status == 404:
                item["open"] = False
                return f"{code} has already been reviewed (maybe on the website). Nothing changed."
            raise
        item["open"] = False
        if not approve:
            return f"❌ {code} declined: {item['label']}." + (f"\nNote sent to the learner: {rest}" if rest else "")
        days = result.get("grantedDays")
        tail = f" {days} days granted." if days else ""
        if result.get("queued"):
            tail += " It starts when their current plan ends."
        return f"✅ {code} approved: {item['label']}.{tail}"

    if name in ("reply", "done"):
        # With exactly one issue open there is nothing to choose between, so
        # "/reply thanks" and "/done" mean that one.
        waiting = open_codes(state, "report")
        if code is None and len(waiting) == 1 and (rest or name == "done"):
            code = waiting[0]
        item, problem = _lookup(state, code, "report", name)
        if item is None:
            return problem
        try:
            if name == "reply":
                if not rest:
                    return usage("reply", state, "report")
                client.reply_report(item["id"], rest)
                item["replies"] = int(item.get("replies") or 0) + 1
                return f"💬 Reply sent on {code}."
            if rest:
                client.reply_report(item["id"], rest, resolve=True)
            else:
                client.resolve_report(item["id"])
        except BridgeError as error:
            if error.status == 404:
                item["open"] = False
                return f"{code} is already resolved or no longer exists. Nothing changed."
            raise
        item["open"] = False
        return f"✅ {code} resolved." + (" Your message was sent first." if rest else "")

    return "Unknown command."


def configured_client(env_path: str = ENV_PATH):
    env = read_env(env_path)
    if not env.get("PREPYO_BOT_URL") or not env.get("PREPYO_BOT_API_KEY"):
        return None, env
    return PrepyoClient(env["PREPYO_BOT_URL"], env["PREPYO_BOT_API_KEY"]), env
