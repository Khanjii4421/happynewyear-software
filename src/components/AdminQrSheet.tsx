import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, RefreshCw, Files, Copy, Check, Info } from 'lucide-react';
import type { CompanySettings, EmployeeWithDetails } from '../types/database';

interface AdminQrSheetProps {
  employees: EmployeeWithDetails[];
  settings: CompanySettings | null;
  onRegenerate: (employeeId: string) => Promise<void>;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://happynewyear-software.vercel.app';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '★';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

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

async function renderUniqueQrCard(
  emp: EmployeeWithDetails,
  targetUrl: string,
  companyName: string,
  yearTitle: string,
  logoImg: HTMLImageElement | null
): Promise<string> {
  const W = 720;
  const H = 960;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Wait briefly for Poppins if available
  try {
    await document.fonts.ready;
  } catch {
    // ignore
  }

  // Outer ivory card background
  drawRoundedRect(ctx, 12, 12, W - 24, H - 24, 38);
  ctx.fillStyle = '#F7F5F0';
  ctx.fill();

  // Clip inner card art
  ctx.save();
  drawRoundedRect(ctx, 12, 12, W - 24, H - 24, 38);
  ctx.clip();

  // Deep midnight top arch header
  const headerGrad = ctx.createLinearGradient(0, 0, W, 240);
  headerGrad.addColorStop(0, '#0B1016');
  headerGrad.addColorStop(0.5, '#111820');
  headerGrad.addColorStop(1, '#1A2430');
  ctx.fillStyle = headerGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 200);
  ctx.quadraticCurveTo(W / 2, 245, 0, 200);
  ctx.closePath();
  ctx.fill();

  // Subtle gold hairline under arch
  ctx.strokeStyle = '#C6A66B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 200);
  ctx.quadraticCurveTo(W / 2, 245, W, 200);
  ctx.stroke();

  // Tiny gold sparkle dots in dark header
  const stars = [
    [72, 58, 2.5],
    [120, 120, 1.8],
    [640, 65, 2.6],
    [595, 130, 1.7],
    [360, 32, 2],
  ];
  ctx.fillStyle = 'rgba(232, 206, 148, 0.55)';
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Logo or Company Name in header
  let headerY = 76;
  if (logoImg) {
    const maxH = 54;
    const ratio = logoImg.width && logoImg.height ? logoImg.width / logoImg.height : 1;
    const drawH = maxH;
    const drawW = Math.min(200, drawH * ratio);
    ctx.drawImage(logoImg, (W - drawW) / 2, 36, drawW, drawH);
    headerY = 122;
  }

  ctx.textAlign = 'center';
  if (companyName) {
    ctx.fillStyle = '#E8CE94';
    ctx.font = "600 20px 'Poppins', sans-serif";
    drawTruncatedText(ctx, companyName.toUpperCase(), W / 2, headerY, W - 120);
    headerY += 40;
  } else if (!logoImg) {
    ctx.fillStyle = '#E8CE94';
    ctx.font = "600 22px 'Poppins', sans-serif";
    ctx.fillText('★  EXCLUSIVE INVITATION  ★', W / 2, headerY + 12);
    headerY += 54;
  }

  ctx.fillStyle = '#F7F5F0';
  ctx.font = "600 32px 'Poppins', sans-serif";
  ctx.fillText('Scan for Your Surprise', W / 2, Math.min(headerY + 8, 174));

  // Decorative gold corner brackets around QR frame
  const qrFrameSize = 412;
  const qrFrameX = (W - qrFrameSize) / 2;
  const qrFrameY = 264;

  // Soft shadow behind QR card
  ctx.save();
  ctx.shadowColor = 'rgba(17, 24, 32, 0.14)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 28);
  ctx.strokeStyle = 'rgba(198, 166, 107, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Outer gold corner flourishes
  const bLen = 28;
  const pad = 12;
  ctx.strokeStyle = '#C6A66B';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const corners: [number, number, number, number][] = [
    [qrFrameX - pad, qrFrameY - pad, 1, 1],
    [qrFrameX + qrFrameSize + pad, qrFrameY - pad, -1, 1],
    [qrFrameX - pad, qrFrameY + qrFrameSize + pad, 1, -1],
    [qrFrameX + qrFrameSize + pad, qrFrameY + qrFrameSize + pad, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * bLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * bLen, cy);
    ctx.stroke();
  }

  // Generate crisp High-ECC QR code so center monogram stays 100% scannable
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, targetUrl, {
    width: 372,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#111820',
      light: '#FFFFFF',
    },
  });
  const qrDrawX = (W - 372) / 2;
  const qrDrawY = qrFrameY + (qrFrameSize - 372) / 2;
  ctx.drawImage(qrCanvas, qrDrawX, qrDrawY, 372, 372);

  // Unique center monogram badge (covers < 18% area, safe under ECC H = 30%)
  const badgeR = 38;
  const centerX = W / 2;
  const centerY = qrDrawY + 372 / 2;

  ctx.beginPath();
  ctx.arc(centerX, centerY, badgeR + 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const badgeGrad = ctx.createLinearGradient(
    centerX - badgeR,
    centerY - badgeR,
    centerX + badgeR,
    centerY + badgeR
  );
  badgeGrad.addColorStop(0, '#111820');
  badgeGrad.addColorStop(1, '#1E2A38');
  ctx.beginPath();
  ctx.arc(centerX, centerY, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = badgeGrad;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#C6A66B';
  ctx.stroke();

  ctx.fillStyle = '#F3DEAA';
  ctx.font = "700 26px 'Poppins', sans-serif";
  ctx.textBaseline = 'middle';
  ctx.fillText(getInitials(emp.full_name), centerX, centerY + 1);
  ctx.textBaseline = 'alphabetic';

  // Employee Name Pill Divider
  ctx.strokeStyle = 'rgba(198, 166, 107, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(150, 718);
  ctx.lineTo(318, 718);
  ctx.moveTo(402, 718);
  ctx.lineTo(570, 718);
  ctx.stroke();
  ctx.fillStyle = '#C6A66B';
  ctx.font = "600 20px 'Poppins', sans-serif";
  ctx.fillText('★', W / 2, 725);

  // Employee Name (Poppins Bold)
  ctx.fillStyle = '#111820';
  ctx.font = "700 40px 'Poppins', sans-serif";
  drawTruncatedText(ctx, emp.full_name, W / 2, 778, W - 96);

  // Designation (Calibri)
  ctx.fillStyle = '#6E6455';
  ctx.font = "400 25px 'Calibri', 'Segoe UI', Arial, sans-serif";
  drawTruncatedText(ctx, emp.designation.toUpperCase(), W / 2, 818, W - 120);

  // Bottom Flowing Gold Wave
  const waveGrad = ctx.createLinearGradient(0, 860, W, 960);
  waveGrad.addColorStop(0, '#9E7E43');
  waveGrad.addColorStop(0.5, '#E8CE94');
  waveGrad.addColorStop(1, '#B38F4D');
  ctx.fillStyle = waveGrad;
  ctx.beginPath();
  ctx.moveTo(0, 892);
  ctx.bezierCurveTo(210, 838, 490, 932, W, 874);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Year Title inside Gold Wave
  ctx.fillStyle = '#111820';
  ctx.font = "600 20px 'Poppins', sans-serif";
  drawTruncatedText(ctx, yearTitle.toUpperCase(), W / 2, 926, W - 100);

  ctx.restore();

  // Outer Champagne-Gold Border
  drawRoundedRect(ctx, 12, 12, W - 24, H - 24, 38);
  ctx.strokeStyle = '#C6A66B';
  ctx.lineWidth = 4;
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

/**
 * Unique Luxury QR Standee generator & print sheet.
 * Strictly NEVER includes any gift assignment information.
 */
export function AdminQrSheet({ employees, settings, onRegenerate }: AdminQrSheetProps) {
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const [baseUrl, setBaseUrl] = useState(
    isLocalhost ? DEFAULT_PUBLIC_ORIGIN : window.location.origin
  );
  const [cardDataUrls, setCardDataUrls] = useState<Record<string, string>>({});
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, '') || DEFAULT_PUBLIC_ORIGIN;
  const companyName = settings?.company_name || '';
  const yearTitle = settings?.new_year_title || 'HAPPY NEW YEAR 2027';

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const logoImg = settings?.logo_url ? await loadImage(settings.logo_url) : null;
      const map: Record<string, string> = {};
      for (const emp of employees) {
        if (emp.qr_token?.token) {
          try {
            const url = `${cleanBaseUrl}/surprise/${emp.qr_token.token}`;
            map[emp.id] = await renderUniqueQrCard(emp, url, companyName, yearTitle, logoImg);
          } catch (err) {
            console.error(`Failed to generate QR card for ${emp.full_name}:`, err);
          }
        }
      }
      if (active) setCardDataUrls(map);
    };
    generateAll();
    return () => {
      active = false;
    };
  }, [employees, cleanBaseUrl, companyName, yearTitle, settings?.logo_url]);

  const downloadSingle = (emp: EmployeeWithDetails) => {
    const dataUrl = cardDataUrls[emp.id];
    if (!dataUrl) return;
    const safeName = emp.full_name.trim().replace(/[^a-zA-Z0-9]+/g, '_');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `QR-${safeName}.png`;
    a.click();
  };

  const downloadAllPngs = () => {
    employees.forEach((emp, i) => {
      if (!cardDataUrls[emp.id]) return;
      setTimeout(() => downloadSingle(emp), i * 190);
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
      const cardW = 90;
      const cardH = 120;
      const marginX = 11;
      const marginY = 18;
      const gapX = 8;
      const gapY = 16;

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

      doc.save('New-Year-2027-Unique-QR-Standees.pdf');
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
        Add employees (single or bulk import) to auto-generate their unique QR standee cards.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print rounded-2xl border border-[#C6A66B]/30 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-heading text-base font-semibold text-[#111820]">
              {employees.length} Unique Branded QR Card{employees.length === 1 ? '' : 's'} Ready
            </p>
            <p className="text-xs text-[#111820]/60">
              Each QR encodes a direct HTTPS link with the employee&apos;s initials monogram inside the QR and their full name &amp; designation on the card.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadAllPngs}
              className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
            >
              <Files className="h-4 w-4 text-[#C6A66B]" />
              <span>All PNGs</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={downloadAllPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111820] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] hover:bg-[#1E2936] disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-4 w-4 text-[#C6A66B]" />
              <span>{exportingPdf ? 'Building PDF...' : 'Print-Ready PDF'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-3 border-t border-[#111820]/10">
          <label
            htmlFor="qrBaseUrl"
            className="text-xs font-semibold uppercase tracking-wider text-[#111820]/65 shrink-0"
          >
            QR Website URL:
          </label>
          <input
            id="qrBaseUrl"
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className="flex-1 rounded-xl border border-[#111820]/15 bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#111820] focus:border-[#C6A66B] focus:outline-none"
          />
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-[#F7F5F0] border border-[#C6A66B]/25 px-3.5 py-2.5 text-xs text-[#111820]/75">
          <Info className="h-4 w-4 text-[#9E7E43] shrink-0 mt-0.5" />
          <span>
            <strong>Direct Camera Open Note:</strong> Every QR encodes a bare, clean <code>https://</code> website URL with zero redirects. Modern iPhone (iOS) and Android built-in Camera apps always show a 1-tap open link banner for device security — no QR format can force a native camera to auto-launch the browser with zero tap. (Third-party QR scanner apps with &ldquo;Auto-Open URL&rdquo; enabled open it immediately.)
          </span>
        </div>
      </div>

      <div className="print-only-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {employees.map((emp) => (
          <div key={emp.id} className="print-standee flex flex-col items-center gap-3">
            {cardDataUrls[emp.id] ? (
              <img
                src={cardDataUrls[emp.id]}
                alt={`Unique QR Card for ${emp.full_name}`}
                className="w-full max-w-[320px] rounded-2xl shadow-lg border border-[#C6A66B]/30"
              />
            ) : (
              <div className="w-full max-w-[320px] aspect-[3/4] rounded-2xl bg-white border border-[#C6A66B]/30 flex items-center justify-center text-xs text-[#111820]/45">
                Designing unique QR card...
              </div>
            )}

            <div className="no-print flex w-full max-w-[320px] gap-2">
              <button
                type="button"
                onClick={() => downloadSingle(emp)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#111820] py-2 text-xs font-medium text-[#F7F5F0] hover:bg-[#1E2936] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>PNG Card</span>
              </button>
              <button
                type="button"
                onClick={() => copyLink(emp)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#111820]/15 bg-white px-3 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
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
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#111820]/15 bg-white px-3 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] disabled:opacity-50 cursor-pointer"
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
