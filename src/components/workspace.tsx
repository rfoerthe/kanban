"use client";
import { useTranslator } from "@/features/i18n/locale";

import { createContext, useContext, useState, type ReactNode } from "react";
import { create } from "zustand";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  Columns3,
  House,
  Search,
  ShieldCheck,
  Star,
  Workflow,
  Plug,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  PanelLeft,
  Settings,
  Users,
} from "lucide-react";
import { logout } from "@/features/auth/actions";
import type { BoardSummary, SafeUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { ThemeToggle } from "./theme-toggle";

type WorkspaceData = { user: SafeUser; boards: BoardSummary[]; now: number; unread: number };
const Context = createContext<WorkspaceData | null>(null);
const useNavigation = create<{ collapsed: boolean; toggle: () => void }>((set) => ({
  collapsed: false,
  toggle: () => set((state) => ({ collapsed: !state.collapsed })),
}));

export function useWorkspace() {
  const data = useContext(Context);
  if (!data) throw new Error("Missing workspace");
  return data;
}

export function useCanEdit(boardId?: string) {
  const { boards, user } = useWorkspace();
  if (user.role === "ADMIN") return true;
  if (user.role === "VIEWER") return false;
  return !boardId || !!boards.find((b) => b.id === boardId)?.canEdit;
}

function Navigation({ close }: { close?: () => void }) {
  const tr = useTranslator();

  const { user, boards, unread } = useWorkspace();
  const path = usePathname();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    setLeaving(true);
    try {
      await logout();
      router.replace("/login");
    } catch {
      setLeaving(false);
      setFailed(true);
    }
  }

  function link(href: string, label: string, icon: ReactNode) {
    const active = path === href || (href === "/tasks" && path.startsWith("/tasks/"));
    return (
      <Link
        key={href}
        href={href}
        prefetch={false}
        onClick={close}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4 [&_svg]:shrink-0",
          active && "bg-muted font-medium text-foreground"
        )}
      >
        {icon}
        <span className="truncate">{label}</span>
      </Link>
    );
  }

  return (
    <nav
      aria-label={tr("Workspace")}
      className="flex h-full min-h-0 flex-col gap-0.5 overflow-y-auto bg-sidebar p-3"
    >
      <Link
        href="/boards"
        onClick={close}
        className="mb-4 flex h-10 items-center gap-2 px-2 font-semibold tracking-tight"
      >
        <span className="rounded-lg bg-primary p-1.5 text-primary-foreground">
          <Columns3 className="size-4" />
        </span>
        Kanban
      </Link>
      {link("/dashboard", tr("Dashboard"), <House />)}
      {link("/inbox", tr("Inbox") + (unread ? " (" + unread + ")" : ""), <Bell />)}
      {link("/search", tr("Search"), <Search />)}
      {link("/boards", tr("Boards"), <LayoutGrid />)}
      {link("/tasks", tr("Tasks"), <ListChecks />)}
      {link("/planning", tr("Planning"), <CalendarDays />)}
      {link("/analytics", tr("Analytics"), <ChartNoAxesCombined />)}
      {boards.some((b) => b.canManage) && link("/automation", tr("Automation"), <Workflow />)}
      {link("/integrations", tr("Integrations"), <Plug />)}
      {boards.length > 0 && (
        <p className="mb-1 mt-6 px-3 text-xs font-medium text-muted-foreground">
          {tr("Your boards")}
        </p>
      )}
      <div className="min-h-16 flex-1 space-y-0.5 overflow-y-auto">
        {[...boards]
          .sort((a, b) => Number(b.favorite) - Number(a.favorite))
          .map((board) =>
            link(
              "/boards/" + board.id,
              board.title,
              board.favorite ? <Star className="fill-amber-400 text-amber-500" /> : <Columns3 />
            )
          )}
      </div>
      {user.role === "ADMIN" && link("/admin/workspace", tr("Administration"), <ShieldCheck />)}
      {user.role === "ADMIN" && link("/admin/users", tr("Users"), <Users />)}
      {link("/settings", tr("Settings"), <Settings />)}
      <div className="mt-2 flex items-center gap-2 border-t px-2 pt-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
          {user.firstName[0]}
          {user.lastName[0]}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">
            {user.firstName} {user.lastName}
          </div>
          <div className="truncate text-xs text-muted-foreground">@{user.username}</div>
        </div>
        <Button
          aria-label={tr("Sign out")}
          title={tr("Sign out")}
          variant="ghost"
          size="icon"
          disabled={leaving}
          onClick={signOut}
        >
          <LogOut />
        </Button>
      </div>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {tr("Sign out failed. Try again.")}
        </p>
      )}
    </nav>
  );
}

export function Workspace({
  user,
  boards,
  now,
  unread,
  children,
}: WorkspaceData & { children: ReactNode }) {
  const collapsed = useNavigation((state) => state.collapsed);
  return (
    <Context.Provider value={{ user, boards, now, unread }}>
      <div className="flex h-dvh overflow-hidden">
        {!collapsed && (
          <aside className="hidden w-60 shrink-0 border-r md:block">
            <Navigation />
          </aside>
        )}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
      </div>
    </Context.Provider>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  const tr = useTranslator();

  const { collapsed, toggle } = useNavigation();
  const [open, setOpen] = useState(false);
  return (
    <header className="flex min-h-15 shrink-0 items-center gap-2 border-b bg-card px-3 py-2 sm:px-5">
      <Button
        variant="ghost"
        size="icon"
        className="hidden md:inline-flex"
        aria-label={collapsed ? tr("Show sidebar") : tr("Hide sidebar")}
        onClick={toggle}
      >
        <PanelLeft />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label={tr("Open navigation")}
        onClick={() => setOpen(true)}
      >
        <Menu />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="gap-0 p-0">
          <SheetTitle className="sr-only">{tr("Navigation")}</SheetTitle>
          <Navigation close={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <h1
        className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight sm:text-lg"
        title={title}
      >
        {title}
      </h1>
      {children}
      <ThemeToggle />
    </header>
  );
}
