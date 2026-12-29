import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, RefreshCw, Files, Copy, Check, QrCode, Upload } from 'lucide-react';
import { formatDisplayName, stripHonorific } from '../lib/names';
import type { CompanySettings, EmployeeWithDetails } from '../types/database';

type LogoTone = 'auto-dark' | 'original' | 'dark' | 'gold' | 'white';

interface AdminQrSheetProps {
  employees: EmployeeWithDetails[];
  settings: CompanySettings | null;
  onRegenerate: (employeeId: string) => Promise<void>;
  onUploadLogo?: (file: File) => Promise<void>;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://happynewyear-software.vercel.app';

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  let output = text;
  while (output.length > 1 && ctx.measureText(output).width > maxWidth) {
    output = `${output.slice(0, -2)}…`;
  }
  ctx.fillText(output, x, y);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Prepares logo canvas with NO border/NO background box.
 * Automatically darkens pure-white logos (like white "LOGO" text) to charcoal #1D2024
 * so they remain crisp and completely legible on the warm cream card.
 */
function prepareLogoCanvas(img: HTMLImageElement, tone: LogoTone): HTMLCanvasElement {
  const w = img.naturalWidth || img.width || 300;
  const h = img.naturalHeight || img.height || 100;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.drawImage(img, 0, 0, w, h);

  if (tone === 'original') return c;

  let tintColor: string | null = null;
  if (tone === 'dark') tintColor = '#1D2024';
  if (tone === 'gold') tintColor = '#A58246';
  if (tone === 'white') tintColor = '#FFFFFF';

  if (tone === 'auto-dark') {
    try {
      const sampleW = Math.min(w, 200);
      const sampleH = Math.min(h, 200);
      const sc = document.createElement('canvas');
      sc.width = sampleW;
      sc.height = sampleH;
      const sctx = sc.getContext('2d');
      if (sctx) {
        sctx.drawImage(img, 0, 0, sampleW, sampleH);
        const data = sctx.getImageData(0, 0, sampleW, sampleH).data;
        let opaqueCount = 0;
        let lumSum = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a > 40) {
            opaqueCount++;
            lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          }
        }
        if (opaqueCount > 0 && lumSum / opaqueCount > 210) {
          tintColor = '#1D2024';
        }
      }
    } catch {
      // Fallback safely if image is cross-origin tainted
    }
  }

  if (tintColor) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = tintColor;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }

  return c;
}

function drawLeafBranch(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  angleDeg: number,
  scale: number,
  color: string,
  veinColor: string,
  leafPairs: number
) {
  ctx.save();
  ctx.translate(originX, originY);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  const stemLen = 280;
  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(stemLen * 0.45, -24, stemLen, -8);
  ctx.stroke();

  const drawLeaf = (lx: number, ly: number, rot: number, length: number, width: number) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * 0.42, -width, length, 0);
    ctx.quadraticCurveTo(length * 0.42, width, 0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = veinColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(length * 0.82, 0);
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 1; i <= leafPairs; i++) {
    const t = i / (leafPairs + 0.7);
    const sx = t * stemLen;
    const sy = -24 * 2 * t * (1 - t) - 8 * t * t;
    const size = 92 - i * 8;
    const w = 22 - i * 1.4;
    drawLeaf(sx, sy, -0.78 + i * 0.04, size, w);
    drawLeaf(sx, sy, 0.78 - i * 0.04, size * 0.94, w * 0.95);
  }
  drawLeaf(stemLen - 2, -8, -0.08, 72, 16);

  ctx.restore();
}

async function renderEditorialQrCard(
  emp: EmployeeWithDetails,
  qrCanvas: HTMLCanvasElement,
  companyName: string,
  footerLabel: string,
  showDesignation: boolean,
  logoCanvas: HTMLCanvasElement | null
): Promise<{ cardUrl: string; qrOnlyUrl: string }> {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { cardUrl: '', qrOnlyUrl: '' };

  try {
    await document.fonts.ready;
  } catch {
    // ignore
  }

  // Soft warm cream background
  ctx.fillStyle = '#F8F6F2';
  ctx.fillRect(0, 0, W, H);

  // Top-left soft blush-beige organic shape
  ctx.fillStyle = '#EFE4D8';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(540, 0);
  ctx.bezierCurveTo(500, 120, 415, 210, 290, 250);
  ctx.bezierCurveTo(175, 286, 110, 355, 0, 395);
  ctx.closePath();
  ctx.fill();

  // Top-right terracotta organic shape + curved accent line
  ctx.fillStyle = '#C47A5E';
  ctx.beginPath();
  ctx.moveTo(W - 320, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 470);
  ctx.bezierCurveTo(W - 95, 415, W - 205, 340, W - 245, 200);
  ctx.bezierCurveTo(W - 265, 115, W - 285, 55, W - 320, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(196, 122, 94, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W - 365, -10);
  ctx.bezierCurveTo(W - 310, 145, W - 285, 295, W - 125, 340);
  ctx.bezierCurveTo(W - 45, 362, W - 15, 390, W + 10, 425);
  ctx.stroke();

  // Bottom-left beige + terracotta shapes + curved accent line
  ctx.fillStyle = '#EFE4D8';
  ctx.beginPath();
  ctx.moveTo(0, H - 460);
  ctx.bezierCurveTo(120, H - 430, 210, H - 350, 265, H - 230);
  ctx.bezierCurveTo(315, H - 125, 355, H - 55, 390, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#C47A5E';
  ctx.beginPath();
  ctx.moveTo(0, H - 455);
  ctx.bezierCurveTo(95, H - 385, 155, H - 300, 195, H - 195);
  ctx.bezierCurveTo(235, H - 90, 270, H - 35, 305, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(196, 122, 94, 0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-10, H - 335);
  ctx.bezierCurveTo(110, H - 270, 225, H - 235, 315, H - 140);
  ctx.bezierCurveTo(360, H - 95, 395, H - 35, 425, H + 10);
  ctx.stroke();

  // Bottom-right soft blush-beige shape
  ctx.fillStyle = '#EFE4D8';
  ctx.beginPath();
  ctx.moveTo(W - 495, H);
  ctx.bezierCurveTo(W - 445, H - 105, W - 365, H - 185, W - 220, H - 220);
  ctx.bezierCurveTo(W - 120, H - 245, W - 50, H - 295, W, H - 365);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Sage botanical leaf sprigs
  drawLeafBranch(ctx, -18, 350, -52, 1.18, '#859A80', '#6E8469', 6);
  drawLeafBranch(ctx, W - 20, H - 350, -108, 1.12, '#859A80', '#6E8469', 5);
  drawLeafBranch(ctx, W - 75, H + 12, -138, 0.92, '#96AA91', '#7A8F75', 4);

  // Company Logo — borderless, boxless, cleanly scaled & readable (or spaced L O G O)
  ctx.textAlign = 'center';
  const titleY = 315;
  if (logoCanvas && logoCanvas.width > 0 && logoCanvas.height > 0) {
    const maxH = 88;
    const ratio = logoCanvas.width / logoCanvas.height;
    const drawH = Math.min(maxH, 340 / Math.max(ratio, 0.25));
    const drawW = drawH * ratio;
    ctx.drawImage(logoCanvas, (W - drawW) / 2, 108 + (maxH - drawH) / 2, drawW, drawH);
  } else {
    const brandText = (companyName || 'LOGO').toUpperCase().split('').join('  ');
    ctx.fillStyle = '#1D2024';
    ctx.font = "400 54px 'Poppins', sans-serif";
    drawTruncatedText(ctx, brandText, W / 2, 184, W - 260);
  }

  // Heading: Hello 2027 (Calligraphy script matching template)
  ctx.fillStyle = '#1D2024';
  ctx.font = "400 132px 'Great Vibes', 'Brush Script MT', cursive";
  ctx.fillText('Hello 2027', W / 2, titleY);

  // Subtitle: A little surprise awaits you (Poppins)
  ctx.fillStyle = '#2A2E33';
  ctx.font = "400 38px 'Poppins', sans-serif";
  ctx.fillText('A little surprise awaits you', W / 2, titleY + 68);

  // PURE, CLEAN QR CODE inside white + thin champagne-gold double frame
  const outerSize = 456;
  const outerX = (W - outerSize) / 2;
  const outerY = 472;

  ctx.save();
  ctx.shadowColor = 'rgba(29, 32, 36, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(outerX, outerY, outerSize, outerSize);
  ctx.restore();

  const inset = 18;
  ctx.strokeStyle = '#C5A472';
  ctx.lineWidth = 4;
  ctx.strokeRect(outerX + inset, outerY + inset, outerSize - inset * 2, outerSize - inset * 2);

  const qrSize = 398;
  ctx.drawImage(qrCanvas, (W - qrSize) / 2, outerY + (outerSize - qrSize) / 2, qrSize, qrSize);

  // Scan Call-to-Action Text (Poppins)
  ctx.fillStyle = '#24282C';
  ctx.font = "400 38px 'Poppins', sans-serif";
  ctx.fillText('Scan to reveal your New Year', W / 2, 1018);
  ctx.fillText('message & claim your hamper!', W / 2, 1068);

  // "Dear" line above + Name WITH Mr / Miss directly below!
  const displayName = formatDisplayName(emp.full_name);
  ctx.fillStyle = '#9E7E43';
  ctx.font = "400 34px 'Poppins', sans-serif";
  ctx.fillText('Dear', W / 2, 1152);

  ctx.fillStyle = '#1D2024';
  ctx.font = "700 48px 'Poppins', sans-serif";
  drawTruncatedText(ctx, displayName, W / 2, 1210, W - 260);

  if (showDesignation && emp.designation) {
    ctx.fillStyle = '#6E6455';
    ctx.font = "400 26px 'Poppins', sans-serif";
    drawTruncatedText(ctx, emp.designation.toUpperCase(), W / 2, 1254, W - 280);
  }

  // Footer department label
  if (footerLabel.trim()) {
    ctx.fillStyle = '#2E3236';
    ctx.font = "400 25px 'Poppins', sans-serif";
    drawTruncatedText(ctx, footerLabel.trim().toUpperCase(), W / 2, 1344, W - 260);
  }

  // Pure framed QR-only PNG
  const pureCanvas = document.createElement('canvas');
  pureCanvas.width = 640;
  pureCanvas.height = 640;
  const pCtx = pureCanvas.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = '#FFFFFF';
    pCtx.fillRect(0, 0, 640, 640);
    pCtx.strokeStyle = '#C5A472';
    pCtx.lineWidth = 6;
    pCtx.strokeRect(24, 24, 592, 592);
    pCtx.drawImage(qrCanvas, 48, 48, 544, 544);
  }

  return {
    cardUrl: canvas.toDataURL('image/png'),
    qrOnlyUrl: pureCanvas.toDataURL('image/png'),
  };
}

export function AdminQrSheet({
  employees,
  settings,
  onRegenerate,
  onUploadLogo,
}: AdminQrSheetProps) {
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const [baseUrl, setBaseUrl] = useState(
    isLocalhost ? DEFAULT_PUBLIC_ORIGIN : window.location.origin
  );
  const [footerLabel, setFooterLabel] = useState('ADMIN DEPARTMENT');
  const [showDesignation, setShowDesignation] = useState(true);
  const [logoTone, setLogoTone] = useState<LogoTone>('auto-dark');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [cardDataUrls, setCardDataUrls] = useState<Record<string, string>>({});
  const [qrOnlyUrls, setQrOnlyUrls] = useState<Record<string, string>>({});
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [packingCards, setPackingCards] = useState(false);
  const [packingQr, setPackingQr] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, '') || DEFAULT_PUBLIC_ORIGIN;
  const companyName = settings?.company_name || '';

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const rawLogoImg = settings?.logo_url ? await loadImage(settings.logo_url) : null;
      const preparedLogo = rawLogoImg ? prepareLogoCanvas(rawLogoImg, logoTone) : null;
      const cards: Record<string, string> = {};
      const qrs: Record<string, string> = {};

      for (const emp of employees) {
        if (emp.qr_token?.token) {
          try {
            const url = `${cleanBaseUrl}/surprise/${emp.qr_token.token}`;
            const qrCanvas = document.createElement('canvas');
            await QRCode.toCanvas(qrCanvas, url, {
              width: 544,
              margin: 1,
              errorCorrectionLevel: 'M',
              color: { dark: '#000000', light: '#FFFFFF' },
            });
            const out = await renderEditorialQrCard(
              emp,
              qrCanvas,
              companyName,
              footerLabel,
              showDesignation,
              preparedLogo
            );
            cards[emp.id] = out.cardUrl;
            qrs[emp.id] = out.qrOnlyUrl;
          } catch (err) {
            console.error(`Failed to generate QR card for ${emp.full_name}:`, err);
          }
        }
      }
      if (active) {
        setCardDataUrls(cards);
        setQrOnlyUrls(qrs);
      }
    };
    generateAll();
    return () => {
      active = false;
    };
  }, [
    employees,
    cleanBaseUrl,
    companyName,
    footerLabel,
    showDesignation,
    settings?.logo_url,
    logoTone,
  ]);

  const safeFileBase = (emp: EmployeeWithDetails) =>
    stripHonorific(emp.full_name).replace(/[^a-zA-Z0-9]+/g, '_') || 'Employee';

  const downloadCard = (emp: EmployeeWithDetails) => {
    const dataUrl = cardDataUrls[emp.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `Card-${safeFileBase(emp)}.png`;
    a.click();
  };

  const downloadQrOnly = (emp: EmployeeWithDetails) => {
    const dataUrl = qrOnlyUrls[emp.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `QR-Only-${safeFileBase(emp)}.png`;
    a.click();
  };

  const dataUrlToBytes = (dataUrl: string): Uint8Array => {
    const base64 = dataUrl.split(',')[1] || '';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  };

  const buildZipBlob = (files: Array<{ name: string; data: Uint8Array }>): Blob => {
    const encoder = new TextEncoder();
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }
    const crc32 = (bytes: Uint8Array): number => {
      let c = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) {
        c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
      }
      return (c ^ 0xffffffff) >>> 0;
    };

    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const crc = crc32(file.data);
      const size = file.data.length;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, file.data);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + size;
    }

    const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], {
      type: 'application/zip',
    });
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadAllCards = () => {
    setPackingCards(true);
    try {
      const files = employees
        .filter((emp) => Boolean(cardDataUrls[emp.id]))
        .map((emp) => ({
          name: `Card-${safeFileBase(emp)}.png`,
          data: dataUrlToBytes(cardDataUrls[emp.id]),
        }));
      if (files.length === 0) return;
      const zip = buildZipBlob(files);
      triggerBlobDownload(zip, 'HELLO-2027-All-Cards.zip');
    } finally {
      setPackingCards(false);
    }
  };

  const downloadAllQrOnly = () => {
    setPackingQr(true);
    try {
      const files = employees
        .filter((emp) => Boolean(qrOnlyUrls[emp.id]))
        .map((emp) => ({
          name: `QR-Only-${safeFileBase(emp)}.png`,
          data: dataUrlToBytes(qrOnlyUrls[emp.id]),
        }));
      if (files.length === 0) return;
      const zip = buildZipBlob(files);
      triggerBlobDownload(zip, 'HELLO-2027-All-QR-Only.zip');
    } finally {
      setPackingQr(false);
    }
  };

  const copyLink = async (emp: EmployeeWithDetails) => {
    if (!emp.qr_token?.token) return;
    const url = `${cleanBaseUrl}/surprise/${emp.qr_token.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(emp.id);
      setTimeout(() => setCopiedId((prev) => (prev === emp.id ? null : prev)), 1800);
    } catch {
      window.prompt('Copy employee QR URL:', url);
    }
  };

  const downloadAllPdf = async () => {
    setExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const cols = 2;
      const rows = 2;
      const perPage = cols * rows;
      const cardW = 92;
      const cardH = 122.6;
      const marginX = 9;
      const marginY = 18;
      const gapX = 8;
      const gapY = 14;

      employees.forEach((emp, idx) => {
        if (idx > 0 && idx % perPage === 0) doc.addPage();
        const pageIdx = idx % perPage;
        const col = pageIdx % cols;
        const row = Math.floor(pageIdx / cols);
        const x = marginX + col * (cardW + gapX);
        const y = marginY + row * (cardH + gapY);
        const cardImg = cardDataUrls[emp.id];
        if (cardImg) doc.addImage(cardImg, 'PNG', x, y, cardW, cardH);
      });

      doc.save('HELLO-2027-Employee-QR-Cards.pdf');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleRegen = async (id: string) => {
    setRegeneratingId(id);
    try {
      await onRegenerate(id);
    } finally {
      setRegeneratingId(null);
    }
  };

  if (employees.length === 0) {
    return (
      <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-10 text-center text-sm text-[#111820]/60">
        Add employees (single or bulk import) to auto-generate their botanical HELLO 2027 QR cards.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print rounded-2xl border border-[#C6A66B]/30 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-heading text-base font-semibold text-[#111820]">
              {employees.length} Printable Botanical Card{employees.length === 1 ? '' : 's'} Ready
            </p>
            <p className="text-xs text-[#111820]/60">
              Borderless company logo (white logos automatically darkened for readability on the cream card), pure QR code, &ldquo;Dear&rdquo; + full name with Mr/Miss, and customizable footer.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onUploadLogo && (
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6A66B]/60 bg-[#F7F5F0] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer">
                <Upload className="h-4 w-4 text-[#9E7E43]" />
                <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploadingLogo(true);
                    try {
                      await onUploadLogo(file);
                    } finally {
                      setUploadingLogo(false);
                    }
                  }}
                />
              </label>
            )}
            <button
              type="button"
              onClick={downloadAllQrOnly}
              disabled={packingQr}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] disabled:opacity-60 cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-[#9E7E43]" />
              <span>{packingQr ? 'Zipping...' : 'All QR (ZIP)'}</span>
            </button>
            <button
              type="button"
              onClick={downloadAllCards}
              disabled={packingCards}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] disabled:opacity-60 cursor-pointer"
            >
              <Files className="h-4 w-4 text-[#C6A66B]" />
              <span>{packingCards ? 'Zipping...' : 'All Cards (ZIP)'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={downloadAllPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111820] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] hover:bg-[#1E2936] disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-4 w-4 text-[#C6A66B]" />
              <span>{exportingPdf ? 'Building PDF...' : 'PDF'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#111820]/10 items-center">
          <div className="flex items-center gap-2">
            <label
              htmlFor="qrBaseUrl"
              className="text-xs font-semibold uppercase tracking-wider text-[#111820]/65 shrink-0"
            >
              QR URL:
            </label>
            <input
              id="qrBaseUrl"
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="flex-1 rounded-xl border border-[#111820]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#111820] focus:border-[#C6A66B] focus:outline-none min-w-0"
            />
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="cardFooter"
              className="text-xs font-semibold uppercase tracking-wider text-[#111820]/65 shrink-0"
            >
              Footer:
            </label>
            <input
              id="cardFooter"
              type="text"
              value={footerLabel}
              onChange={(e) => setFooterLabel(e.target.value)}
              placeholder="ADMIN DEPARTMENT"
              className="flex-1 rounded-xl border border-[#111820]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#111820] focus:border-[#C6A66B] focus:outline-none min-w-0"
            />
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="logoTone"
              className="text-xs font-semibold uppercase tracking-wider text-[#111820]/65 shrink-0"
            >
              Logo Tone:
            </label>
            <select
              id="logoTone"
              value={logoTone}
              onChange={(e) => setLogoTone(e.target.value as LogoTone)}
              className="flex-1 rounded-xl border border-[#111820]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#111820] focus:border-[#C6A66B] focus:outline-none min-w-0"
            >
              <option value="auto-dark">Auto (Darken White Logo)</option>
              <option value="dark">Dark Charcoal</option>
              <option value="gold">Champagne Gold</option>
              <option value="original">Original Color</option>
              <option value="white">Pure White</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#111820]/70">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showDesignation}
              onChange={(e) => setShowDesignation(e.target.checked)}
            />
            <span>Show designation under employee name on card</span>
          </label>
        </div>
      </div>

      <div className="print-only-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {employees.map((emp) => (
          <div key={emp.id} className="print-standee flex flex-col items-center gap-3">
            {cardDataUrls[emp.id] ? (
              <img
                src={cardDataUrls[emp.id]}
                alt={`HELLO 2027 QR Card for ${formatDisplayName(emp.full_name)}`}
                className="w-full max-w-[330px] rounded-2xl shadow-lg border border-[#EFE4D8]"
              />
            ) : (
              <div className="w-full max-w-[330px] aspect-[3/4] rounded-2xl bg-[#F8F6F2] border border-[#EFE4D8] flex items-center justify-center text-xs text-[#111820]/45">
                Designing HELLO 2027 card...
              </div>
            )}

            <div className="no-print flex w-full max-w-[330px] gap-1.5">
              <button
                type="button"
                onClick={() => downloadCard(emp)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#111820] py-2 text-xs font-medium text-[#F7F5F0] hover:bg-[#1E2936] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>Card</span>
              </button>
              <button
                type="button"
                onClick={() => downloadQrOnly(emp)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#111820]/15 bg-white px-2.5 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
                title="Download pure QR image only"
              >
                <QrCode className="h-3.5 w-3.5 text-[#9E7E43]" />
                <span>QR</span>
              </button>
              <button
                type="button"
                onClick={() => copyLink(emp)}
                className="inline-flex items-center justify-center rounded-xl border border-[#111820]/15 bg-white px-2.5 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
                title="Copy direct QR link"
              >
                {copiedId === emp.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                disabled={regeneratingId === emp.id}
                onClick={() => handleRegen(emp.id)}
                className="inline-flex items-center justify-center rounded-xl border border-[#111820]/15 bg-white px-2.5 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] disabled:opacity-50 cursor-pointer"
                title="Regenerate QR Token"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${regeneratingId === emp.id ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
            {emp.pickup_code && (
              <p className="no-print text-[11px] font-semibold tracking-wider text-[#9E7E43]">
                Code: {emp.pickup_code}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
