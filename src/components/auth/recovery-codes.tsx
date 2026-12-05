"use client";
import { useState } from "react";

export function RecoveryCodes({ codes }: { codes: string[] }) {
  const [downloaded, setDownloaded] = useState(false);
  function download() {
    const blob = new Blob(
      [
        `Qudio Accounts recovery codes\n\nKeep these private. Each code can be used once as your second factor.\n\n${codes.join("\n")}\n`,
      ],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "qudio-recovery-codes.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
  }
  return (
    <section className="recovery-card">
      <h2>Save your recovery codes</h2>
      <p>
        Keep these somewhere private. Each code works once if you lose access to
        your authenticator.
      </p>
      <ul className="recovery-codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <button type="button" className="button button-glass" onClick={download}>
        {downloaded ? "Download again" : "Download recovery codes"}
      </button>
    </section>
  );
}
