import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const pagePath = new URL('../app/page.tsx', import.meta.url);
const page = await readFile(pagePath, 'utf8');
const modalPath = new URL('../components/demo-modal.tsx', import.meta.url);
const modal = await readFile(modalPath, 'utf8');

test('landing page presents the three product sections and primary links', () => {
  for (const value of ['hero', 'system', 'purpose', 'Get started', 'https://github.com/PRIEYAN/ButterDB', 'https://github.com/PRIEYAN/butter-gateway', 'Prieyan']) {
    assert.match(page, new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('landing page wires the demo modal to local media', () => {
  assert.match(page, /DemoModal/);
  assert.match(modal, /role="dialog"/);
  assert.match(modal, /aria-label="Close demo"/);
  assert.match(modal, /\/demo\/butterdb-promo-with-audio\.mp4/);
  assert.match(modal, /\/demo\/final-60s\.png/);
  assert.match(modal, /onClose\(\)/);
});
