// 投影梯度 NNLS：minimize 0.5||Ax-b||² + 0.5λ||x||²  s.t. x >= 0
// 用 FISTA 加速，比主动集法实现更简单也更稳
export function pgnnls(A, b, lam = 0.01, iters = 20000) {
  const m = A.length, n = A[0].length;
  // 预计算 A'A 和 A'b
  const AtA = Array.from({ length: n }, () => new Float64Array(n));
  const Atb = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < m; k++) s += A[k][i] * A[k][j];
      AtA[i][j] = s;
    }
    let s = 0;
    for (let k = 0; k < m; k++) s += A[k][i] * b[k];
    Atb[i] = s;
  }
  // 最大特征值（Lipschitz 常数）—— 幂迭代
  let v = new Float64Array(n).fill(1 / Math.sqrt(n));
  let L = 1;
  for (let it = 0; it < 200; it++) {
    const nv = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0; for (let j = 0; j < n; j++) s += AtA[i][j] * v[j];
      nv[i] = s;
    }
    let nrm = 0; for (let i = 0; i < n; i++) nrm += nv[i] * nv[i];
    nrm = Math.sqrt(nrm);
    L = nrm;
    if (nrm < 1e-12) break;
    for (let i = 0; i < n; i++) v[i] = nv[i] / nrm;
  }
  const step = 1 / (L + lam);
  let x = new Float64Array(n);
  let xPrev = new Float64Array(n);
  let tk = 1;
  for (let it = 0; it < iters; it++) {
    // FISTA：y_k = x_k + (t_k-1)/t_{k+1} * (x_k - x_{k-1})
    const tn = (1 + Math.sqrt(1 + 4 * tk * tk)) / 2;
    const coef = (tk - 1) / tn;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = x[i] + coef * (x[i] - xPrev[i]);
    // x_{k+1} = prox(y_k - step * grad(y_k))
    const g = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0; for (let j = 0; j < n; j++) s += AtA[i][j] * y[j];
      g[i] = s + lam * y[i] - Atb[i];
    }
    for (let i = 0; i < n; i++) {
      const v2 = y[i] - step * g[i];
      xPrev[i] = x[i];
      x[i] = v2 > 0 ? v2 : 0;
    }
    tk = tn;
  }
  return Array.from(x);
}
