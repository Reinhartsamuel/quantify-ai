import type { Env } from "@quantify/config";

export type Mailer = {
  sendPasswordResetEmail: (to: string, resetUrl: string) => Promise<void>;
};

function defaultSender(env: Env): { name: string; email: string } {
  return {
    name: env.BREVO_SENDER_NAME || "Quantify",
    email:
      env.BREVO_FROM ||
      env.RESEND_FROM ||
      env.SMTP_FROM ||
      `no-reply@${new URL(env.APP_URL).host}`,
  };
}

function isConfigured(env: Env): boolean {
  return Boolean(
    env.BREVO_API_KEY ||
      env.RESEND_API_KEY ||
      (env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS),
  );
}

async function sendViaBrevo(
  env: Env,
  to: string,
  subject: string,
  html: string,
): Promise<void> {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": env.BREVO_API_KEY,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: defaultSender(env),
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Brevo send failed (${response.status}): ${detail.slice(0, 300)}`,
    );
  }
}

async function sendViaSmtp(
  env: Env,
  to: string,
  subject: string,
  html: string,
): Promise<void> {
  const nodemailer = await import("nodemailer");
  const sender = defaultSender(env);
  const transporter = nodemailer.default.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: `${sender.name} <${sender.email}>`,
    to,
    subject,
    html,
  });
}

async function sendViaResend(
  env: Env,
  to: string,
  subject: string,
  html: string,
): Promise<void> {
  const resend = await import("resend");
  const sender = defaultSender(env);
  const client = new resend.Resend(env.RESEND_API_KEY);
  await client.emails.send({
    from: `${sender.name} <${sender.email}>`,
    to,
    subject,
    html,
  });
}

function renderResetEmail(resetUrl: string): { subject: string; html: string } {
  const subject = "Reset your Quantify password";
  const html = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #111; max-width: 600px; margin: 0 auto; padding: 24px;">
    <div style="text-align: center; margin-bottom: 32px;">
      <span style="font-size: 28px; font-weight: 700; color: #111;">Quantify</span>
    </div>
    <h1 style="font-size: 24px; margin-bottom: 16px;">Reset your password</h1>
    <p style="margin-bottom: 16px;">You requested a password reset for your Quantify account.</p>
    <p style="margin-bottom: 24px;">Click the button below to set a new password. This link expires in 1 hour and can only be used once.</p>
    <div style="text-align: center; margin: 32px 0;">
      <a href="${resetUrl}" style="display: inline-block; background: #111; color: #fff; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600;">Reset password</a>
    </div>
    <p style="font-size: 14px; color: #666; margin-bottom: 8px;">If the button doesn't work, copy this link:</p>
    <p style="font-size: 13px; color: #666; word-break: break-all;"><a href="${resetUrl}" style="color: #666;">${resetUrl}</a></p>
    <hr style="border: none; border-top: 1px solid #eee; margin: 32px 0;" />
    <p style="font-size: 12px; color: #999;">If you didn't request this, you can safely ignore this email.</p>
  </body>
</html>
`.trim();
  return { subject, html };
}

export function createMailer(env: Env): Mailer {
  const configured = isConfigured(env);

  return {
    async sendPasswordResetEmail(to: string, resetUrl: string) {
      const { subject, html } = renderResetEmail(resetUrl);

      if (configured) {
        // Preference order: Brevo -> Resend -> SMTP.
        if (env.BREVO_API_KEY) {
          await sendViaBrevo(env, to, subject, html);
        } else if (env.RESEND_API_KEY) {
          await sendViaResend(env, to, subject, html);
        } else {
          await sendViaSmtp(env, to, subject, html);
        }
        return;
      }

      // Dev fallback: log the full reset URL to console
      console.log(
        JSON.stringify({
          level: "info",
          type: "password_reset_email_dev_fallback",
          to,
          resetUrl,
          message: "Password reset email (dev fallback — no mailer configured)",
        }),
      );
    },
  };
}
