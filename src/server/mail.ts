import "server-only";
import nodemailer from "nodemailer";
import { getServerConfig } from "./config";

export async function sendAuthEmail(
  to: string,
  kind: "verification" | "reset",
  url: string,
) {
  const config = getServerConfig();
  const destination = new URL(url);
  if (destination.origin !== config.authOrigin)
    throw new Error("Authentication email URL must use the configured origin.");
  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    requireTLS: config.production && !config.smtp.secure,
    auth: config.smtp.user
      ? { user: config.smtp.user, pass: config.smtp.password }
      : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
  try {
    await transport.sendMail({
      from: config.smtp.from,
      to,
      subject:
        kind === "verification"
          ? "Verify your Qudio Accounts email"
          : "Reset your Qudio Accounts password",
      text:
        kind === "verification"
          ? `Welcome to Qudio Accounts.\n\nVerify your email address using this link:\n${url}\n\nThis link expires in one hour. If you did not create an account, you can ignore this email.`
          : `A password reset was requested for your Qudio Accounts account.\n\nChoose a new password using this link:\n${url}\n\nThis link expires in 30 minutes. If you did not request a reset, you can ignore this email.`,
    });
  } catch {
    // Do not forward SMTP errors that may contain credentials or message contents.
    throw new Error("Authentication email delivery failed.");
  } finally {
    transport.close();
  }
}
