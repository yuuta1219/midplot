import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'midplot',
  description: '三幕構成（Save the Cat の15ビート）で小説を書く。Claude から MCP で直せる',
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
