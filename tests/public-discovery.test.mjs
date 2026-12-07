import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('public description is curated plain text and discoverable from the app shell', () => {
  const content = readFileSync(new URL('../static/llms.txt', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
  assert.ok(content.startsWith('# VCP Inspector\n\n> '));
  assert.ok(content.includes('\n## Protocol documentation\n'));
  assert.ok(!content.includes('github.com'));
  assert.ok(!content.includes('<html'));
  assert.ok(shell.includes('rel="describedby" href="%sveltekit.assets%/llms.txt" type="text/plain"'));
});

test('page template avoids raw HTML sinks and includes accessibility & external-link hardening', () => {
  const page = readFileSync(new URL('../src/routes/+page.svelte', import.meta.url), 'utf8');
  const layout = readFileSync(new URL('../src/routes/+layout.svelte', import.meta.url), 'utf8');
  for (const source of [page, layout]) {
    assert.equal(source.includes('{@html'), false, 'raw {@html} XSS sink is forbidden');
    assert.equal(source.includes('innerHTML'), false, 'innerHTML sink is forbidden');
  }
  assert.ok(page.includes('class="skip-link"'));
  assert.ok(page.includes('role="alert"'));
  assert.ok(page.includes('aria-live="polite"'));
  assert.ok(page.includes("event.key === 'Home'"));
  assert.ok(page.includes("event.key === 'End'"));
  assert.ok(page.includes('assuranceBadgeClass'));
  assert.ok(page.includes('rel="noopener noreferrer"'));
  assert.ok(page.includes('<th scope="row" class="detail-key">'));
});
