const fs = require('fs');
const path = './bench_wasm.wasm';
(async () => {
  const bytes = fs.readFileSync(path);
  const t0 = process.hrtime.bigint();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const t1 = process.hrtime.bigint();
  const out = instance.exports.bench(60);
  const t2 = process.hrtime.bigint();
  const sec = Number(t2 - t1) / 1e9;
  console.log(JSON.stringify({
    backend: 'rust-wasm', n: 256, iters: 60,
    seconds: Number(sec.toFixed(5)),
    ns_per_cell_iter: Number((sec / (256 * 256 * 60) * 1e9).toFixed(3)),
    checksum: Number(out.toFixed(4)),
    wasm_bytes: bytes.length,
    instantiate_ms: Number((Number(t1 - t0) / 1e6).toFixed(2)),
  }, null, 2));
})();
