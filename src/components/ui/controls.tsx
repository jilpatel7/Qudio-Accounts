import type { ComponentProps } from "react";
export function Button({
  className = "",
  variant = "primary",
  ...props
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  return (
    <button
      className={`ws-button ${variant === "primary" ? "ws-button-primary" : "ws-button-white"} ui-button-${variant} ${className}`}
      {...props}
    />
  );
}
export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`ui-input ${className}`} {...props} />;
}
export function Textarea({
  className = "",
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea className={`ui-input ui-textarea ${className}`} {...props} />
  );
}
export function Badge({
  value,
  children,
}: {
  value: string;
  children?: React.ReactNode;
}) {
  return (
    <span className={`op-badge op-badge-${value}`}>
      {children ?? value.replaceAll("_", " ")}
    </span>
  );
}
