// Poisson-Jacobi 基准（Rust 原生）。rustc -O bench.rs -o bench.exe
use std::time::Instant;

const N: usize = 512;
const ITERS: usize = 60;

fn main() {
    let mut a = vec![0.0f32; N * N];
    let mut b = vec![0.0f32; N * N];
    for i in 0..N {
        for j in 0..N {
            a[i * N + j] = ((j as f32 / N as f32 * 6.0 * std::f32::consts::PI).sin()
                * (i as f32 / N as f32 * 4.0 * std::f32::consts::PI).cos()) as f32;
        }
    }
    for i in 0..N {
        a[i * N] = 0.0; a[i * N + N - 1] = 0.0;
        a[i] = 0.0; a[(N - 1) * N + i] = 0.0;
    }
    let t = Instant::now();
    for _ in 0..ITERS {
        for i in 1..N - 1 {
            let row = i * N;
            for j in 1..N - 1 {
                b[row + j] = 0.25 * (a[row - N + j] + a[row + N + j] + a[row + j - 1] + a[row + j + 1]);
            }
        }
        std::mem::swap(&mut a, &mut b);
    }
    let dt = t.elapsed().as_secs_f64();
    let mut res = 0.0f64;
    let mut norm = 0.0f64;
    for i in 1..N - 1 {
        let row = i * N;
        for j in 1..N - 1 {
            let v = 0.25 * (a[row - N + j] + a[row + N + j] + a[row + j - 1] + a[row + j + 1]);
            res += ((v - a[row + j]) as f64).powi(2);
            norm += (a[row + j] as f64).powi(2);
        }
    }
    let exe = std::env::current_exe().unwrap();
    let size = std::fs::metadata(exe).unwrap().len();
    println!(
        "{{\"backend\":\"rust\",\"n\":{},\"iters\":{},\"seconds\":{:.5},\"ns_per_cell_iter\":{:.3},\"residual\":{:.6},\"checksum\":{:.4},\"binary_bytes\":{}}}",
        N, ITERS, dt, dt / (N * N * ITERS) as f64 * 1e9, (res / norm).sqrt(), a.iter().sum::<f32>(), size
    );
}
