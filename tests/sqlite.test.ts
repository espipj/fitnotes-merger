import test from 'node:test';
import assert from 'node:assert/strict';

import { sqlWasmLoadError } from '../src/core/sqlite.js';

test('SQLite loader error preserves the original error as its cause', () => {
  const cause = new Error('script blocked');
  const error = sqlWasmLoadError(cause);

  assert.equal(error.cause, cause);
  assert.match(error.message, /failed to load vendor\/sql-wasm\.js: script blocked\./);
  assert.match(error.message, /same directory as index\.html/);
});

test('SQLite loader error formats non-Error rejection values', () => {
  const error = sqlWasmLoadError({ message: 'network down' });
  assert.equal(error.message.includes('network down'), true);
  assert.deepEqual(error.cause, { message: 'network down' });
});
