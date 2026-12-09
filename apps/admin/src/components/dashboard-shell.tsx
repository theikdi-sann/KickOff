'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronRight, Menu, ShieldCheck, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { PortalNav, type NavItem } from './portal-nav';
import { SignOutButton } from './sign-out-button';

export function DashboardShell({
  brandTitle,
  brandSubtitle,
  role,
  userEmail,
  navItems,
  accentStyle,
  children,
}: {
  brandTitle: string;
  brandSubtitle: string;
  role: string;
  userEmail: string;
  navItems: NavItem[];
  accentStyle: CSSProperties;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const activeItem = [...navItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) =>
      item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    );

  const initials = userEmail.slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 lg:flex" style={accentStyle}>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900 text-slate-300 transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800/80 px-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pitch text-[color:var(--brand-on-primary,#fff)] shadow-lg shadow-slate-950/40">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-white">{brandTitle}</p>
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {brandSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <PortalNav items={navItems} onNavigate={() => setOpen(false)} />
        </div>

        <div className="border-t border-slate-800/80 p-3">
          <div className="mb-3 flex items-center gap-2.5 px-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-white ring-1 ring-slate-700">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{userEmail}</p>
              <p className="truncate text-[10px] text-slate-400">{role}</p>
            </div>
          </div>
          <SignOutButton variant="dark" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="hidden text-slate-500 sm:inline">{brandTitle}</span>
            <ChevronRight className="hidden h-4 w-4 text-slate-300 sm:inline" />
            <span className="truncate font-semibold text-slate-900">
              {activeItem?.label ?? 'Overview'}
            </span>
          </div>
          <span className="ml-auto hidden rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-600 sm:inline">
            {role}
          </span>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
