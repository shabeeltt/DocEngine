"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  BookOpen,
  ChevronsUpDown,
  FileText,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  Moon,
  Plus,
  ScrollText,
  Sun,
} from "lucide-react";
import { MotionConfig } from "motion/react";
import { setUrlParams, useUrlParam } from "../utils/urlState";
import { isModifier, isTyping } from "../utils/keyboard";
import { TEMPLATE_VIEW_COOKIE, TemplateView, savePreference } from "../utils/userPreferences";
import Logo from "../components/Logo";
import ShortcutHelp from "../components/ShortcutHelp";
import SelectMenu from "../components/SelectMenu";
import ActionMenu from "../components/ActionMenu";
import WorkerStatus from "../components/WorkerStatus";
import ConfirmationDialog from "../components/ConfirmationDialog";
import CollapsibleSidebar, { SidebarEntry, SidebarLink } from "../components/CollapsibleSidebar";
import { toggleTheme } from "../components/ThemeToggle";
import ConsoleOverview from "./ConsoleOverview";
import CreateTemplateModal from "./CreateTemplateModal";
import TemplateList, { TemplateRow } from "./TemplateList";
import ApiKeyList from "./ApiKeyList";
import CreateApiKeyModal from "./CreateApiKeyModal";
import SecretKeyDisplayModal from "./SecretKeyDisplayModal";
import GenerationLogList, { GenerationLogRow } from "./GenerationLogList";
import { ApiKeyRow } from "../utils/apiKeyHelpers";

interface ConsoleClientProps {
  initialTemplates: TemplateRow[];
  initialApiKeys: ApiKeyRow[];
  initialLogs: GenerationLogRow[];
  totalLogCount: number;
  userId: string;
  userName?: string;
  userEmail: string;
  // saved by this browser, read from cookies by the server
  initialTemplateView: TemplateView;
  initialPageSize: number;
}

type Tab = "overview" | "templates" | "api-keys" | "logs";

const TAB_TITLES: Record<Tab, string> = {
  overview: "Overview",
  templates: "Templates",
  "api-keys": "API keys",
  logs: "Logs",
};

const CONSOLE_SHORTCUTS = [
  { keys: "N", action: "New template or API key" },
  { keys: "/", action: "Search templates" },
  { keys: "Ctrl F", action: "Search templates" },
  { keys: "Esc", action: "Clear search" },
  { keys: "[", action: "Collapse or expand the sidebar" },
  { keys: "?", action: "Show shortcuts" },
];

// sun in dark mode, moon in light mode, switched by css so there is no flash
function ThemeIcon({ className }: { className?: string }) {
  return (
    <>
      <Sun className={`${className} hidden dark:block`} />
      <Moon className={`${className} dark:hidden`} />
    </>
  );
}

const headerButton =
  "h-8 px-3 inline-flex items-center gap-1.5 bg-nav-btn font-medium text-xs rounded-md transition-colors cursor-pointer shrink-0";

const viewButton = (active: boolean) =>
  `h-7 w-7 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
    active ? "bg-surface text-primary" : "text-muted hover:text-primary"
  }`;

export default function ConsoleClient({
  initialTemplates,
  initialApiKeys,
  initialLogs,
  totalLogCount,
  userId,
  userName,
  userEmail,
  initialTemplateView,
  initialPageSize,
}: ConsoleClientProps) {
  // page and search live in the url, so a refresh or a link opens the same view
  const [tabParam, setTabParam] = useUrlParam("tab");
  const activeTab: Tab = tabParam && tabParam in TAB_TITLES ? (tabParam as Tab) : "overview";
  const [queryParam, setQueryParam] = useUrlParam("q");
  const searchQuery = queryParam || "";

  // switching pages drops the other page's search and filters
  // each page is its own history step, so the browser back button returns to the page before
  const changeTab = (tab: Tab) => {
    if (tab === activeTab) return;
    setUrlParams({ q: null, sort: null, status: null, source: null, page: null, template: null, range: null });
    setTabParam(tab === "overview" ? null : tab, "push");
    window.scrollTo({ top: 0 });
  };

  const changeSearch = (text: string) => setQueryParam(text);
  const [sortParam, setSortParam] = useUrlParam("sort");
  const sortBy = sortParam === "name" || sortParam === "created" ? sortParam : "edited";

  const [templateView, setTemplateView] = useState(initialTemplateView);
  const changeView = (view: TemplateView) => {
    setTemplateView(view);
    savePreference(TEMPLATE_VIEW_COOKIE, view);
  };

  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [isCreateKeyOpen, setIsCreateKeyOpen] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ rawKey: string; keyName: string } | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);
  const [showSignOut, setShowSignOut] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const showSearch = activeTab === "templates" && initialTemplates.length > 0;
  const isModalOpen = isCreateTemplateOpen || isCreateKeyOpen || Boolean(newlyCreatedKey) || showSignOut;

  // shortcuts: ctrl+f or / focuses search, n opens the create dialog for the current page
  useEffect(() => {
    if (isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const focusSearch = (isModifier(e) && e.key.toLowerCase() === "f") || (e.key === "/" && !isTyping(e));
      if (focusSearch && showSearch) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key.toLowerCase() === "n" && !isTyping(e) && !isModifier(e) && !e.altKey) {
        if (activeTab === "api-keys") setIsCreateKeyOpen(true);
        else if (activeTab !== "logs") setIsCreateTemplateOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSearch, isModalOpen, activeTab]);

  // sign out goes through a form post, so the server clears the session cookie
  const handleSignOut = () => {
    setIsSigningOut(true);
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/auth/signout";
    document.body.appendChild(form);
    form.submit();
  };

  const links: SidebarLink[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, href: "/console" },
    { id: "templates", label: "Templates", icon: FileText, href: "/console?tab=templates", count: initialTemplates.length },
    { id: "api-keys", label: "API keys", icon: KeyRound, href: "/console?tab=api-keys", count: initialApiKeys.length },
    { id: "logs", label: "Logs", icon: ScrollText, href: "/console?tab=logs", count: totalLogCount },
  ];

  const displayName = userName || userEmail;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh flex bg-page">
        <CollapsibleSidebar
          brand={{ href: "/", logo: <Logo size={24} />, name: "DocEngine" }}
          links={links}
          activeId={activeTab}
          onSelect={(id) => changeTab(id as Tab)}
          mobileOpen={isMenuOpen}
          onMobileClose={closeMenu}
          footer={
            <>
              <WorkerStatus />
              <SidebarEntry icon={BookOpen} label="API docs" href="/docs" />
              <ActionMenu
                side="top"
                align="start"
                matchTriggerWidth
                heading={userEmail}
                items={[
                  { label: "Switch theme", icon: ThemeIcon, onSelect: toggleTheme },
                  { label: "Sign out", icon: LogOut, onSelect: () => setShowSignOut(true), danger: true },
                ]}
                trigger={
                  <button
                    type="button"
                    title={userEmail}
                    data-no-press
                    className="w-full h-11 px-1.5 flex items-center gap-2.5 rounded-md whitespace-nowrap text-left hover:bg-surface-subtle data-[state=open]:bg-surface-subtle cursor-pointer transition-colors"
                  >
                    <span className="w-6 h-6 shrink-0 rounded-full bg-terracotta/15 text-terracotta text-[11px] font-semibold flex items-center justify-center uppercase">
                      {displayName.charAt(0)}
                    </span>
                    <span className="app-sidebar-label min-w-0 flex-1">
                      <span className="block text-xs font-medium text-primary truncate">{displayName}</span>
                      {userName && <span className="block text-[10px] text-muted truncate">{userEmail}</span>}
                    </span>
                    <ChevronsUpDown className="app-sidebar-label w-3.5 h-3.5 text-muted shrink-0" />
                  </button>
                }
              />
            </>
          }
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {/* page title with the actions for this page */}
          <header className="sticky top-0 z-20 min-h-12 px-4 sm:px-6 py-2 flex flex-wrap items-center gap-2 border-b border-theme bg-surface">
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="md:hidden -ml-1.5 h-8 w-8 inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-subtle cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-semibold text-primary mr-auto">{TAB_TITLES[activeTab]}</h1>

            {/* shortcuts need a keyboard, so the button is left out on phones */}
            <div className="hidden sm:block">
              <ShortcutHelp shortcuts={CONSOLE_SHORTCUTS} />
            </div>

            {showSearch && (
              <>
                <div className="flex items-center gap-0.5 border border-theme rounded-md p-0.5 bg-surface-subtle">
                  <button type="button" onClick={() => changeView("list")} className={viewButton(templateView === "list")} title="List" aria-label="List view">
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => changeView("grid")} className={viewButton(templateView === "grid")} title="Grid" aria-label="Grid view">
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>
                <SelectMenu
                  label="Sort templates"
                  value={sortBy}
                  onChange={(value) => setSortParam(value === "edited" ? null : value)}
                  options={[
                    { value: "edited", label: "Last edited" },
                    { value: "created", label: "Newest" },
                    { value: "name", label: "Name" },
                  ]}
                />
              </>
            )}

            {/* search takes its own row on phones */}
            {showSearch && (
              <div className="relative w-full sm:w-56 sm:order-none order-last">
                <input
                  ref={searchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => changeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    // escape clears the search and leaves the field
                    if (e.key === "Escape") {
                      changeSearch("");
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Search name or id"
                  className="h-8 w-full pl-3 pr-12 text-xs bg-surface border border-theme rounded-md text-primary placeholder:text-muted focus:outline-none focus:border-muted transition-colors"
                />
                <kbd className="hidden sm:block absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted pointer-events-none">
                  Ctrl F
                </kbd>
              </div>
            )}

            {/* hidden on an empty list, the empty state has its own button */}
            {(activeTab === "overview" || (activeTab === "templates" && initialTemplates.length > 0)) && (
              <button type="button" onClick={() => setIsCreateTemplateOpen(true)} className={headerButton} title="New template (N)" aria-label="New template">
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New template</span>
              </button>
            )}
            {activeTab === "api-keys" && initialApiKeys.length > 0 && (
              <button type="button" onClick={() => setIsCreateKeyOpen(true)} className={headerButton}>
                <Plus className="w-3.5 h-3.5" />
                New API key
              </button>
            )}
          </header>

          <main className="flex-1 px-4 sm:px-6 py-4">
            {activeTab === "overview" && (
              <ConsoleOverview
                templates={initialTemplates}
                apiKeyCount={initialApiKeys.length}
                logs={initialLogs}
                totalLogCount={totalLogCount}
                onOpenCreate={() => setIsCreateTemplateOpen(true)}
                onOpenCreateKey={() => {
                  changeTab("api-keys");
                  setIsCreateKeyOpen(true);
                }}
                onShowTab={changeTab}
              />
            )}

            {activeTab === "templates" && (
              <TemplateList
                templates={initialTemplates}
                userId={userId}
                onOpenCreate={() => setIsCreateTemplateOpen(true)}
                searchQuery={searchQuery}
                onClearSearch={() => changeSearch("")}
                sortBy={sortBy}
                view={templateView}
              />
            )}

            {activeTab === "api-keys" && (
              <div className="space-y-3">
                {initialApiKeys.length > 0 && (
                  <p className="text-xs text-muted">
                    Use a key as a Bearer token for <span className="font-mono text-primary">POST /api/generate-pdf</span>.
                  </p>
                )}
                <ApiKeyList apiKeys={initialApiKeys} onOpenCreate={() => setIsCreateKeyOpen(true)} />
              </div>
            )}

            {activeTab === "logs" && (
              <GenerationLogList logs={initialLogs} totalCount={totalLogCount} initialPageSize={initialPageSize} />
            )}
          </main>
        </div>
      </div>

      <CreateTemplateModal
        isOpen={isCreateTemplateOpen}
        onClose={() => setIsCreateTemplateOpen(false)}
        userId={userId}
      />
      <CreateApiKeyModal
        isOpen={isCreateKeyOpen}
        userId={userId}
        onClose={() => setIsCreateKeyOpen(false)}
        onCreated={(rawKey, keyName) => setNewlyCreatedKey({ rawKey, keyName })}
      />
      <SecretKeyDisplayModal
        isOpen={Boolean(newlyCreatedKey)}
        rawKey={newlyCreatedKey?.rawKey || null}
        keyName={newlyCreatedKey?.keyName || ""}
        onClose={() => setNewlyCreatedKey(null)}
      />
      <ConfirmationDialog
        isOpen={showSignOut}
        title="Sign out"
        description="You will need to sign in again to see your templates."
        confirmLabel="Sign out"
        variant="primary"
        isLoading={isSigningOut}
        onConfirm={handleSignOut}
        onClose={() => setShowSignOut(false)}
      />
    </MotionConfig>
  );
}
