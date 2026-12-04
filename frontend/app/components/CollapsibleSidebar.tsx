"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { isTyping } from "../utils/keyboard";

type IconComponent = React.ComponentType<{ className?: string }>;

export interface SidebarLink {
  id: string;
  label: string;
  icon: IconComponent;
  href: string;
  // small number on the right, like how many items the page has
  count?: number;
}

// collapse or expand the sidebar and remember it in this browser.
// css in globals.css animates the width, so react does not re-render anything.
export function toggleSidebar() {
  const root = document.documentElement;
  const collapse = root.dataset.sidebar !== "collapsed";
  if (collapse) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
  try {
    localStorage.setItem("docengine-sidebar", collapse ? "collapsed" : "expanded");
  } catch {}
}

interface SidebarEntryProps {
  icon: IconComponent;
  label: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  count?: number;
}

// one row of the sidebar: an icon, and a label that fades out when collapsed
export function SidebarEntry({ icon: Icon, label, href, onClick, active, count }: SidebarEntryProps) {
  const className = `relative h-8 w-full flex items-center gap-3 px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
    active ? "bg-surface-subtle text-primary" : "text-muted hover:text-primary hover:bg-surface-subtle/60"
  }`;

  const content = (
    <>
      {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-terracotta" />}
      <Icon className="w-4 h-4 shrink-0" />
      <span className="app-sidebar-label flex-1 min-w-0 truncate text-left">{label}</span>
      {count !== undefined && (
        <span className="app-sidebar-label text-[11px] font-normal text-muted tabular-nums">{count}</span>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        title={label}
        aria-current={active ? "page" : undefined}
        data-no-press
        onClick={(e) => {
          // a plain click is handled by the page, ctrl or middle click still opens a new tab
          if (!onClick || e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          onClick();
        }}
        className={className}
      >
        {content}
      </Link>
    );
  }

  return (
    <button type="button" title={label} onClick={onClick} className={className} data-no-press>
      {content}
    </button>
  );
}

interface CollapsibleSidebarProps {
  // logo row at the top
  brand: { href: string; logo: React.ReactNode; name: string };
  links: SidebarLink[];
  activeId: string;
  // called on a plain click of a link, leave out to let links navigate normally
  onSelect?: (id: string) => void;
  // extra rows at the bottom, use SidebarEntry for them
  footer?: React.ReactNode;
  // the drawer used on phones and small tablets
  mobileOpen: boolean;
  onMobileClose: () => void;
}

// side navigation that collapses to icons on desktop ("[" toggles it)
// and slides in as a drawer on small screens
export default function CollapsibleSidebar({
  brand,
  links,
  activeId,
  onSelect,
  footer,
  mobileOpen,
  onMobileClose,
}: CollapsibleSidebarProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onMobileClose();
      if (e.key === "[" && !isTyping(e) && !e.ctrlKey && !e.metaKey && !e.altKey) toggleSidebar();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onMobileClose]);

  const toggleButton =
    "h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-subtle cursor-pointer transition-colors";

  const body = (collapsible: boolean) => (
    <>
      <div className="h-12 px-2 flex items-center border-b border-theme shrink-0 overflow-hidden">
        {/* expanded: logo and name, with the collapse button on the right */}
        <div className={`${collapsible ? "app-sidebar-expanded-only" : ""} flex items-center w-full min-w-0`}>
          <Link href={brand.href} className="flex items-center gap-2.5 px-1.5 min-w-0 text-primary">
            <span className="shrink-0">{brand.logo}</span>
            <span className="font-semibold text-sm tracking-tight truncate">{brand.name}</span>
          </Link>
          {collapsible && (
            <button type="button" onClick={toggleSidebar} className={`${toggleButton} ml-auto`} title="Collapse sidebar ([)" aria-label="Collapse sidebar">
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>
        {/* collapsed: the logo turns into the expand button on hover */}
        {collapsible && (
          <button type="button" onClick={toggleSidebar} className={`app-sidebar-collapsed-only group ${toggleButton} mx-auto`} title="Expand sidebar ([)" aria-label="Expand sidebar">
            <span className="group-hover:hidden">{brand.logo}</span>
            <PanelLeftOpen className="w-4 h-4 hidden group-hover:block" />
          </button>
        )}
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 space-y-0.5">
        {links.map((link) => (
          <SidebarEntry
            key={link.id}
            icon={link.icon}
            label={link.label}
            href={link.href}
            count={link.count}
            active={link.id === activeId}
            onClick={
              onSelect
                ? () => {
                    onSelect(link.id);
                    onMobileClose();
                  }
                : undefined
            }
          />
        ))}
      </nav>

      {footer && <div className="p-2 border-t border-theme space-y-0.5 shrink-0">{footer}</div>}
    </>
  );

  return (
    <>
      {/* desktop: always there, collapses to icons */}
      <aside className="app-sidebar hidden md:flex sticky top-0 h-dvh shrink-0 flex-col border-r border-theme bg-surface overflow-hidden">
        {body(true)}
      </aside>

      {/* phones and small tablets: a drawer over the page */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="md:hidden fixed inset-0 z-50 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onMobileClose}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 top-0 h-full w-60 flex flex-col bg-surface border-r border-theme shadow-xl"
            >
              {body(false)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
