import "server-only";

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required server setting: ${name}.`);
  return value;
}

export function getServerConfig() {
  const databaseURL = required("DATABASE_URL");
  const authURL = new URL(required("BETTER_AUTH_URL"));
  const secret = required("BETTER_AUTH_SECRET");
  const production = process.env.NODE_ENV === "production";
  const smtpHost = required("SMTP_HOST");
  const smtpPort = Number(required("SMTP_PORT"));
  const smtpSecure = process.env.SMTP_SECURE === "true";
  const clientIPHeader =
    process.env.AUTH_CLIENT_IP_HEADER?.trim().toLowerCase();
  if (!/^postgres(ql)?:$/.test(new URL(databaseURL).protocol))
    throw new Error("DATABASE_URL must use PostgreSQL.");
  if (secret.length < 32)
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  if (
    authURL.username ||
    authURL.password ||
    authURL.search ||
    authURL.hash ||
    !["http:", "https:"].includes(authURL.protocol) ||
    authURL.pathname !== "/"
  )
    throw new Error("BETTER_AUTH_URL must be a plain HTTP(S) origin.");
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)
    throw new Error("SMTP_PORT is invalid.");
  if (clientIPHeader && !/^[a-z0-9-]+$/.test(clientIPHeader))
    throw new Error("AUTH_CLIENT_IP_HEADER is invalid.");
  if (production) {
    if (authURL.protocol !== "https:")
      throw new Error("Production authentication requires HTTPS.");
    if (!clientIPHeader)
      throw new Error(
        "Configure a trusted, proxy-overwritten AUTH_CLIENT_IP_HEADER before production deployment.",
      );
    if (
      ["localhost", "127.0.0.1", "::1"].includes(smtpHost) ||
      !process.env.SMTP_USER ||
      !process.env.SMTP_PASSWORD
    )
      throw new Error(
        "Configure a production email provider before deploying authentication.",
      );
  }
  return {
    databaseURL,
    authOrigin: authURL.origin,
    secret,
    production,
    clientIPHeader,
    smtp: {
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      from: required("SMTP_FROM"),
      user: process.env.SMTP_USER,
      password: process.env.SMTP_PASSWORD,
    },
  };
}
