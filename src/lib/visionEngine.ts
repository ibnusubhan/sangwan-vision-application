import type { MatchMetrics } from '../types';

const GRID_W = 160;
const GRID_H = 120;

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for visual inspection.'));
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  targetW: number,
  targetH: number,
  mirror = false,
) {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  if (!srcW || !srcH) return;

  const srcRatio = srcW / srcH;
  const dstRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstRatio;
    sy = (srcH - sh) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH);
  ctx.restore();
}

export function compressSourceToDataUrl(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxWidth = 960,
  quality = 0.85,
  mirror = false,
): string {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
  return canvas.toDataURL('image/jpeg', quality);
}

export async function readFileAsCompressedDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.85,
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
  const img = await loadImageElement(rawUrl);
  return compressSourceToDataUrl(img, maxWidth, quality, false);
}

function extractGrayAndEdges(data: Uint8ClampedArray, w: number, h: number) {
  const len = w * h;
  const gray = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const p = i * 4;
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  const edges = new Float32Array(len);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        -gray[idx - w - 1] +
        gray[idx - w + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + w - 1] +
        gray[idx + w + 1];
      const gy =
        -gray[idx - w - 1] -
        2 * gray[idx - w] -
        gray[idx - w + 1] +
        gray[idx + w - 1] +
        2 * gray[idx + w] +
        gray[idx + w + 1];
      edges[idx] = Math.sqrt(gx * gx + gy * gy);
    }
  }

  return { gray, edges };
}

function normalizedCorrelation(a: Float32Array, b: Float32Array): number {
  const len = a.length;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < len; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= len;
  meanB /= len;

  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < len; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }

  if (denA < 1e-3 && denB < 1e-3) return 1;
  if (denA < 1e-3 || denB < 1e-3) return 0;

  const r = num / Math.sqrt(denA * denB);
  return Math.max(0, Math.min(1, r));
}

function bhattacharyyaColorSimilarity(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  // 4x4x4 = 64 quantized RGB bins
  const bins = 64;
  const histA = new Float64Array(bins);
  const histB = new Float64Array(bins);
  const pixels = a.length / 4;

  for (let i = 0; i < a.length; i += 4) {
    const ba = ((a[i] >> 6) << 4) | ((a[i + 1] >> 6) << 2) | (a[i + 2] >> 6);
    const bb = ((b[i] >> 6) << 4) | ((b[i + 1] >> 6) << 2) | (b[i + 2] >> 6);
    histA[ba]++;
    histB[bb]++;
  }

  let coeff = 0;
  for (let i = 0; i < bins; i++) {
    coeff += Math.sqrt((histA[i] / pixels) * (histB[i] / pixels));
  }
  return Math.max(0, Math.min(1, coeff));
}

function pixelAbsoluteSimilarity(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  grayA: Float32Array,
  grayB: Float32Array,
): { sim: number; heatmapDataUrl: string } {
  const heatmapCanvas = document.createElement('canvas');
  heatmapCanvas.width = GRID_W;
  heatmapCanvas.height = GRID_H;
  const hctx = heatmapCanvas.getContext('2d')!;
  const out = hctx.createImageData(GRID_W, GRID_H);

  let diffSum = 0;
  const pixels = GRID_W * GRID_H;
  for (let i = 0; i < pixels; i++) {
    const p = i * 4;
    const dr = Math.abs(a[p] - b[p]);
    const dg = Math.abs(a[p + 1] - b[p + 1]);
    const db = Math.abs(a[p + 2] - b[p + 2]);
    const dLuma = Math.abs(grayA[i] - grayB[i]);
    const combined = 0.5 * dLuma + 0.5 * ((dr + dg + db) / 3);
    diffSum += combined;

    if (combined > 38) {
      const severity = Math.min(1, (combined - 38) / 110);
      out.data[p] = 220; // Red channel
      out.data[p + 1] = Math.round(38 + (1 - severity) * 140);
      out.data[p + 2] = 38;
      out.data[p + 3] = Math.round(90 + severity * 135);
    } else {
      out.data[p + 3] = 0;
    }
  }
  hctx.putImageData(out, 0, 0);

  const avgDiff = diffSum / pixels;
  const sim = Math.max(0, Math.min(1, 1 - avgDiff / 120));
  return { sim, heatmapDataUrl: heatmapCanvas.toDataURL('image/png') };
}

export async function compareFrameToMaster(
  masterImgOrUrl: HTMLImageElement | string,
  probeSource: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  mirrorProbe = false,
): Promise<MatchMetrics> {
  const masterImg =
    typeof masterImgOrUrl === 'string' ? await loadImageElement(masterImgOrUrl) : masterImgOrUrl;

  const masterCanvas = document.createElement('canvas');
  masterCanvas.width = GRID_W;
  masterCanvas.height = GRID_H;
  const mctx = masterCanvas.getContext('2d', { willReadFrequently: true })!;
  drawCover(mctx, masterImg, GRID_W, GRID_H, false);
  const masterPixels = mctx.getImageData(0, 0, GRID_W, GRID_H).data;

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = GRID_W;
  probeCanvas.height = GRID_H;
  const pctx = probeCanvas.getContext('2d', { willReadFrequently: true })!;
  drawCover(pctx, probeSource, GRID_W, GRID_H, mirrorProbe);
  const probePixels = pctx.getImageData(0, 0, GRID_W, GRID_H).data;

  const masterFeat = extractGrayAndEdges(masterPixels, GRID_W, GRID_H);
  const probeFeat = extractGrayAndEdges(probePixels, GRID_W, GRID_H);

  const ncc = normalizedCorrelation(masterFeat.gray, probeFeat.gray);
  const edgeCorr = normalizedCorrelation(masterFeat.edges, probeFeat.edges);
  const colorSim = bhattacharyyaColorSimilarity(masterPixels, probePixels);
  const { sim: pixelSim, heatmapDataUrl } = pixelAbsoluteSimilarity(
    masterPixels,
    probePixels,
    masterFeat.gray,
    probeFeat.gray,
  );

  // Blend structure correlation, edge geometry, color histogram, and direct pixel similarity
  const structureRaw = 0.65 * ncc + 0.35 * pixelSim;
  const overallRaw = 0.4 * structureRaw + 0.35 * edgeCorr + 0.25 * colorSim;

  const capturedDataUrl = compressSourceToDataUrl(probeSource, 480, 0.78, mirrorProbe);

  return {
    overallScore: Number((overallRaw * 100).toFixed(1)),
    structureScore: Number((structureRaw * 100).toFixed(1)),
    edgeScore: Number((edgeCorr * 100).toFixed(1)),
    colorScore: Number((colorSim * 100).toFixed(1)),
    heatmapDataUrl,
    capturedDataUrl,
  };
}

// Creates a realistic industrial visual calibration target image for quick testing
export function createCalibrationMasterImage(
  partNumber: string,
  partName: string,
  accentColor: string,
  variant: 'bracket' | 'pcb' | 'gasket',
): string {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 480;
  const ctx = c.getContext('2d')!;

  // Clean anodized mat backdrop
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 640, 480);

  // Subtle alignment grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 640; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 480);
    ctx.stroke();
  }
  for (let y = 0; y <= 480; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(640, y);
    ctx.stroke();
  }

  // Part shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(148, 108, 360, 280);

  if (variant === 'bracket') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(140, 100, 360, 280);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(160, 120, 320, 240);
    ctx.fillStyle = accentColor;
    ctx.fillRect(140, 100, 360, 26);

    // Mounting holes
    const holes = [
      [190, 165],
      [450, 165],
      [190, 325],
      [450, 325],
    ];
    for (const [hx, hy] of holes) {
      ctx.beginPath();
      ctx.arc(hx, hy, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#334155';
      ctx.stroke();
    }
    // Center slot
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(265, 215, 110, 60);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(280, 228, 80, 34);
  } else if (variant === 'pcb') {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(140, 100, 360, 280);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.strokeRect(156, 116, 328, 248);

    // Copper traces
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(170, 150 + i * 32);
      ctx.lineTo(290, 150 + i * 32);
      ctx.lineTo(330, 180 + i * 24);
      ctx.lineTo(470, 180 + i * 24);
      ctx.stroke();
    }
    // Main IC chip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(260, 185, 120, 110);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('SW-IC', 298, 245);
    // Capacitors
    ctx.fillStyle = accentColor;
    ctx.fillRect(185, 200, 38, 70);
    ctx.fillRect(415, 160, 42, 42);
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(436, 290, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Gasket ring
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(320, 240, 145, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(320, 240, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(320, 240, 120, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const bx = 320 + Math.cos(ang) * 120;
      const by = 240 + Math.sin(ang) * 120;
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
    }
  }

  // Calibration label strip
  ctx.fillStyle = '#0c1f44';
  ctx.fillRect(0, 434, 640, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`MASTER: ${partNumber}  |  ${partName}`, 24, 463);

  return c.toDataURL('image/jpeg', 0.88);
}
