'use client';
import { useState } from 'react';
import { createTokenAction, deleteTokenAction } from '@/app/actions';
import { toast } from './common';

type T = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null };

const fmt = (s: string | null) => (s ? new Date(s).toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' }) : 'まだ');

export function TokensPanel({ mcpUrl, initial }: { mcpUrl: string; initial: T[] }) {
  const [tokens, setTokens] = useState(initial);
  const [name, setName] = useState('Claude Code');
  const [fresh, setFresh] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await createTokenAction(name);
    if (!r.ok) return toast(r.error);
    setFresh(r.value.token);
    setTokens((l) => [{ id: r.value.id, name: name.trim() || 'Claude', prefix: r.value.token.slice(0, 7), createdAt: new Date().toISOString(), lastUsedAt: null }, ...l]);
  };

  const token = fresh ?? '<トークン>';
  const codeCmd = `claude mcp add --transport http --scope user midplot ${mcpUrl} \\\n  --header "Authorization: Bearer ${token}"`;
  const desktop = JSON.stringify({
    mcpServers: { midplot: { command: 'npx', args: ['-y', 'mcp-remote', mcpUrl, '--header', `Authorization: Bearer ${token}`] } },
  }, null, 2);

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast('コピーした'));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="panel">
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>1. トークンを作る</h2>
        <form onSubmit={create} style={{ display: 'flex', gap: 8 }}>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="名前（どこで使うか）" />
          <button className="btn primary">作る</button>
        </form>
        {fresh && (
          <div style={{ marginTop: 14 }}>
            <p className="err" style={{ margin: '0 0 6px' }}>このトークンは今しか見られない。下のコマンドごとコピーしてね。</p>
            <div className="code">{fresh}</div>
          </div>
        )}
      </section>

      <section className="panel">
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>2. Claude Code に登録する</h2>
        <p className="muted" style={{ margin: '0 0 8px', fontSize: 13 }}>ターミナルで実行する。どのフォルダの Claude Code からでも使えるようになる。</p>
        <div className="code">{codeCmd}</div>
        <button className="btn small" style={{ marginTop: 8 }} onClick={() => copy(codeCmd.replace('\\\n  ', ''))}>コピー</button>
        <details style={{ marginTop: 16 }}>
          <summary className="muted" style={{ cursor: 'pointer', fontSize: 13 }}>Claude Desktop のとき</summary>
          <p className="muted" style={{ fontSize: 13 }}>~/Library/Application Support/Claude/claude_desktop_config.json に足して、Desktop を再起動する。</p>
          <div className="code">{desktop}</div>
          <button className="btn small" style={{ marginTop: 8 }} onClick={() => copy(desktop)}>コピー</button>
        </details>
      </section>

      <section className="panel">
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>作ったトークン</h2>
        {tokens.length === 0 ? <p className="muted" style={{ margin: 0 }}>まだない</p> : (
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead><tr className="muted" style={{ textAlign: 'left' }}><th>名前</th><th>はじめ</th><th>作った</th><th>最後に使った</th><th /></tr></thead>
            <tbody>
              {tokens.map((t) => (
                <tr key={t.id} style={{ borderTop: '1px solid var(--line)' }}>
                  <td style={{ padding: '6px 0' }}>{t.name}</td>
                  <td><code>{t.prefix}…</code></td>
                  <td>{fmt(t.createdAt)}</td>
                  <td>{fmt(t.lastUsedAt)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn small danger" onClick={async () => {
                      if (!confirm(`「${t.name}」のトークンを消す？ これを使っている Claude はつながらなくなる`)) return;
                      await deleteTokenAction(t.id);
                      setTokens((l) => l.filter((x) => x.id !== t.id));
                    }}>消す</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
