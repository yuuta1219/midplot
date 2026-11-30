#!/usr/bin/env node
// ブラウザの画面だけを起動する: node board.mjs
import { startServer, DEFAULT_PORT } from './lib/server.mjs';
import { storiesDir } from './lib/store.mjs';

try {
  await startServer({ port: DEFAULT_PORT });
  console.log(`midplot: http://localhost:${DEFAULT_PORT}`);
  console.log(`話のファイル: ${storiesDir()}`);
} catch (e) {
  if (e.code === 'EADDRINUSE') {
    console.log(`もう起動している: http://localhost:${DEFAULT_PORT}`);
  } else {
    throw e;
  }
}
