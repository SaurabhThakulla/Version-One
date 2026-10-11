"""Hermes plugin: admin commands for the Prepyo review queues.

Hermes calls each handler with the text typed after the command and sends back
whatever it returns. No model is involved, which is the point: the text of an
issue report or a payment note is written by strangers and must never be read
as an instruction.

Who may run these is decided before a message gets here, by Hermes's own
WhatsApp allowlist (WHATSAPP_ALLOWED_USERS and the allowed groups).
"""

from __future__ import annotations

from . import prepyo_bridge as bridge

NOT_CONFIGURED = "Prepyo review is not set up on this bot yet."

COMMANDS = {
    "ok": ("Approve a Prepyo payment request, e.g. /ok P12", "<code>"),
    "no": ("Decline a Prepyo payment request, e.g. /no P12 wrong amount", "<code> [reason]"),
    "reply": ("Reply to a Prepyo issue report, e.g. /reply R7 fixed now", "<code> <message>"),
    "done": ("Resolve a Prepyo issue report, e.g. /done R7", "<code> [message]"),
    "pending": ("List Prepyo payments and issues still waiting", ""),
}


def _handler(name: str):
    def handle(raw_args: str = "") -> str:
        client, _env = bridge.configured_client()
        if client is None:
            return NOT_CONFIGURED
        return bridge.handle_command(name, raw_args or "", client)

    return handle


def register(ctx) -> None:
    for name, (description, hint) in COMMANDS.items():
        ctx.register_command(name, handler=_handler(name), description=description, args_hint=hint)
