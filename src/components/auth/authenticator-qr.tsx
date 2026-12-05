"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function AuthenticatorQr({ uri }: { uri: string }) {
  const [image, setImage] = useState("");
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(uri, { width: 220, margin: 4, errorCorrectionLevel: "M" })
      .then((value) => {
        if (!cancelled) setImage(value);
      })
      .catch(() => {
        if (!cancelled) setImage("");
      });
    return () => {
      cancelled = true;
    };
  }, [uri]);
  const secret = new URL(uri).searchParams.get("secret");
  return (
    <section className="authenticator-card">
      <h2>Connect your authenticator</h2>
      <p>
        Scan this code in Google Authenticator, Microsoft Authenticator,
        1Password, or another compatible app.
      </p>
      {image && (
        <img
          className="authenticator-qr"
          src={image}
          width={220}
          height={220}
          alt="Scan this QR code with your authenticator app"
        />
      )}
      <details className="setup-key">
        <summary>Use a setup key instead</summary>
        <p>
          Choose a time-based account in your authenticator and enter this key:
        </p>
        <code>{secret}</code>
      </details>
    </section>
  );
}
