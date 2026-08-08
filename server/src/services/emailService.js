const nodemailer = require("nodemailer");
const env = require("../config/env");

let transporter = null;
if (env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USERNAME ? { user: env.SMTP_USERNAME, pass: env.SMTP_PASSWORD } : undefined,
  });
}

function otpHtml(code, name) {
  return `
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0b1410;padding:32px 0;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table width="480" cellpadding="0" cellspacing="0" style="background:#101d17;border:1px solid #1e3329;border-radius:8px;padding:32px;">
      <tr><td align="center"><img src="${env.LOGO_URL}" width="88" height="88" alt="GreenTrack.ai" style="border-radius:50%;background:#fff;" /></td></tr>
      <tr><td align="center" style="color:#e6f0ea;font-size:22px;padding-top:20px;">Verify your login</td></tr>
      <tr><td align="center" style="color:#8fa89a;font-size:14px;padding-top:8px;">Hi ${name || "there"}, use this code to access your GreenTrack.ai dashboard.</td></tr>
      <tr><td align="center" style="padding:26px 0;">
        <div style="display:inline-block;background:#16281f;border:1px solid #2c8d5a;border-radius:8px;padding:16px 28px;color:#3ddc84;font-size:34px;letter-spacing:10px;font-weight:bold;">${code}</div>
      </td></tr>
      <tr><td align="center" style="color:#6f8a7c;font-size:12px;">This code expires in ${env.OTP_TTL_MINUTES} minutes. If you did not request it, ignore this email.</td></tr>
    </table>
  </td></tr>
</table>`;
}

async function sendViaResend(to, subject, html) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.SENDER_EMAIL, to: [to], subject, html }),
  });
  if (!res.ok) throw new Error((await res.text()).slice(0, 300));
}

// Nodemailer/SMTP first, Resend second, on-screen dev code last.
async function sendOtp(to, code, name) {
  const subject = `${code} is your GreenTrack.ai verification code`;
  const html = otpHtml(code, name);
  const text = `Your GreenTrack.ai verification code is ${code}. It expires in ${env.OTP_TTL_MINUTES} minutes.`;

  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"${env.SMTP_FROM_NAME}" <${env.SMTP_FROM_EMAIL || env.SMTP_USERNAME}>`,
        to,
        subject,
        text,
        html,
      });
      return { delivered: true, provider: "smtp" };
    } catch (e) {
      console.error(`[email] SMTP failed for ${to}: ${e.message}`);
    }
  }

  if (env.RESEND_API_KEY) {
    try {
      await sendViaResend(to, subject, html);
      return { delivered: true, provider: "resend" };
    } catch (e) {
      console.error(`[email] Resend failed for ${to}: ${e.message}`);
    }
  }

  return { delivered: false, provider: null };
}

module.exports = { sendOtp };
