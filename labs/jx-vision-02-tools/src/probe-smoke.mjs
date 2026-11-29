import { startServer, launchBrowser, openPage, CHROME } from './lib/browser.mjs';
import fs from 'node:fs';

const { server, port } = await startServer();
const browser = await launchBrowser();
const { page } = await openPage(browser, `http://127.0.0.1:${port}/src/probe.html`, { width: 640, height: 360 });
const info = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl2 = c.getContext('webgl2');
  const dbg = gl2 && gl2.getExtension('WEBGL_debug_renderer_info');
  return {
    webgl2: !!gl2,
    vendor: dbg ? gl2.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : null,
    renderer: dbg ? gl2.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
    maxTexture: gl2 ? gl2.getParameter(gl2.MAX_TEXTURE_SIZE) : null,
  };
});
console.log(JSON.stringify({ chrome: CHROME, exists: fs.existsSync(CHROME), ...info }, null, 2));
await browser.close();
server.close();
