import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, RefreshCw, Files, Copy, Check, Info, QrCode } from 'lucide-react';
import { stripHonorific } from '../lib/names';
import type { CompanySettings, EmployeeWithDetails } from '../types/database';

interface AdminQrSheetProps {
  employees: EmployeeWithDetails[];
  settings: CompanySettings | null;
  onRegenerate: (employeeId: string) => Promise<void>;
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
 * Draws a delicate botanical sage leaf branch matching the editorial reference card.
 */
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

  // Curved main stem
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

    // Subtle central vein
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
  // Tip leaf
  drawLeaf(stemLen - 2, -8, -0.08, 72, 16);

  ctx.restore();
}

/**
 * Renders the exact botanical cream + terracotta + sage editorial QR standee card
 * matching the user's reference image, with:
 *   - Company logo at top
 *   - "HELLO 2027" + "A little surprise awaits you"
 *   - Pure unobstructed QR code inside a white + champagne-gold double frame
 *   - "Scan to reveal your New Year message & claim your hamper!"
 *   - Clean employee name (no "Mr" honorific) + optional designation
 *   - Footer label (default: "ADMIN DEPARTMENT")
 */
async function renderEditorialQrCard(
  emp: EmployeeWithDetails,
  qrCanvas: HTMLCanvasElement,
  companyName: string,
  footerLabel: string,
  showDesignation: boolean,
  logoImg: HTMLImageElement | null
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

  // Soft warm cream paper background
  ctx.fillStyle = '#F8F6F2';
  ctx.fillRect(0, 0, W, H);

  // 1. Top-left soft blush-beige organic blob
  ctx.fillStyle = '#EFE4D8';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(540, 0);
  ctx.bezierCurveTo(500, 120, 415, 210, 290, 250);
  ctx.bezierCurveTo(175, 286, 110, 355, 0, 395);
  ctx.closePath();
  ctx.fill();

  // 2. Top-right terracotta organic blob + delicate curved accent line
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

  // 3. Bottom-left soft beige backing blob + terracotta foreground blob + curved line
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

  // 4. Bottom-right soft blush-beige organic blob
  ctx.fillStyle = '#EFE4D8';
  ctx.beginPath();
  ctx.moveTo(W - 495, H);
  ctx.bezierCurveTo(W - 445, H - 105, W - 365, H - 185, W - 220, H - 220);
  ctx.bezierCurveTo(W - 120, H - 245, W - 50, H - 295, W, H - 365);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // 5. Sage botanical leaf branches (top-left & bottom-right)
  drawLeafBranch(ctx, -18, 350, -52, 1.18, '#859A80', '#6E8469', 6);
  drawLeafBranch(ctx, W - 20, H - 350, -108, 1.12, '#859A80', '#6E8469', 5);
  drawLeafBranch(ctx, W - 75, H + 12, -138, 0.92, '#96AA91', '#7A8F75', 4);

  // 6. Company Logo / Name at top center
  ctx.textAlign = 'center';
  let titleY = 345;
  if (logoImg) {
    const maxH = 88;
    const ratio = logoImg.width && logoImg.height ? logoImg.width / logoImg.height : 1;
    const drawH = maxH;
    const drawW = Math.min(340, drawH * ratio);
    ctx.drawImage(logoImg, (W - drawW) / 2, 118, drawW, drawH);
    titleY = 330;
  } else if (companyName) {
    ctx.fillStyle = '#7E7467';
    ctx.font = "600 28px 'Poppins', sans-serif";
    drawTruncatedText(ctx, companyName.toUpperCase(), W / 2, 195, W - 240);
    titleY = 330;
  }

  // 7. Heading: HELLO 2027 (Poppins)
  ctx.fillStyle = '#1D2024';
  ctx.font = "700 108px 'Poppins', sans-serif";
  ctx.fillText('HELLO 2027', W / 2, titleY);

  // Subtitle: A little surprise awaits you (Calibri)
  ctx.fillStyle = '#2A2E33';
  ctx.font = "400 42px 'Calibri', 'Segoe UI', Arial, sans-serif";
  ctx.fillText('A little surprise awaits you', W / 2, titleY + 70);

  // 8. PURE, CLEAN QR CODE inside crisp white + thin champagne-gold double frame
  const outerSize = 468;
  const outerX = (W - outerSize) / 2;
  const outerY = 486;

  ctx.save();
  ctx.shadowColor = 'rgba(29, 32, 36, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(outerX, outerY, outerSize, outerSize);
  ctx.restore();

  // Thin inner champagne-gold border matching reference image
  const inset = 18;
  ctx.strokeStyle = '#C5A472';
  ctx.lineWidth = 4;
  ctx.strokeRect(
    outerX + inset,
    outerY + inset,
    outerSize - inset * 2,
    outerSize - inset * 2
  );

  // Pure unobstructed QR code (NO monogram, NO badge inside QR)
  const qrSize = 408;
  ctx.drawImage(
    qrCanvas,
    (W - qrSize) / 2,
    outerY + (outerSize - qrSize) / 2,
    qrSize,
    qrSize
  );

  // 9. Scan Call-to-Action Text (Calibri)
  ctx.fillStyle = '#24282C';
  ctx.font = "400 40px 'Calibri', 'Segoe UI', Arial, sans-serif";
  ctx.fillText('Scan to reveal your New Year', W / 2, 1052);
  ctx.fillText('message & claim your hamper!', W / 2, 1106);

  // 10. Clean Employee Name (NO "Mr" honorific) + optional Designation
  const cleanName = stripHonorific(emp.full_name);
  ctx.fillStyle = '#1D2024';
  ctx.font = "700 48px 'Poppins', sans-serif";
  drawTruncatedText(ctx, cleanName, W / 2, 1212, W - 260);

  if (showDesignation && emp.designation) {
    ctx.fillStyle = '#6E6455';
    ctx.font = "400 28px 'Calibri', 'Segoe UI', Arial, sans-serif";
    drawTruncatedText(ctx, emp.designation.toUpperCase(), W / 2, 1256, W - 280);
  }

  // 11. Subtle bottom department label matching reference image
  if (footerLabel.trim()) {
    ctx.fillStyle = '#2E3236';
    ctx.font = "400 26px 'Calibri', 'Segoe UI', Arial, sans-serif";
    drawTruncatedText(ctx, footerLabel.trim().toUpperCase(), W / 2, 1344, W - 260);
  }

  // Create pure framed QR-only PNG too (with white + gold border, zero extra text)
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

/**
 * Editorial Botanical QR Standee generator & print sheet.
 * Strictly NEVER includes any gift assignment information.
 */
export function AdminQrSheet({ employees, settings, onRegenerate }: AdminQrSheetProps) {
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const [baseUrl, setBaseUrl] = useState(
    isLocalhost ? DEFAULT_PUBLIC_ORIGIN : window.location.origin
  );
  const [footerLabel, setFooterLabel] = useState('ADMIN DEPARTMENT');
  const [showDesignation, setShowDesignation] = useState(true);
  const [cardDataUrls, setCardDataUrls] = useState<Record<string, string>>({});
  const [qrOnlyUrls, setQrOnlyUrls] = useState<Record<string, string>>({});
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, '') || DEFAULT_PUBLIC_ORIGIN;
  const companyName = settings?.company_name || '';

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const logoImg = settings?.logo_url ? await loadImage(settings.logo_url) : null;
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
              color: {
                dark: '#000000',
                light: '#FFFFFF',
              },
            });
            const out = await renderEditorialQrCard(
              emp,
              qrCanvas,
              companyName,
              footerLabel,
              showDesignation,
              logoImg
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
  }, [employees, cleanBaseUrl, companyName, footerLabel, showDesignation, settings?.logo_url]);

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

  const downloadAllCards = () => {
    employees.forEach((emp, i) => {
      if (!cardDataUrls[emp.id]) return;
      setTimeout(() => downloadCard(emp), i * 190);
    });
  };

  const downloadAllQrOnly = () => {
    employees.forEach((emp, i) => {
      if (!qrOnlyUrls[emp.id]) return;
      setTimeout(() => downloadQrOnly(emp), i * 190);
    });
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
        if (idx > 0 && idx % perPage === 0) {
          doc.addPage();
        }
        const pageIdx = idx % perPage;
        const col = pageIdx % cols;
        const row = Math.floor(pageIdx / cols);
        const x = marginX + col * (cardW + gapX);
        const y = marginY + row * (cardH + gapY);

        const cardImg = cardDataUrls[emp.id];
        if (cardImg) {
          doc.addImage(cardImg, 'PNG', x, y, cardW, cardH);
        }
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
              Clean pure QR image inside a champagne-gold frame, company logo, employee name (without Mr/Mrs/Ms), and customizable department footer.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadAllQrOnly}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
            >
              <QrCode className="h-4 w-4 text-[#9E7E43]" />
              <span>All QR Only</span>
            </button>
            <button
              type="button"
              onClick={downloadAllCards}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
            >
              <Files className="h-4 w-4 text-[#C6A66B]" />
              <span>All Cards PNG</span>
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
              <span>{exportingPdf ? 'Building PDF...' : 'Print-Ready PDF'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#111820]/10 items-center">
          <div className="md:col-span-2 flex items-center gap-2">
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
              className="flex-1 rounded-xl border border-[#111820]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#111820] focus:border-[#C6A66B] focus:outline-none"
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
              className="flex-1 rounded-xl border border-[#111820]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#111820] focus:border-[#C6A66B] focus:outline-none"
            />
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
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6E6455]">
            <Info className="h-3.5 w-3.5 text-[#9E7E43]" />
            Honorifics (Mr/Mrs/Ms/Dr) are automatically removed from displayed names.
          </span>
        </div>
      </div>

      <div className="print-only-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {employees.map((emp) => (
          <div key={emp.id} className="print-standee flex flex-col items-center gap-3">
            {cardDataUrls[emp.id] ? (
              <img
                src={cardDataUrls[emp.id]}
                alt={`HELLO 2027 QR Card for ${stripHonorific(emp.full_name)}`}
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
          </div>
        ))}
      </div>
    </div>
  );
}
