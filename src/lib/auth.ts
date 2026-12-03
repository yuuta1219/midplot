import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { lazyDb, schema } from '@/db';
import { appUrl } from './app-url';

export const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
/** 開発中だけ、Google なしで入れる「開発用ログイン」を出す */
export const devLoginEnabled = process.env.NODE_ENV !== 'production';

export const auth = betterAuth({
  baseURL: appUrl(),
  database: drizzleAdapter(lazyDb, {
    provider: 'pg',
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  socialProviders: googleEnabled
    ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! } }
    : {},
  // メアドとパスワードだけで登録できる（メールの確認はしない）
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  // プラン。登録する人が自分で決めることはできない（input: false）
  user: { additionalFields: { plan: { type: 'string', required: false, defaultValue: 'free', input: false } } },
  plugins: [nextCookies()],
});
