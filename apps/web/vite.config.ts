import { defineConfig, loadEnv, searchForWorkspaceRoot, type Plugin } from 'vite';
import { candidateMedia } from './tianguang-media.ts';
import react from '@vitejs/plugin-react';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { requireReleasedMedia } from '../../scripts/audit/media-release-check.mjs';
import { resolveWebBuildTarget } from '../../scripts/build/build-target.mjs';

const webRoot = fileURLToPath(new URL('./', import.meta.url));
const pagesApprovedFont: Plugin = { name: 'pages-approved-font', apply: 'build', generateBundle() {
  for (const name of ['ma-shan-zheng-brand.woff2', 'OFL-MaShanZheng.txt', 'OFL-NotoSerifSC.txt']) {
    this.emitFile({ type: 'asset', fileName: `fonts/${name}`, source: readFileSync(new URL(`./public/fonts/${name}`, import.meta.url)) });
  }
} };

// Vite runs in production mode for `pnpm build`, but the workspace build needs a
// testable bundle that still contains the candidate scene media (the foundation
// e2e asserts those posters are served) even though their licences are pending.
// The release licence gate therefore stays opt-in through an explicit target, and
// CI proves it fails closed in a dedicated `JIUXIAO_BUILD_TARGET=release` step.
//
// The risk that gate must not carry is a silent typo: `relese` or `staging` used
// to behave exactly like `test`, skipping the audit with no signal. Recognise the
// intended targets explicitly and reject anything else, so a misspelling is a
// build error rather than an unlicensed bundle.
const BUILD_TARGET = resolveWebBuildTarget();
const preview1 = process.env.JIUXIAO_RELEASE_CHANNEL === 'preview-1';
if (preview1 && BUILD_TARGET !== 'release') throw new Error('PREVIEW_1_REQUIRES_RELEASE_MEDIA_GATE');
// `release` audits the media receipts; `cloudflare-preview` packages via its own
// approval-gated copier; `test` is the workspace/e2e bundle. Anything else — a
// typo, an unknown CI variable — must fail rather than silently skip the gate.
// Unknown targets and Pages test builds are rejected by the shared resolver.

function requirePublicPreviewApi(raw: string | undefined) {
  // A frontend-only preview is allowed without a backend. The transport rejects
  // API requests in that case, rather than calling a localhost or SPA endpoint.
  if (!raw?.trim()) return;
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('VITE_API_BASE_URL must be an absolute HTTPS staging API URL.'); }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
    || url.pathname.replace(/\/+$/, '') !== '/api'
    || hostname === 'localhost' || hostname === '0.0.0.0' || hostname === '[::1]' || hostname.startsWith('127.')) {
    throw new Error('Pages preview VITE_API_BASE_URL must be a public HTTPS URL ending in /api; localhost is not usable.');
  }
}

export default defineConfig(({ mode }) => {
  const pagesPreview = BUILD_TARGET === 'cloudflare-preview';
  const releaseBuild = BUILD_TARGET === 'release';
  const apiTarget = process.env.JIUXIAO_API_TARGET || 'http://127.0.0.1:8787';
  const revivalSession = process.env.VITE_JX_TIANGUANG === '1' && ({
    'http://127.0.0.1:18751':'jx_r3_dev_session',
    'http://127.0.0.1:18750':'jx_closeout_dev_session',
    'http://127.0.0.1:18748':'jx_fidelity_dev_session',
    'http://127.0.0.1:18749':'jx_fidelity_qa_session',
    'http://127.0.0.1:18746':'jx_revival_dev_session',
    'http://127.0.0.1:18747':'jx_revival_qa_session',
  } as Record<string,string>)[apiTarget];
  if (pagesPreview) requirePublicPreviewApi(loadEnv(mode, webRoot, 'VITE_').VITE_API_BASE_URL);
  return {
    define: { 'import.meta.env.JIUXIAO_R2_CANDIDATE': JSON.stringify(BUILD_TARGET === 'test'), 'import.meta.env.JIUXIAO_PAGES_PREVIEW': JSON.stringify(pagesPreview), 'import.meta.env.JIUXIAO_PREVIEW_1': JSON.stringify(preview1) },
    // Do not copy public/ wholesale into a Pages preview. The preview packager copies
    // only runtime scene media after an explicit public-demo approval flag; release
    // builds continue to use the stricter media receipt gate below.
    publicDir: pagesPreview ? false : 'public',
    plugins: [react(), ...(BUILD_TARGET === 'test' ? [candidateMedia(process.env.VITE_JX_R3_WORLD === '1')] : []), {
      name: 'tianguang-local-playtest', apply: 'serve',
      transformIndexHtml() {
        if (revivalSession)
          return [{tag:'meta',attrs:{name:'ninecloud-isolated-playtest',content:'true'},injectTo:'head'}];
      },
    }, { name: 'media-release-gate', apply: 'build', buildStart() {
      if (releaseBuild) {
        const publicRoot = fileURLToPath(new URL('./public/', import.meta.url));
        requireReleasedMedia(JSON.parse(readFileSync(new URL('./public/scenes/candidate/asset-manifest.json', import.meta.url), 'utf8')), publicRoot);
      }
    } }, ...(pagesPreview ? [pagesApprovedFont] : [])],
    server: { port: 5173, strictPort: true,
      ...(process.env.VITE_JX_R3_WORLD==='1' && { fs: { allow:[searchForWorkspaceRoot(webRoot),
        realpathSync(fileURLToPath(new URL('./node_modules/@fontsource/noto-serif-sc/files/',import.meta.url)))] } }),
      proxy: { '/api': { target: apiTarget, changeOrigin: false, configure(proxy) {
        if (!revivalSession) return;
        // Cookies are host-scoped, even when two local candidates use different ports.
        // Only this candidate's guest session crosses its local review proxy.
        proxy.on('proxyReq',(upstream,req)=>{
          const tokens = (req.headers.cookie ?? '').split(';').map(cookie=>cookie.trim())
            .filter(cookie=>cookie.startsWith(revivalSession+'='));
          upstream.removeHeader('cookie');
          if (tokens.length === 1) upstream.setHeader('cookie','jx_session='+tokens[0]!.slice(revivalSession.length+1));
        });
        proxy.on('proxyRes',upstream=>{
          const cookies=upstream.headers['set-cookie'];
          if (cookies) upstream.headers['set-cookie']=cookies.map(cookie=>cookie.replace(/^jx_session=/,revivalSession+'='));
        });
      } } },
    },
  };
});
