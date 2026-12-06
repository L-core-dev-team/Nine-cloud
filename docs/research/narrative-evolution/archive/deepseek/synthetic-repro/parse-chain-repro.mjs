// N3 生成协议解析链 · 合成最小复现（仓库外，无外部依赖，Node ≥ 18）
// 复刻自 apps/api/src/narrative-engine/n3/draft.ts 与 provider-wire.ts 的真实逻辑，
// 用于对照验证：JSON/纯文本/引用协议在转义、换行、截断、额外文本、重复键等变形下的行为。
// 所有输入均为合成样本，不含任何正式 G1 首稿内容。

import { Buffer } from 'node:buffer';

// ---- 复刻 draft.ts 的锚点协议 ----
function anchorToken(anchor) {
  return '[[' + (anchor.allowedFrame === 'narration' ? 'F' : 'Q') + ':' + anchor.ref + ']]';
}
class DraftError extends Error { constructor(code) { super(code); } }

const PROSE_REGEX = /^\s*\{\s*"prose"\s*:\s*"(?:[^"\\]|\\[\s\S])*"\s*\}\s*$/u;

function parseDraft(response, protocol) {
  if (response.finish === 'length') throw new DraftError('TRUNCATED');
  if (response.finish === 'refusal') throw new DraftError('REFUSAL');
  if (response.finish !== 'stop') throw new DraftError('TRANSPORT_UNKNOWN');
  if (typeof response.content !== 'string' || !response.content.trim()) throw new DraftError('OUTPUT_EMPTY');
  if (Buffer.byteLength(response.content) > 32_000 || /[\uD800-\uDFFF]/u.test(response.content) || response.content.includes('\0')) {
    throw new DraftError('OUTPUT_LIMIT');
  }
  if (protocol === 'plain-text-v1') return { prose: response.content.trim() };
  let decoded;
  try { decoded = JSON.parse(response.content); } catch { throw new DraftError('SCHEMA_INVALID'); }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded) || Object.keys(decoded).length !== 1 ||
    !('prose' in decoded) || typeof decoded.prose !== 'string') throw new DraftError('SCHEMA_INVALID');
  if (!decoded.prose.trim()) throw new DraftError('OUTPUT_EMPTY');
  if (/[\uD800-\uDFFF]/u.test(decoded.prose) || decoded.prose.includes('\0')) throw new DraftError('OUTPUT_LIMIT');
  if (!PROSE_REGEX.test(response.content)) throw new DraftError('SCHEMA_INVALID');
  return { prose: decoded.prose.trim() };
}

function renderDraft(draft, anchors) {
  const permitted = new Map(anchors.map((a) => [a.ref, a]));
  const used = new Set();
  let prose = '';
  for (const line of draft.prose.split(/\r\n|\n|\r/u)) {
    if (/\[\[\s*[A-Z]+\s*[:：]|\b[FQ]:[a-z]\d+\s*\]\]/u.test(line)) {
      const match = /^\[\[([FQ]):([a-z]\d+)\]\]$/u.exec(line.trim());
      if (!match) throw new DraftError('ANCHOR_WRONG_SCOPE');
      const anchor = permitted.get(match[2]);
      if (!anchor) throw new DraftError('ANCHOR_UNKNOWN');
      if (line.trim() !== anchorToken(anchor)) throw new DraftError('ANCHOR_WRONG_SCOPE');
      if (used.has(anchor.ref)) throw new DraftError('ANCHOR_DUPLICATE');
      used.add(anchor.ref);
      prose += anchor.renderedText;
    } else {
      prose += line;
    }
    prose += '\n';
  }
  if (anchors.some((a) => a.required && !used.has(a.ref))) throw new DraftError('ANCHOR_MISSING');
  return { prose: prose.slice(0, -1) };
}

// ---- 复刻 provider-wire.ts 的适配层 ----
const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const array = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (typeof v === 'string' ? v : '');

function wireChat(data, servedModels, maxOutputTokens) {
  if (!servedModels.includes(text(data.model))) return { finish: 'unknown', content: '', usageSeen: false };
  const usage = object(data.usage);
  const reported = usage.completion_tokens;
  if (typeof reported === 'number' && reported > maxOutputTokens) return { finish: 'length', content: '', usageSeen: true };
  const choice = object(array(data.choices)[0]);
  const message = object(choice.message);
  const reason = choice.finish_reason;
  const finish = message.refusal || reason === 'content_filter' ? 'refusal'
    : reason === 'length' ? 'length' : reason === 'stop' && !message.tool_calls ? 'stop' : 'unknown';
  return { finish, content: text(message.content), usageSeen: true };
}

function wireResponses(data, servedModels, maxOutputTokens) {
  if (!servedModels.includes(text(data.model))) return { finish: 'unknown', content: '', usageSeen: false };
  const usage = object(data.usage);
  const reported = usage.output_tokens;
  if (typeof reported === 'number' && reported > maxOutputTokens) return { finish: 'length', content: '', usageSeen: true };
  const items = array(data.output).map(object);
  const parts = items.filter((i) => i.type === 'message').flatMap((i) => array(i.content).map(object));
  const reason = object(data.incomplete_details).reason;
  const finish = parts.some((p) => p.type === 'refusal') || reason === 'content_filter' ? 'refusal'
    : reason === 'max_output_tokens' ? 'length'
      : data.status === 'completed' && items.every((i) => i.type === 'message' || i.type === 'reasoning') ? 'stop' : 'unknown';
  return { finish, content: parts.filter((p) => p.type === 'output_text').map((p) => text(p.text)).join(''), usageSeen: true };
}

// ---- 测试框架 ----
const anchors = [
  { ref: 'f1', settlementId: 'e:0', factRef: 'inv', form: 'resourceBalancePhrase', renderedText: '避水符剩一件。', required: true, allowedFrame: 'narration' },
  { ref: 'q2', settlementId: 'e:1', factRef: 'utt', form: 'quotedUtterance', renderedText: '岑九说：“我没上去过。”', required: true, allowedFrame: 'authorized_utterance' },
];
const results = [];
function check(name, fn, expectOk) {
  try { const v = fn(); results.push({ name, ok: true, value: v }); if (!expectOk) results[results.length - 1].note = 'UNEXPECTED_SUCCESS'; }
  catch (e) { results.push({ name, ok: false, error: e.code ?? e.message }); if (expectOk) results[results.length - 1].note = 'UNEXPECTED_FAILURE'; }
}
const jp = (content, finish = 'stop') => parseDraft({ content, finish, raw: {} }, 'json-prose-v1');
const pt = (content, finish = 'stop') => parseDraft({ content, finish, raw: {} }, 'plain-text-v1');

console.log('== A. JSON 信封：文学正文中的引号/换行如何被 JSON 字符串转义反噬 ==');
check('A1 基线：正确转义', () => jp('{"prose":"他说：\\"你好\\"，避水符剩一件。"}').prose, true);
check('A2 直引号未转义（模型最可能输出）', () => jp('{"prose":"他说："你好""}'), false);
check('A3 正文含裸换行（JSON 字符串内）', () => jp('{"prose":"第一行\n第二行"}'), false);
check('A4 DeepSeek JSON 模式：非法JSON被替换为空格', () => jp('     '), false);
check('A5 Markdown 围栏包裹', () => jp('```json\n{"prose":"你好"}\n```'), false);
check('A6 尾随说明文字', () => jp('{"prose":"你好"}以上为正文。'), false);
check('A7 重复键（JSON.parse 接受，regex 拒绝）', () => jp('{"prose":"甲","prose":"乙"}'), false);
check('A8 额外字段', () => jp('{"prose":"甲","标题":"乙"}'), false);
check('A9 正常转义换行 \\n（转义后合法）', () => jp('{"prose":"第一行\\n第二行"}').prose, true);

console.log('== B. 纯文本协议：同样内容无需转义 ==');
check('B1 直引号+裸换行（纯文本直接接受）', () => pt('他说："你好"\n避水符剩一件。').prose, true);
check('B2 纯文本+锚点行（可交付且锚点绑定）', () => renderDraft(pt('他说："你好"\n[[F:f1]]\n[[Q:q2]]'), anchors).prose, true);

console.log('== C. 引用/锚点协议（第二层机器格式）==');
check('C1 必需锚点缺失', () => renderDraft({ prose: '只有一句。' }, anchors), false);
check('C2 锚点错帧（F 写成 Q）', () => renderDraft({ prose: '[[Q:f1]]' }, anchors), false);
check('C3 锚点行混入正文', () => renderDraft({ prose: '[[F:f1]] 避水符' }, anchors), false);
check('C4 重复锚点', () => renderDraft({ prose: '[[F:f1]]\n[[F:f1]]\n[[Q:q2]]' }, anchors), false);
check('C5 正确锚点+自由正文', () => renderDraft({ prose: '旁白自由发挥。\n[[F:f1]]\n[[Q:q2]]\n后续。' }, anchors).prose, true);

console.log('== D. 模型适配层：served-model 硬门禁与用量核验 ==');
function wireCheck(name, actual, expect) {
  const pass = JSON.stringify(actual) === JSON.stringify(expect);
  results.push({ name, ok: pass, value: JSON.stringify(actual), note: pass ? '' : `EXPECTED ${JSON.stringify(expect)}` });
}
wireCheck('D1 Chat：served 模型名不匹配', wireChat({ model: 'deepseek-flash-20261101', choices: [{ finish_reason: 'stop', message: { content: '{"prose":"x"}' } }], usage: { completion_tokens: 3 } }, ['deepseek-flash'], 2048), { finish: 'unknown', content: '', usageSeen: false });
wireCheck('D2 Chat：正常 stop', wireChat({ model: 'deepseek-flash', choices: [{ finish_reason: 'stop', message: { content: '{"prose":"x"}' } }], usage: { completion_tokens: 3 } }, ['deepseek-flash'], 2048), { finish: 'stop', content: '{"prose":"x"}', usageSeen: true });
wireCheck('D3 Chat：finish=length', wireChat({ model: 'deepseek-flash', choices: [{ finish_reason: 'length', message: { content: '' } }], usage: { completion_tokens: 2048 } }, ['deepseek-flash'], 2048), { finish: 'length', content: '', usageSeen: true });
wireCheck('D4 Responses：served 模型名不匹配', wireResponses({ model: 'gpt-6-luna-2026-11-01', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"prose":"x"}' }] }], usage: { output_tokens: 3 } }, ['gpt-6-luna'], 2048), { finish: 'unknown', content: '', usageSeen: false });
wireCheck('D5 Responses：正常 completed', wireResponses({ model: 'gpt-6-luna', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"prose":"x"}' }] }], usage: { output_tokens: 3 } }, ['gpt-6-luna'], 2048), { finish: 'stop', content: '{"prose":"x"}', usageSeen: true });
wireCheck('D6 Responses：incomplete=max_output_tokens', wireResponses({ model: 'gpt-6-luna', status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [], usage: { output_tokens: 2048 } }, ['gpt-6-luna'], 2048), { finish: 'length', content: '', usageSeen: true });

// ---- 汇总 ----
console.log('\n===== 结果汇总 =====');
let unexpected = 0;
for (const r of results) {
  const tag = r.note ? ' ⚠ ' + r.note : '';
  const detail = r.ok ? (typeof r.value === 'string' ? JSON.stringify(r.value.slice(0, 40)) : 'ok') : ('→ ' + r.error);
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${tag}  ${detail}`);
  if (r.note) unexpected++;
}
console.log(`\n总用例 ${results.length}；${results.filter(r => r.ok).length} 成功 / ${results.filter(r => !r.ok).length} 失败；非预期结果 ${unexpected} 条。`);
