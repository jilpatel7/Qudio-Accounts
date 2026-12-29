"use client";

// shadcn/ui Dropdown Menu composition, styled with Qudio's existing CSS.
import * as React from "react";
import * as Primitive from "@radix-ui/react-dropdown-menu";
import "./dropdown-menu.css";
import "./menu-motion.css";

export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;
export const DropdownMenuLabel = Primitive.Label;

export function DropdownMenuContent({
  className = "",
  sideOffset = 10,
  collisionPadding = 12,
  ...props
}: React.ComponentPropsWithoutRef<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        className={`ui-dropdown-content ${className}`}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        {...props}
      />
    </Primitive.Portal>
  );
}

export function DropdownMenuItem({
  className = "",
  ...props
}: React.ComponentPropsWithoutRef<typeof Primitive.Item>) {
  return <Primitive.Item className={`ui-dropdown-item ${className}`} {...props} />;
}

export function DropdownMenuSeparator(
  props: React.ComponentPropsWithoutRef<typeof Primitive.Separator>,
) {
  return <Primitive.Separator {...props} className="ui-dropdown-separator" />;
}
