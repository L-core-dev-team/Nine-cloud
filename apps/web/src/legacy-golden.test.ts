import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serializeSaveForExport } from './export-save';
import { migrateLegacyLibraryText, parseLegacySave } from './legacy';

const directory = new URL('../../../tests/fixtures/legacy/', import.meta.url);
const fixture = (name: string) => readFileSync(new URL(name, directory), 'utf8');
const fixedId = '178b91eb-9de2-4c2f-af42-c830a6571f55';

function importFile(filename: string, source = fixture(filename)) {
  return parseLegacySave(new File([source], filename), source);
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0
    ).map(([key, item]) => [key, canonical(item)]));
  }
  return value;
}

function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}

describe('historical save and library fixtures', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-26T00:00:00.000Z'));
    vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(fixedId);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([
    ['native-v1-empty.json', 'nativeEmpty'],
    ['native-v1-local-save.json', 'nativeWithQueue'],
    ['legacy-chat.json', 'legacyChat'],
    ['legacy-page.html', 'legacyHtml'],
  ] as const)('keeps %s stable across import, export and reimport', (filename, key) => {
    const original = importFile(filename);
    const exported = serializeSaveForExport(original);
    expect(digest(JSON.parse(exported))).toBe(golden[key]);
    expect(importFile('exported.json', exported)).toEqual(original);
    expect(original.ruleVersion).toBe('rules-not-signed');
    expect(original.status).toBe('pending_rules');
    if (key === 'nativeWithQueue') {
      const source = JSON.parse(fixture(filename)).save;
      expect(original.messages).toEqual(source.messages);
      expect(original.pendingQueue).toEqual(source.pendingQueue);
      expect(original.legacyArchive).toEqual(source.legacyArchive);
    }
    if (key === 'legacyHtml') {
      expect(original.messages).toEqual(['旧局 九霄旧局 我走到山门 前，守门弟子说：<先登记>。 测试 & 样本']);
    }
  });

  it('retains original library entries and sanitizes invalid storage ids', () => {
    const source = fixture('legacy-library.json');
    const saves = migrateLegacyLibraryText(source);
    expect(saves.map(save => save.saveId)).toEqual(['fixture-library-001', fixedId]);
    expect(saves.map(save => save.legacyArchive?.payload)).toEqual(JSON.parse(source).saves);
    const exports = saves.map(save => serializeSaveForExport(save));
    expect(digest(exports.map(text => JSON.parse(text)))).toBe(golden.library);
    expect(exports.map(text => importFile('exported.json', text))).toEqual(saves);
  });

  it('rejects truncated native data and unsupported library formats', () => {
    const source = fixture('native-v1-local-save.json');
    expect(() => importFile('native.json', source.slice(0, 55))).toThrow('JSON legacy save is malformed');
    expect(() => migrateLegacyLibraryText('{"version":2,"saves":[]}')).toThrow('Legacy library shape is unsupported');
  });
});

const golden = {
  nativeEmpty: 'd6b504d7ebd66073435fa2cb5215404bec0c2935cd616f2000a4fa1f2b88a529',
  nativeWithQueue: '3a893f569a09a1f7b7dc4b520ef67706c0810a62fd05af4dd715765636b278fe',
  legacyChat: '217d04e2c18bc075b3e5a906c8157da77c66306bcce46d7f8a9753ddd429b67c',
  legacyHtml: 'f9d58a7678062306f6e3241caaa155a18b9bb3f8128fcd76da92a13168cec3e5',
  library: 'c902703a5276ac6e907aeea2f4e67a48319a75818048a7b4dbc300b073c37d3b',
};
