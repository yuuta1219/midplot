'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function PlotTabs({ plotId }: { plotId: string }) {
  const path = usePathname();
  const base = `/plots/${plotId}`;
  const tabs = [
    { href: base, label: '15ビート' },
    { href: `${base}/board`, label: 'カード' },
    { href: `${base}/timeline`, label: '時系列' },
    { href: `${base}/chapters`, label: '本文' },
    { href: `${base}/characters`, label: '人物' },
    { href: `${base}/relations`, label: '相関図' },
    { href: `${base}/foreshadows`, label: '伏線' },
  ];
  return (
    <nav className="tabs">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={path === t.href ? 'on' : ''}>{t.label}</Link>
      ))}
    </nav>
  );
}
