"use client";

import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronsUpDown,
  ClipboardCheck,
  DatabaseBackup,
  FileSpreadsheet,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Sun,
  Users,
  Warehouse,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";
import { APP_NAV_SECTIONS, type NavItemConfig } from "./nav-config";
import { useUiPreferences } from "./providers";

export interface ShellWorkspace {
  id: string;
  code: string;
  name: string;
  isDemo?: boolean;
}

export interface ShellUser {
  id: string;
  email: string;
  fullName: string;
  roleLabels: string[];
  permissions: string[];
  isSuperAdmin?: boolean;
}

function renderIcon(key: NavItemConfig["iconKey"], className = "h-4 w-4 shrink-0") {
  switch (key) {
    case "dashboard":
      return <LayoutDashboard className={className} />;
    case "workspaces":
      return <Building2 className={className} />;
    case "warehouses":
      return <Warehouse className={className} />;
    case "catalog":
      return <Boxes className={className} />;
    case "assets":
      return <Flame className={className} />;
    case "schedule":
      return <CalendarClock className={className} />;
    case "visits":
      return <ClipboardCheck className={className} />;
    case "workOrders":
      return <Wrench className={className} />;
    case "approvals":
      return <CheckSquare className={className} />;
    case "compliance":
      return <ShieldAlert className={className} />;
    case "imports":
      return <FileSpreadsheet className={className} />;
    case "reports":
      return <BarChart3 className={className} />;
    case "users":
      return <Users className={className} />;
    case "audit":
      return <History className={className} />;
    case "settings":
      return <Settings className={className} />;
    case "health":
      return <Activity className={className} />;
    case "backups":
      return <DatabaseBackup className={className} />;
  }
}

/**
 * Exact Vesta `AdminPageLayout` / `WorkspacePageScaffold` geometry:
 * - 48px sticky header spanning full width
 * - 240px expanded / 54px collapsed desktop sidebar with hover-expand + shadow-lg
 * - Mobile slide-out drawer
 * - Sunken page canvas (`bg-ds-surface-sunken`)
 */
export function AppShell({
  user,
  activeWorkspace,
  workspaces = [],
  children,
}: {
  user: ShellUser;
  activeWorkspace?: ShellWorkspace | null;
  workspaces?: ShellWorkspace[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { preferences, toggleSidebar, toggleTheme } = useUiPreferences();
  const [hovered, setHovered] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isCollapsed = preferences.isDesktopSidebarCollapsed;
  const isExpanded = !isCollapsed || hovered;

  const permissionSet = new Set(user.permissions);
  const canSwitchWorkspace = Boolean(user.isSuperAdmin || workspaces.length > 1);

  const visibleSections = APP_NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (item.superAdminOnly) return Boolean(user.isSuperAdmin);
      return !item.permission || permissionSet.has(item.permission);
    }),
  })).filter((section) => section.items.length > 0);

  async function handleSwitchWorkspace(workspaceId: string) {
    if (workspaceId === activeWorkspace?.id) return;
    const res = await fetch("/api/v1/workspaces/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId }),
    });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div
      className={cn(
        "w-full h-svh max-h-svh overflow-hidden grid grid-rows-[48px_minmax(0,1fr)]",
        isCollapsed
          ? "sm:grid-cols-[54px_minmax(0,1fr)] grid-cols-[minmax(0,1fr)]"
          : "sm:grid-cols-[240px_minmax(0,1fr)] grid-cols-[minmax(0,1fr)]",
      )}
    >
      {/* 48px Sticky Top Header (mirrors Vesta AdminHeader / WorkspaceHeader) */}
      <header className="row-start-1 col-span-full sticky top-0 z-[200] h-12 flex items-center justify-between gap-ds-space-100 px-ds-space-150 bg-ds-surface border-b border-ds-border">
        {/* TopNavStart */}
        <div className="flex items-center gap-ds-space-100 min-w-0">
          <div className="hidden sm:flex">
            <IconButton
              icon={isCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={toggleSidebar}
              testId="sidebar-toggle"
            />
          </div>
          <div className="flex sm:hidden">
            <IconButton
              icon={<PanelLeftOpen className="h-4 w-4" />}
              label="Open navigation"
              onClick={() => setMobileOpen(true)}
            />
          </div>
          <Link href="/" className="flex items-center gap-ds-space-100 min-w-0">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-ds-border-radius-100 bg-ds-background-danger-bold text-ds-text-inverse shrink-0">
              <Flame className="h-3.5 w-3.5" />
            </span>
            <span className="text-[14px] font-semibold text-ds-text truncate">AMC Tracker</span>
          </Link>
          <span className="hidden sm:inline-block h-4 w-px bg-ds-border mx-ds-space-050" />
          {canSwitchWorkspace ? (
            <Menu as="div" className="relative min-w-0">
              <MenuButton
                data-testid="workspace-switcher"
                className="flex items-center gap-1.5 rounded-ds-border-radius-100 px-2 py-1 text-[12px] font-medium text-ds-text hover:bg-ds-background-neutral-subtle-hovered max-w-[240px]"
              >
                <Building2 className="h-3.5 w-3.5 text-ds-icon-subtle shrink-0" />
                <span className="truncate">{activeWorkspace?.name ?? "Select workspace"}</span>
                <ChevronsUpDown className="h-3 w-3 text-ds-icon-subtlest shrink-0" />
              </MenuButton>
              <MenuItems className="absolute left-0 mt-1 w-64 rounded-ds-border-radius-200 bg-ds-surface-overlay border border-ds-border shadow-[var(--token--ds-shadow-overlay)] p-ds-space-075 focus:outline-none z-[300]">
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-ds-text-subtlest">
                  Workspaces
                </p>
                <div className="max-h-60 overflow-y-auto space-y-[2px]">
                  {workspaces.map((ws) => {
                    const isActive = ws.id === activeWorkspace?.id;
                    return (
                      <MenuItem key={ws.id}>
                        {({ focus }) => (
                          <button
                            type="button"
                            onClick={() => void handleSwitchWorkspace(ws.id)}
                            className={cn(
                              "w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-ds-border-radius-100 text-left text-[13px]",
                              focus && "bg-ds-background-neutral-subtle-hovered",
                              isActive ? "font-semibold text-ds-text-selected bg-ds-background-selected" : "text-ds-text",
                            )}
                          >
                            <span className="min-w-0 truncate">
                              <span className="block truncate">{ws.name}</span>
                              <span className="block text-[11px] font-mono text-ds-text-subtlest">
                                {ws.code}
                                {ws.isDemo ? " · DEMO" : ""}
                              </span>
                            </span>
                            {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-ds-icon-brand" />}
                          </button>
                        )}
                      </MenuItem>
                    );
                  })}
                </div>
                {user.isSuperAdmin && (
                  <div className="mt-1 pt-1 border-t border-ds-border">
                    <MenuItem>
                      {({ focus }) => (
                        <Link
                          href="/admin/workspaces"
                          className={cn(
                            "w-full flex items-center gap-2 px-2 py-1.5 rounded-ds-border-radius-100 text-[12px] font-medium text-ds-text-brand",
                            focus && "bg-ds-background-neutral-subtle-hovered",
                          )}
                        >
                          <Building2 className="h-3.5 w-3.5" />
                          <span>Manage all workspaces</span>
                        </Link>
                      )}
                    </MenuItem>
                  </div>
                )}
              </MenuItems>
            </Menu>
          ) : (
            <span className="hidden md:inline-block text-[12px] text-ds-text-subtle truncate max-w-[240px]">
              {activeWorkspace?.name ?? "Default Workspace"}
            </span>
          )}
        </div>

        {/* TopNavEnd */}
        <div className="flex items-center gap-ds-space-100 shrink-0">
          <IconButton
            icon={preferences.theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            label={preferences.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            onClick={toggleTheme}
            testId="theme-toggle"
          />

          <Menu as="div" className="relative">
            <MenuButton className="flex items-center gap-ds-space-075 rounded-ds-border-radius-100 px-ds-space-075 py-ds-space-050 hover:bg-ds-background-neutral-subtle-hovered">
              <Avatar name={user.fullName} size="sm" />
              <span className="hidden md:inline-block text-[13px] font-medium text-ds-text max-w-[140px] truncate">
                {user.fullName}
              </span>
            </MenuButton>
            <MenuItems className="absolute right-0 mt-1 w-60 rounded-ds-border-radius-200 bg-ds-surface-overlay border border-ds-border shadow-[var(--token--ds-shadow-overlay)] p-ds-space-100 focus:outline-none z-[300]">
              <div className="px-ds-space-100 py-ds-space-100 border-b border-ds-border mb-ds-space-050 flex flex-col gap-1">
                <p className="text-[13px] font-semibold text-ds-text truncate">{user.fullName}</p>
                <p className="text-[12px] text-ds-text-subtle truncate">{user.email}</p>
                {user.roleLabels.length > 0 && (
                  <p className="text-[11px] font-medium text-ds-text-brand truncate">
                    {user.roleLabels.join(", ")}
                  </p>
                )}
              </div>
              <MenuItem>
                {({ focus }) => (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={cn(
                      "w-full flex items-center gap-ds-space-100 px-ds-space-100 py-ds-space-075 rounded-ds-border-radius-100 text-[13px] text-ds-text-danger",
                      focus && "bg-ds-background-danger",
                    )}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                )}
              </MenuItem>
            </MenuItems>
          </Menu>
        </div>
      </header>

      {/* Desktop Collapsible Hover-Expand Sidebar */}
      <aside
        onMouseEnter={() => isCollapsed && setHovered(true)}
        onMouseLeave={() => isCollapsed && setHovered(false)}
        className={cn(
          "hidden sm:flex row-start-2 col-start-1 sticky top-[48px] left-0 h-[calc(100svh-48px)] z-[150]",
          "transition-width duration-300 ease-in-out",
          isExpanded ? "w-60" : "w-14",
        )}
      >
        <nav
          aria-label="Main navigation"
          className={cn(
            "w-full h-full flex flex-col border-r border-ds-border bg-ds-surface overflow-y-auto overflow-x-hidden py-ds-space-150",
            hovered && isCollapsed && "shadow-lg",
          )}
        >
          {visibleSections.map((section, sIdx) => (
            <div key={sIdx} className={cn("px-ds-space-075", sIdx > 0 && "mt-ds-space-200")}>
              {section.title && isExpanded && (
                <p className="px-ds-space-100 mb-ds-space-050 text-[11px] font-bold uppercase tracking-[0.04em] text-ds-text-subtlest truncate">
                  {section.title}
                </p>
              )}
              <ul className="space-y-[2px]">
                {section.items.map((item) => {
                  const active =
                    item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        title={!isExpanded ? item.label : undefined}
                        className={cn(
                          "flex items-center gap-ds-space-100 h-8 rounded-ds-border-radius-100 text-[13px] font-medium transition-colors duration-small",
                          isExpanded ? "px-ds-space-100" : "justify-center px-0",
                          active
                            ? "bg-ds-background-selected text-ds-text-selected"
                            : "text-ds-text-subtle hover:bg-ds-background-neutral-subtle-hovered hover:text-ds-text",
                        )}
                      >
                        {renderIcon(item.iconKey)}
                        {isExpanded && (
                          <>
                            <span className="truncate flex-1">{item.label}</span>
                            {item.phaseBadge && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-ds-background-neutral text-ds-text-subtlest">
                                {item.phaseBadge}
                              </span>
                            )}
                          </>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[250] sm:hidden flex">
          <div className="fixed inset-0 bg-ds-blanket" onClick={() => setMobileOpen(false)} />
          <nav className="relative z-10 w-[260px] max-w-[85vw] h-full bg-ds-surface border-r border-ds-border flex flex-col overflow-y-auto py-ds-space-150 shadow-xl">
            <div className="flex items-center justify-between px-ds-space-150 pb-ds-space-150 border-b border-ds-border">
              <span className="font-semibold text-[14px] text-ds-text">Navigation</span>
              <IconButton icon={<X className="h-4 w-4" />} label="Close navigation" onClick={() => setMobileOpen(false)} />
            </div>
            {visibleSections.map((section, sIdx) => (
              <div key={sIdx} className="px-ds-space-100 mt-ds-space-150">
                {section.title && (
                  <p className="px-ds-space-100 mb-ds-space-050 text-[11px] font-bold uppercase tracking-[0.04em] text-ds-text-subtlest">
                    {section.title}
                  </p>
                )}
                <ul className="flex flex-col gap-1">
                  {section.items.map((item) => {
                    const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={cn(
                            "flex items-center gap-ds-space-100 h-9 px-ds-space-100 rounded-ds-border-radius-100 text-[14px] font-medium",
                            active
                              ? "bg-ds-background-selected text-ds-text-selected"
                              : "text-ds-text-subtle hover:bg-ds-background-neutral-subtle-hovered",
                          )}
                        >
                          {renderIcon(item.iconKey)}
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.phaseBadge && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-ds-background-neutral text-ds-text-subtlest">
                              {item.phaseBadge}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      )}

      {/* Main Content Area */}
      <main className="row-start-2 col-start-1 sm:col-start-2 overflow-y-auto bg-ds-surface-sunken p-ds-space-200 sm:p-ds-space-300">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
    </div>
  );
}
