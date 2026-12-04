"use client";

import { DropdownMenu } from "radix-ui";

type IconComponent = React.ComponentType<{ className?: string }>;

export interface ActionMenuItem {
  label: string;
  icon?: IconComponent;
  onSelect: () => void;
  // red text, for delete and sign out
  danger?: boolean;
  disabled?: boolean;
}

interface ActionMenuProps {
  // the button that opens the menu
  trigger: React.ReactNode;
  items: ActionMenuItem[];
  // optional text above the items, like the signed in email
  heading?: React.ReactNode;
  side?: "top" | "bottom" | "right";
  align?: "start" | "end";
  // stretch the menu to the width of the button, used by the sidebar account menu
  matchTriggerWidth?: boolean;
}

// a small menu of actions under a button. arrow keys move, enter picks, escape closes.
export default function ActionMenu({
  trigger,
  items,
  heading,
  side = "bottom",
  align = "end",
  matchTriggerWidth,
}: ActionMenuProps) {
  return (
    // not modal, so opening it never locks the page scroll or moves the layout
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          className={`menu-pop z-[60] min-w-44 rounded-lg border border-theme bg-surface shadow-xl p-1 ${
            matchTriggerWidth ? "w-[var(--radix-dropdown-menu-trigger-width)]" : ""
          }`}
        >
          {heading && (
            <>
              <div className="px-2 py-1.5 text-[11px] text-muted truncate">{heading}</div>
              <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-subtle)]" />
            </>
          )}
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.label}
              disabled={item.disabled}
              onSelect={item.onSelect}
              className={`h-8 px-2 flex items-center gap-2 rounded text-xs cursor-pointer select-none outline-none data-[highlighted]:bg-surface-subtle data-[disabled]:opacity-40 data-[disabled]:pointer-events-none ${
                item.danger ? "text-red-600 dark:text-red-400" : "text-primary"
              }`}
            >
              {item.icon && <item.icon className="w-3.5 h-3.5 shrink-0 opacity-80" />}
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
