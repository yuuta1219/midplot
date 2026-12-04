import Link from 'next/link';
import { SITE } from '@/lib/site';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-in">
        <Link href="/" className="logo">mid<span>plot</span></Link>
        <nav aria-label="サイトの情報">
          <Link href="/#how">使いかた</Link>
          <Link href="/terms">利用規約</Link>
          <Link href="/privacy">プライバシーポリシー</Link>
          <a href={SITE.contactUrl} target="_blank" rel="noopener noreferrer">お問い合わせ</a>
        </nav>
        <small>© {new Date().getFullYear()} midplot</small>
      </div>
    </footer>
  );
}
