import logging
import asyncio
from email.message import EmailMessage

import aiosmtplib
import resend

from ..core.config import settings

logger = logging.getLogger("greentrack.email")
resend.api_key = settings.RESEND_API_KEY


def otp_html(code: str, name: str) -> str:
    return f"""
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0b1410;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table width="480" cellpadding="0" cellspacing="0" style="background:#101d17;border:1px solid #1e3329;border-radius:8px;padding:32px;">
      <tr><td align="center"><img src="{settings.LOGO_URL}" width="88" height="88" alt="GreenTrack.ai" style="border-radius:50%;background:#fff;" /></td></tr>
      <tr><td align="center" style="color:#e6f0ea;font-size:22px;padding-top:20px;">Verify your login</td></tr>
      <tr><td align="center" style="color:#8fa89a;font-size:14px;padding-top:8px;">Hi {name or 'there'}, use this code to access your GreenTrack.ai dashboard.</td></tr>
      <tr><td align="center" style="padding:26px 0;">
        <div style="display:inline-block;background:#16281f;border:1px solid #2c8d5a;border-radius:8px;padding:16px 28px;color:#3ddc84;font-size:34px;letter-spacing:10px;font-weight:bold;">{code}</div>
      </td></tr>
      <tr><td align="center" style="color:#6f8a7c;font-size:12px;">This code expires in {settings.OTP_TTL_MINUTES} minutes. If you did not request it, ignore this email.</td></tr>
    </table>
  </td></tr>
</table>"""


async def _send_smtp(to: str, subject: str, html: str, text: str):
    msg = EmailMessage()
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    await aiosmtplib.send(
        msg,
        hostname=settings.SMTP_HOST,
        port=settings.SMTP_PORT,
        username=settings.SMTP_USERNAME or None,
        password=settings.SMTP_PASSWORD or None,
        use_tls=settings.SMTP_USE_TLS,
        start_tls=settings.SMTP_START_TLS,
        timeout=20,
    )


async def _send_resend(to: str, subject: str, html: str):
    await asyncio.to_thread(
        resend.Emails.send,
        {"from": settings.SENDER_EMAIL, "to": [to], "subject": subject, "html": html},
    )


async def send_otp(to: str, code: str, name: str) -> dict:
    """Try SMTP first (nodemailer-equivalent), then Resend. Returns delivery info."""
    subject = f"{code} is your GreenTrack.ai verification code"
    html = otp_html(code, name)
    text = f"Your GreenTrack.ai verification code is {code}. It expires in {settings.OTP_TTL_MINUTES} minutes."

    if settings.SMTP_HOST:
        try:
            await _send_smtp(to, subject, html, text)
            return {"delivered": True, "provider": "smtp"}
        except Exception as e:
            logger.error(f"SMTP send failed for {to}: {e}")

    if settings.RESEND_API_KEY:
        try:
            await _send_resend(to, subject, html)
            return {"delivered": True, "provider": "resend"}
        except Exception as e:
            logger.error(f"Resend send failed for {to}: {e}")

    return {"delivered": False, "provider": None}
