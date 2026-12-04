import Image from 'next/image';
import Link from 'next/link';
import { SiteFooter } from '@/components/SiteFooter';
import { TopBar } from '@/components/TopBar';
import { getUser } from '@/lib/session';
import { SITE } from '@/lib/site';

const FEATURES = [
  { img: 'beats', title: '15ビート', text: 'Save the Cat の15ビートが最初から並んでいる。各ビートに何を書くかのヒントつき。' },
  { img: 'board', title: '場面カード', text: '40枚のカードをビートの上に並べる。ドラッグで入れかえ、出てくる人物も付けられる。' },
  { img: 'timeline', title: '時系列と感情グラフ', text: '作中の日時を入れると時系列表に。主人公の気持ちの上がり下がりもグラフで見える。' },
  { img: 'chapters', title: '本文', text: '幕 → 章 → 話の木で書く。縦書きのプレビューで、本のように読み返せる。' },
  { img: 'relations', title: '人物と相関図', text: '人物の欲しいもの・弱さ・秘密まで。相関図は「表向き」「真相」など何枚でも。' },
  { img: 'foreshadows', title: '伏線の工程表', text: 'どこで張って、どこで回収するか。工程表で、回収し忘れがひと目でわかる。' },
];

const STEPS = [
  { title: '登録する', text: 'メールアドレスとパスワードだけ。無料。' },
  { title: 'プロットを作る', text: 'タイトルとログライン（ひとことの説明）を入れる。' },
  { title: '15ビートを埋める', text: '物語の骨組み。全部でなくていい、書けるところから。' },
  { title: 'カードに分ける', text: '場面をカードにして、ビートの上に並べる。' },
  { title: '本文を書く', text: '章と話を作って書く。Claude に手伝ってもらってもいい。' },
  { title: '伏線を回収する', text: '工程表で未回収の伏線を確かめて、最後まで書ききる。' },
];

const ASKS = [
  '「15ビートを読んで、ミッドポイントが弱いところを指摘して」',
  '「第3話の誤字と、ひらく漢字を直して」',
  '「まだ回収していない伏線を一覧にして」',
  '「第2章の場面をカードに分けて、作中の日時も入れて」',
];

const FAQ = [
  { q: 'ほかの人に、自分のプロットが見られることはある？', a: 'ない。プロットは書いた本人だけが開ける。Claude からつなぐときも、本人が発行したトークンで、本人のプロットだけを読み書きする。' },
  { q: 'Claude を使わなくても使える？', a: '使える。ブラウザだけで、15ビート・カード・本文・伏線を全部あつかえる。' },
  { q: 'どの AI ツールからつなげる？', a: 'いまは Claude Code。Codex などほかのツールにも、これから対応していく予定。' },
  { q: '料金は？', a: '無料。無料プランで作れるプロットは1つまで。' },
  { q: 'パスワードを忘れたら？', a: `${SITE.contactLabel} に連絡してほしい。本人であることを確かめて対応する。` },
];

export default async function Home() {
  const user = await getUser();
  const cta = user
    ? <Link href="/plots" className="btn primary lp-cta">プロット一覧へ</Link>
    : <Link href="/login?mode=signup" className="btn primary lp-cta">無料ではじめる</Link>;
  return (
    <>
      <TopBar user={user} guest />
      <main className="lp">
        <section className="lp-hero">
          <div className="lp-hero-text">
            <p className="lp-kicker">小説のプロット管理アプリ</p>
            <h1>三幕構成で、<br /><span className="nowrap">Claude と小説を書く。</span></h1>
            <p className="lp-lead">15ビート・場面カード・本文・伏線・人物を、ひとつの場所に。Claude Code から頼むと、画面がその場で書きかわる。</p>
            <div className="lp-actions">
              {cta}
              <a href="#how" className="btn ghost lp-cta">使いかたを見る</a>
            </div>
          </div>
          <Image src="/lp/hero.jpg" alt="三つの列に並んだカードを赤い糸がつないでいる机の上" width={1536} height={864} priority className="lp-hero-img" />
        </section>

        <section className="lp-sec" id="features">
          <h2>できること</h2>
          <div className="lp-features">
            {FEATURES.map((f) => (
              <article key={f.img} className="lp-feature">
                <Image src={`/lp/${f.img}.jpg`} alt={`${f.title}の画面`} width={1280} height={800} />
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-sec lp-mcp" id="claude">
          <div className="lp-mcp-text">
            <h2>Claude から、そのまま直せる</h2>
            <p>midplot は MCP（AI ツールとアプリをつなぐしくみ）に対応している。Claude Code に話しかけるだけで、本文の直し・カードの整理・伏線の登録ができて、ブラウザの画面にすぐ出る。</p>
            <ul className="lp-asks">{ASKS.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
          <Image src="/lp/mcp.jpg" alt="ノートパソコンとブラウザのあいだを紙飛行機が行き来している" width={1200} height={900} className="lp-mcp-img" />
        </section>

        <section className="lp-sec" id="how">
          <h2>使いかた</h2>
          <ol className="lp-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}><span className="lp-step-no">{i + 1}</span><b>{s.title}</b><p>{s.text}</p></li>
            ))}
          </ol>

          <h3 className="lp-sub">Claude Code とつなぐ</h3>
          <ol className="lp-connect">
            <li>ログインして、上の「Claude とつなぐ」を開く</li>
            <li>「1. トークンを作る」の「作る」を押す。「2. Claude Code に登録する」のコマンドをコピーする</li>
            <li>ターミナルに貼って実行する
              <pre><code>claude mcp add --transport http --scope user midplot https://midplot-iota.vercel.app/api/mcp --header &quot;Authorization: Bearer &lt;あなたのトークン&gt;&quot;</code></pre>
            </li>
            <li>Claude Code で「midplot のプロットを読んで」と話しかける</li>
          </ol>
          <p className="lp-note">トークンはパスワードと同じ。人に見せたり、ファイルに書いてコミットしたりしない。漏れたかもと思ったら、設定画面で消せばすぐ使えなくなる。</p>
        </section>

        <section className="lp-sec" id="faq">
          <h2>よくある質問</h2>
          <div className="lp-faq">
            {FAQ.map((f) => (
              <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
            ))}
          </div>
        </section>

        <section className="lp-end">
          <h2>まずは1本、骨組みから。</h2>
          <p>登録は無料。メールアドレスとパスワードだけではじめられる。</p>
          {cta}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
