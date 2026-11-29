import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = new URL('../packages/content/src/canon-runtime.json', import.meta.url);
const output = new URL('../packages/content/src/canon-runtime-v1.1-candidate.json', import.meta.url);
const version = '1.1-candidate';
const rules = new Map([
  ['faction_yuqing_ge', [/（标题跨图折行，012 小标题"中的朝圣之地"与 011 末尾句级衔接）/u, '']],
  ['faction_yantian_zong', [/宗门以阵、符、卜三道冠绝天下（中州顶尖势力清单内同名条目），正道联盟的首席智囊。/u, '']],
  ['faction_daguangming_si', [/，章名与 028 中州顶尖势力清单条目一致）/u, '']],
  ['faction_jingang_buhai_gu', [/（章名以补020[^\n]+已归位）/u, '']],
]);
const editorMarker = /⟦(?:疑似缺失|待确认)：|\[看不清|【待归属】|标题跨图折行|(?:原|补)\d{3}|页首被裁|章名与 \d{3}|中州顶尖势力清单内同名条目/u;

export function createCanonV11Candidate(previous) {
  if (previous.schemaVersion !== 1 || previous.activeVersion !== '1.0' || !previous.receiptsComplete) {
    throw new Error('CANON_V11_REQUIRES_REVIEWED_CANON_1_0');
  }
  const edited = new Set();
  const entries = previous.entries.map(entry => {
    const replace = rules.get(entry.id);
    function clean(text) {
      const cleanText = replace ? text.replace(...replace) : text;
      if (editorMarker.test(cleanText)) throw new Error('CANON_V11_EDITOR_MARKER:' + entry.id);
      if (cleanText !== text) edited.add(entry.id);
      return cleanText;
    }
    return {
      ...entry, canonVersion: version, title: clean(entry.title), content: clean(entry.content),
      ...(entry.sections ? { sections: entry.sections.map(section => ({
        title: clean(section.title),
        content: clean(section.content),
      })) } : {}),
    };
  });
  if (edited.size !== rules.size) throw new Error('CANON_V11_BASE_REVIEW_REQUIRED');
  return { schemaVersion: 1, activeVersion: version, receiptsComplete: false, entries };
}

export async function checkCanonV11Candidate({ write = false } = {}) {
  const previous = JSON.parse(await readFile(source, 'utf8'));
  const candidate = createCanonV11Candidate(previous);
  const bytes = JSON.stringify(candidate, null, 2) + '\n';
  if (write) {
    await writeFile(output, bytes);
  } else if (await readFile(output, 'utf8') !== bytes) {
    throw new Error('CANON_V11_ARTIFACT_STALE: run node scripts/build-canon-runtime-v11.mjs --write');
  }
  console.log('Canon 1.1 candidate: ' + candidate.entries.length + ' entries, receiptsComplete=false');
}


if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--write')) {
    throw new Error('Usage: node scripts/build-canon-runtime-v11.mjs [--write]');
  }
  await checkCanonV11Candidate({ write: args[0] === '--write' });
}
