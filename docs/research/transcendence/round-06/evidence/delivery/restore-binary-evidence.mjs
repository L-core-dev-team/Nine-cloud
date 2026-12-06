/** Reconstruct immutable evidence into a new directory; never overwrite files. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve, sep } from 'node:path';

const archive = resolve(import.meta.dirname, '../..');
const output = process.argv[2];
assert.ok(output && isAbsolute(output), 'Pass an absolute, not-yet-existing output directory');
const manifest = JSON.parse(await readFile(new URL('./binary-storage.json', import.meta.url), 'utf8'));
assert.equal(manifest.format, 'transcendence-r06-binary-storage-parts-v1');
const contained = (root, path) => {
  assert.ok(typeof path === 'string' && !isAbsolute(path));
  const result = resolve(root, path);
  assert.ok(result.startsWith(resolve(root) + sep), 'Evidence path escaped its root');
  return result;
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const restored = [];
// Validate every byte before creating any output.
for (const item of manifest.files) {
  const buffers = [];
  for (const part of item.parts) {
    const bytes = await readFile(contained(archive, part.relativePath));
    assert.equal(bytes.length, part.bytes);
    assert.ok(bytes.length <= manifest.chunkSizeLimit);
    assert.equal(sha256(bytes), part.sha256);
    buffers.push(bytes);
  }
  const bytes = Buffer.concat(buffers);
  assert.equal(bytes.length, item.originalBytes);
  assert.equal(sha256(bytes), item.originalSha256);
  const gitSha = createHash('sha1').update('blob ' + bytes.length + String.fromCharCode(0)).update(bytes).digest('hex');
  assert.equal(gitSha, item.originalGitBlobSha);
  restored.push({ item, bytes, path: contained(output, item.originalRelativePath) });
}
await mkdir(output, { recursive: false });
for (const { item, bytes, path } of restored) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes, { flag: 'wx' });
  assert.equal(sha256(await readFile(path)), item.originalSha256);
  console.log(JSON.stringify({ path, bytes: bytes.length, sha256: item.originalSha256 }));
}
