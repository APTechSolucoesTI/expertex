"use client";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Activity,
  Boxes,
  ChevronRight,
  ClipboardList,
  FileBarChart,
  History,
  Import,
  LayoutDashboard,
  Menu,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  Truck,
  Wrench,
} from "lucide-react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { GlobalSearch } from "./global-search";
import { UserMenu } from "./user-menu";

const navigation = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    permission: "dashboard:view",
  },
  {
    href: "/pcp",
    label: "PCP Administrativo",
    icon: Activity,
    permission: "pcp:view",
  },
  {
    href: "/pedidos",
    label: "Ordens de Produção",
    icon: ClipboardList,
    permission: "orders:view",
  },
  { heading: "Cadastros" },
  {
    href: "/clientes",
    label: "Clientes",
    icon: UsersRound,
    permission: "customers:view",
  },
  {
    href: "/terceiros",
    label: "Terceiros",
    icon: Truck,
    permission: "third_parties:view",
  },
  {
    href: "/produtos",
    label: "Produtos",
    icon: Boxes,
    permission: "products:view",
  },
  {
    href: "/materiais",
    label: "Materiais",
    icon: PackageSearch,
    permission: "materials:view",
  },
  { heading: "Análise" },
  {
    href: "/relatorios",
    label: "Relatórios",
    icon: FileBarChart,
    permission: "reports:view",
  },
  {
    href: "/importacoes",
    label: "Importações",
    icon: Import,
    permission: "imports:view",
  },
  { heading: "Administração" },
  {
    href: "/usuarios",
    label: "Usuários",
    icon: Users,
    permission: "users:view",
  },
  {
    href: "/perfis",
    label: "Perfis de acesso",
    icon: ShieldCheck,
    permission: "roles:view",
  },
  {
    href: "/auditoria",
    label: "Auditoria",
    icon: History,
    permission: "audit:view",
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    icon: Settings,
    permission: "settings:view",
  },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [fromPcpDetail, setFromPcpDetail] = useState(false);
  useEffect(() => {
    setFromPcpDetail(
      /^\/pedidos\/[^/]+$/.test(pathname) &&
        new URLSearchParams(window.location.search).get("origem") === "pcp",
    );
  }, [pathname]);
  const userQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
    retry: false,
  });
  useEffect(() => {
    if (
      userQuery.error &&
      "status" in userQuery.error &&
      userQuery.error.status === 401
    )
      router.replace("/login");
  }, [userQuery.error, router]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  if (userQuery.isLoading)
    return (
      <div className="flex min-h-dvh">
        <aside className="hidden w-64 border-r bg-card p-4 lg:block">
          <Skeleton className="h-14 w-full" />
          <div className="mt-8 space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        </aside>
        <main className="flex-1 p-6">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="mt-8 h-[520px] w-full" />
        </main>
      </div>
    );
  if (userQuery.isError || !userQuery.data)
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <div className="max-w-md text-center">
          <Wrench className="mx-auto size-9 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-semibold">
            Não foi possível conectar ao sistema
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Verifique se a API e o banco de dados estão disponíveis.
          </p>
          <Button className="mt-5" onClick={() => userQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      </main>
    );
  return (
    <div className="min-h-dvh bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r bg-sidebar transition-[width] lg:flex lg:flex-col",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <Navigation
          pathname={
            fromPcpDetail &&
            userQuery.data.permissions.includes("pcp:view") &&
            /^\/pedidos\/[^/]+$/.test(pathname)
              ? "/pcp"
              : pathname
          }
          user={userQuery.data}
          collapsed={collapsed}
          onNavigate={() => setMobile(false)}
          onToggleCollapse={() => setCollapsed((value) => !value)}
        />
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetTitle className="sr-only">Navegação principal</SheetTitle>
          <Navigation
            pathname={
              fromPcpDetail &&
              userQuery.data.permissions.includes("pcp:view") &&
              /^\/pedidos\/[^/]+$/.test(pathname)
                ? "/pcp"
                : pathname
            }
            user={userQuery.data}
            collapsed={false}
            onNavigate={() => setMobile(false)}
          />
        </SheetContent>
      </Sheet>
      <div
        className={cn(
          "transition-[padding]",
          collapsed ? "lg:pl-[72px]" : "lg:pl-64",
        )}
      >
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/92 px-4 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobile(true)}
            aria-label="Abrir menu"
          >
            <Menu className="size-5" />
          </Button>
          <Button
            variant="outline"
            className="h-9 min-w-0 flex-1 justify-start gap-2 text-muted-foreground sm:max-w-sm"
            onClick={() => setSearchOpen(true)}
          >
            <Search className="size-4" />
            <span className="truncate">Buscar OS, cliente, produto…</span>
            <kbd className="ml-auto hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] sm:inline">
              Ctrl K
            </kbd>
          </Button>
          <div className="ml-auto">
            <UserMenu user={userQuery.data} />
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}

function Navigation({
  pathname,
  user,
  collapsed,
  onNavigate,
  onToggleCollapse,
}: {
  pathname: string;
  user: User;
  collapsed: boolean;
  onNavigate: () => void;
  onToggleCollapse?: () => void;
}) {
  return (
    <>
      <div
        className={cn(
          "relative flex shrink-0 flex-col items-center overflow-hidden border-b bg-sidebar px-3",
          onToggleCollapse ? "h-28" : "h-24 justify-center",
          collapsed ? "pt-2" : "pt-1",
        )}
      >
        {collapsed ? (
          <Image
            src="/expertex-mark.svg"
            alt="Expertex"
            width={40}
            height={40}
            priority
            className="size-10 object-contain"
          />
        ) : (
          <Image
            src="/expertex-logo.png"
            alt="Expertex"
            width={176}
            height={98}
            priority
            className="h-[76px] w-auto max-w-full object-contain"
          />
        )}
        {onToggleCollapse && (
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "absolute bottom-2 size-8 rounded-md text-sidebar-foreground hover:bg-muted",
              collapsed ? "left-1/2 -translate-x-1/2" : "right-3",
            )}
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        )}
      </div>
      <nav
        className="flex-1 overflow-y-auto p-3"
        aria-label="Navegação principal"
      >
        {navigation.map((item) => {
          if ("heading" in item)
            return collapsed ? (
              <div key={item.heading} className="my-3 border-t" />
            ) : (
              <p
                key={item.heading}
                className="mb-1 mt-5 px-3 text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground"
              >
                {item.heading}
              </p>
            );
          if (!user.permissions.includes(item.permission)) return null;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={cn(
                "mb-1 flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-muted hover:text-foreground",
                active && "bg-accent text-accent-foreground",
                collapsed && "justify-center px-0",
              )}
            >
              <Icon className="size-[18px] shrink-0" />
              {!collapsed && (
                <>
                  <span>{item.label}</span>
                  {active && <ChevronRight className="ml-auto size-3.5" />}
                </>
              )}
            </Link>
          );
        })}
      </nav>
      <div
        className={cn(
          "border-t p-3 text-[11px] text-muted-foreground",
          collapsed && "hidden",
        )}
      >
        Expertex PCP · v1.0
      </div>
    </>
  );
}
