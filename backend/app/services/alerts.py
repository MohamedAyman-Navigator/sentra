"""Trusted Contact alert dispatcher (Dashboard log + optional Telegram Bot API)."""

from __future__ import annotations

from datetime import datetime, timezone
import os
import uuid
import httpx

from app.schemas import TrustedContactAlert


class TrustedContactAlertService:
    """Logs trusted contact alerts in memory and optionally dispatches via Telegram Bot API."""

    def __init__(self) -> None:
        self.alerts: list[TrustedContactAlert] = []

    def trigger_alert(
        self,
        *,
        transaction_id: str,
        sender_name: str,
        recipient_account: str,
        amount: float,
        final_score: int,
    ) -> TrustedContactAlert:
        bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
        chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
        contact_name = os.getenv("TRUSTED_CONTACT_NAME", "Sara (Sister)").strip() or "Sara (Sister)"
        contact_phone = os.getenv("TRUSTED_CONTACT_PHONE", "+20 100 555 0192").strip() or "+20 100 555 0192"

        msg = (
            f"SENTRA COERCION SHIELD ALERT: {sender_name} attempted a high-risk transfer of "
            f"{amount:,.0f} EGP to {recipient_account} (Risk Score: {final_score}/100). "
            f"Transfer is FROZEN for 15 minutes. Please call {sender_name} immediately to verify safety."
        )

        channel = "simulated_dashboard"
        delivered = True

        if bot_token and chat_id:
            channel = "telegram"
            try:
                url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
                resp = httpx.post(
                    url,
                    json={"chat_id": chat_id, "text": msg},
                    timeout=4.0,
                )
                delivered = resp.status_code == 200
            except Exception:
                delivered = False

        alert = TrustedContactAlert(
            alert_id=f"ALT-{uuid.uuid4().hex[:8].upper()}",
            transaction_id=transaction_id,
            timestamp=datetime.now(timezone.utc).isoformat(),
            contact_name=contact_name,
            contact_phone=contact_phone,
            channel=channel,
            delivered=delivered,
            message=msg,
        )
        self.alerts.insert(0, alert)
        return alert

    def list_alerts(self) -> list[TrustedContactAlert]:
        return list(self.alerts)
