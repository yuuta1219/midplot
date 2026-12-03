/**
 * このアプリの URL。BETTER_AUTH_URL があればそれ、
 * Vercel の本番なら本番のドメイン、どちらもなければローカル。
 */
export function appUrl() {
  const fromEnv = process.env.BETTER_AUTH_URL
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
    || 'http://localhost:3000';
  return fromEnv.replace(/\/$/, '');
}
