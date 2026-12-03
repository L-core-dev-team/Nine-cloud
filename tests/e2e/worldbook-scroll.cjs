const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const host = new URL(process.env.JX_SCROLL_TEST_ORIGIN || 'http://127.0.0.1:19180');
  assert.equal(host.hostname, '127.0.0.1');
  const executablePath = process.env.PLAYWRIGHT_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    // This flow uses a local IndexedDB save. It should not perform a world turn or need auth.
    let mutations = 0;
    await page.route('**/api/**', route => {
      if (route.request().method() !== 'GET') mutations++;
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto(new URL('/lobby', host).href);
    await page.evaluate(() => {
      localStorage.setItem('jiuxiao_v1_library', JSON.stringify({ version: 1, active: 'old-1', saves: [{
        id: 'old-1', name: '旧库修士', turn: 2,
        messages: Array.from({ length: 40 }, (_, index) => ({ role: 'assistant', content: '旧档正文 ' + index })),
        player: { 姓名: '旧库修士' }, world: { location: '山门' },
      }] }));
    });
    await page.reload();
    await page.getByRole('button', { name: '下载原文备份并迁移' }).click();
    await page.getByText(/已迁移 1 份旧局/).waitFor();
    await page.getByRole('button', { name: '继续游玩' }).click();
    await page.getByRole('heading', { name: '旧库修士' }).waitFor();
    const reading = page.locator('.story-reading');
    const before = await reading.evaluate(element => {
      element.scrollTop = 280;
      const position = element.scrollTop;
      // Model a font arriving between a programmatic/assistive scroll and its scroll event.
      document.fonts.dispatchEvent(new Event('loadingdone'));
      return position;
    });
    assert.ok(before > 0);
    await page.locator('.game-tools').getByRole('button', { name: '世界设定' }).evaluate(button => button.click());
    await page.getByRole('button', { name: '返回当前行旅' }).click();
    await reading.waitFor();
    await page.waitForFunction(offset => Math.abs(document.querySelector('.story-reading').scrollTop - offset) <= 2, before);
    assert.ok(Math.abs(await reading.evaluate(element => element.scrollTop) - before) <= 2);
    assert.equal(mutations, 0);
    console.log(JSON.stringify({ mode: process.env.JIUXIAO_NARRATIVE_N3 || 'off', before, after: await reading.evaluate(e => e.scrollTop), mutations }));
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
