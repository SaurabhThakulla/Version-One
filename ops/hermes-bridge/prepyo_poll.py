"""Posts new Prepyo payment requests and issue reports to the WhatsApp group.

Run by Hermes as a script-only scheduled job (no AI involved):

    hermes cron create "every 5m" --no-agent --script prepyo_poll.py \
        --deliver whatsapp:<Prepyo group id> --name prepyo-review

Alerts are sent straight through the local WhatsApp bridge, one message each,
so a payment arrives with its screenshot. This script therefore prints nothing
in normal use; the only thing it ever prints (and Hermes then delivers) is a
single notice when the check itself has been failing for a while.

It always exits 0: a failing exit would make Hermes post an error every run.
"""

from __future__ import annotations

import os
import sys

PLUGIN_DIR = os.path.join(
    os.environ.get("HERMES_HOME") or os.path.expanduser("~/.hermes"), "plugins", "admin_bridge"
)
sys.path.insert(0, PLUGIN_DIR)


def main() -> str:
    import prepyo_bridge as bridge

    client, env = bridge.configured_client()
    group = bridge.prepyo_group()
    if client is None or not group:
        return ""  # not set up yet

    sender = bridge.WhatsAppSender(env.get("WHATSAPP_BRIDGE_URL") or bridge.DEFAULT_WHATSAPP_BRIDGE_URL, group)
    return bridge.run_check(client, sender)


if __name__ == "__main__":
    try:
        output = main()
    except Exception:
        output = ""
    if output:
        sys.stdout.write(output + "\n")
    sys.exit(0)
