'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  CreditCard,
  LayoutDashboard,
  MapPin,
  ReceiptText,
  ScanLine,
  Shield,
  Smartphone,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type NavIcon =
  | 'dashboard'
  | 'users'
  | 'smartphone'
  | 'map-pin'
  | 'trophy'
  | 'receipt'
  | 'credit-card'
  | 'bell'
  | 'scan'
  | 'shield';

export type NavItem = {
  href: string;
  label: string;
  exact?: boolean;
  icon?: NavIcon;
  section?: string;
  badge?: string | number;
};

const icons: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  users: Users,
  smartphone: Smartphone,
  'map-pin': MapPin,
  trophy: Trophy,
  receipt: ReceiptText,
  'credit-card': CreditCard,
  bell: Bell,
  scan: ScanLine,
  shield: Shield,
};

export function PortalNav({
  items,
  onNavigate,
}: {
  items: NavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const groups: Array<{ section: string | undefined; items: NavItem[] }> = [];
  for (const item of items) {
    const group = groups.find((candidate) => candidate.section === item.section);
    if (group) group.items.push(item);
    else groups.push({ section: item.section, items: [item] });
  }

  return (
    <nav className="space-y-5">
      {groups.map((group) => (
        <div key={group.section ?? 'main'}>
          {group.section ? (
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {group.section}
            </p>
          ) : null}
          <div className="space-y-1">
            {group.items.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon ? icons[item.icon] : null;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-pitch text-[color:var(--brand-on-primary,#fff)] shadow-md shadow-slate-950/30'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  {Icon ? <Icon className="h-4 w-4 shrink-0" strokeWidth={2} /> : null}
                  <span className="truncate">{item.label}</span>
                  {item.badge !== undefined ? (
                    <span
                      className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        isActive ? 'bg-black/20 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
