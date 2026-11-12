import { expect, it } from 'vitest';
import { build } from 'esbuild';
import { chromium, expect as browserExpect } from '@playwright/test';

it('keeps only the latest preview, preserves both callers disabled semantics and cancels unmounted work', async () => {
  const bundled = await build({
    stdin: {
      contents: `
    import React from 'react';import{createRoot}from'react-dom/client';
    import{useMarkdownPreview}from'./src/client/admin/posts/useMarkdownPreview';
    function Preview({body,enabled,retain,id,mode}){const state=useMarkdownPreview(body,enabled,retain,mode);return <output id={id} data-state={state.previewState}>{state.preview}</output>}
    function App(){const[body,setBody]=React.useState(''),[enabled,setEnabled]=React.useState(true),[mounted,setMounted]=React.useState(true),[mode,setMode]=React.useState(0);return <><input aria-label="Markdown" value={body} onChange={e=>setBody(e.target.value)}/><button onClick={()=>setEnabled(!enabled)}>toggle</button><button onClick={()=>setMounted(false)}>unmount</button><button onClick={()=>setMode(mode+1)}>cycle-mode</button>{mounted&&<><Preview id="clear" body={body} enabled={enabled} mode={mode}/><Preview id="retain" body={body} enabled={enabled} mode={mode} retain/></>}</>};createRoot(document.getElementById('root')).render(<App/>);`,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
  });
  const browser = await chromium.launch();
  const page = await browser.newPage(),
    old = [];
  let calls = 0;
  const check = browserExpect.configure({ timeout: 1800 });
  try {
    await page.route('http://preview.test/**', (route) =>
      route.fulfill({ body: '<div id="root"></div>', contentType: 'text/html' }),
    );
    await page.route('**/api/preview/markdown', async (route) => {
      calls++;
      const text = route.request().postDataJSON().markdown;
      if (text === 'old' || text === 'late') {
        old.push(route);
        return;
      }
      await route.fulfill({ json: { ok: true, data: { html: '<p>' + text + '</p>' } } });
    });
    await page.goto('http://preview.test/');
    await page.addScriptTag({ content: bundled.outputFiles[0].text });
    await page.getByLabel('Markdown').fill('old');
    await check.poll(() => old.length).toBe(2);
    await page.getByLabel('Markdown').fill('latest');
    await check(page.locator('#clear')).toHaveText('<p>latest</p>');
    for (const route of old)
      await route.fulfill({ json: { ok: true, data: { html: '<p>old</p>' } } });
    await page.waitForTimeout(100);
    expect(await page.locator('#retain').textContent()).toBe('<p>latest</p>');
    await page.getByLabel('Markdown').fill('late');
    await check.poll(() => old.length).toBe(4);
    await page.getByRole('button', { name: 'toggle', exact: true }).click();
    await check(page.locator('#clear')).toHaveText('');
    await check(page.locator('#retain')).toHaveText('<p>latest</p>');
    for (const route of old.slice(2))
      await route.fulfill({ json: { ok: true, data: { html: '<p>late</p>' } } });
    await check(page.locator('#clear')).toHaveText('<p>late</p>');
    await page.getByRole('button', { name: 'cycle-mode', exact: true }).click();
    await check(page.locator('#clear')).toHaveText('');

    await page.getByLabel('Markdown').fill('');
    await page.getByRole('button', { name: 'toggle', exact: true }).click();
    await check(page.locator('#retain')).toHaveText('');
    const completed = calls;
    await page.getByLabel('Markdown').fill('cancelled');
    await page.getByRole('button', { name: 'unmount', exact: true }).click();
    await page.waitForTimeout(500);
    expect(calls).toBe(completed);
  } finally {
    await browser.close();
  }
}, 12000);
