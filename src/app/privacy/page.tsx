import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { title: 'プライバシーポリシー | midplot' };

export default function PrivacyPage() {
  return (
    <LegalPage title="プライバシーポリシー" updated="2026年12月4日">
      <p>{SITE.operator}（以下「運営者」）は、「midplot」（以下「本サービス」）で扱う利用者の情報を、このプライバシーポリシーに従って取り扱います。</p>

      <h2>1. 集める情報</h2>
      <ul>
        <li><b>登録の情報</b>: メールアドレス、パスワード（そのままでは保存せず、元に戻せない形に変換して保存します）</li>
        <li><b>利用者が入力したコンテンツ</b>: プロット・本文・場面カード・伏線・登場人物・相関図など</li>
        <li><b>ログインの情報</b>: ログイン状態を保つための Cookie、セッションの記録（IP アドレス・ブラウザの種類を含むことがあります）</li>
        <li><b>MCP のトークン</b>: 元に戻せない形に変換して保存します。最後に使われた日時を記録します</li>
      </ul>

      <h2>2. 使いみち</h2>
      <ul>
        <li>本サービスを提供するため（ログイン、データの保存・表示、MCP からの読み書き）</li>
        <li>不正な利用を防ぐため</li>
        <li>障害の調査や、お問い合わせへの対応のため</li>
      </ul>
      <p>広告のための追跡や、コンテンツの AI の学習への利用はしません。</p>

      <h2>3. 第三者への提供</h2>
      <p>法令にもとづく場合を除き、利用者の同意なしに個人情報を第三者に提供しません。</p>

      <h2>4. 外部のサービス</h2>
      <p>本サービスは、次の外部のサービスを使って動いています。データはこれらのサービスのサーバー（シンガポールの地域など、日本国外を含む）に保存・処理されます。</p>
      <ul>
        <li>Vercel（Vercel Inc.）: アプリの配信</li>
        <li>Neon（Databricks, Inc.）: データベース</li>
      </ul>
      <p>利用者が MCP で AI ツール（Claude Code など）とつないだ場合、AI ツールに渡したデータは、そのツールの提供者のプライバシーポリシーに従って扱われます。</p>

      <h2>5. Cookie</h2>
      <p>ログイン状態を保つために Cookie を使います。アクセス解析や広告のための Cookie は使っていません。</p>

      <h2>6. 登録の削除・情報の開示</h2>
      <p>登録の削除、保存されている情報の開示・訂正・削除を希望する場合は、お問い合わせ先までご連絡ください。本人であることを確かめたうえで対応します。</p>

      <h2>7. このポリシーの変更</h2>
      <p>必要に応じてこのポリシーを変更することがあります。変更後のポリシーは、本サービス上に掲載した時点から効力を持ちます。</p>

      <h2>お問い合わせ</h2>
      <p><a href={SITE.contactUrl} target="_blank" rel="noopener noreferrer">{SITE.contactLabel}</a></p>
    </LegalPage>
  );
}
