import type { Metadata } from 'next';
import { appUrl } from '@/lib/app-url';
import { SITE } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: `${SITE.name} | ${SITE.tagline}`,
  description: SITE.description,
  openGraph: { title: `${SITE.name} | ${SITE.tagline}`, description: SITE.description, siteName: SITE.name, locale: 'ja_JP', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        {children}
        <div id="toast" className="toast" role="status" />
      </body>
    </html>
  );
}
