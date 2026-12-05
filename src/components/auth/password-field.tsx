"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({
  id = "password",
  label = "Password",
  newPassword = false,
}: {
  id?: string;
  label?: string;
  newPassword?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          required
          minLength={newPassword ? 15 : 1}
          maxLength={128}
          aria-describedby={newPassword ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {newPassword && (
        <small id={`${id}-hint`}>
          Use 15–128 characters. A long, memorable passphrase works well.
        </small>
      )}
    </div>
  );
}
