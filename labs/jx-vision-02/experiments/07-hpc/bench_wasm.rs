// WASM 版本：静态数组，Node 侧计时。rustc --target wasm32-unknown-unknown -O bench_wasm.rs --crate-type cdylib -o bench_wasm.wasm
const N: usize = 256;

static mut A: [f32; N * N] = [0.0; N * N];
static mut B: [f32; N * N] = [0.0; N * N];

#[no_mangle]
pub extern "C" fn bench(iters: u32) -> f32 {
    unsafe {
        for i in 0..N {
            for j in 0..N {
                A[i * N + j] = ((j as f32 / N as f32 * 6.0 * std::f32::consts::PI).sin()
                    * (i as f32 / N as f32 * 4.0 * std::f32::consts::PI).cos()) as f32;
            }
            A[i * N] = 0.0; A[i * N + N - 1] = 0.0;
            A[i] = 0.0; A[(N - 1) * N + i] = 0.0;
        }
        for _ in 0..iters {
            for i in 1..N - 1 {
                let row = i * N;
                for j in 1..N - 1 {
                    B[row + j] = 0.25
                        * (A[row - N + j] + A[row + N + j] + A[row + j - 1] + A[row + j + 1]);
                }
            }
            std::ptr::swap(&raw mut A, &raw mut B);
        }
        A.iter().sum()
    }
}
