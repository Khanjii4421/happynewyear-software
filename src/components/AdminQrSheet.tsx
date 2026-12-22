import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, RefreshCw, Files } from 'lucide-react';
import type { CompanySettings, EmployeeWithDetails } from '../types/database';

interface AdminQrSheetProps {
  employees: EmployeeWithDetails[];
  settings: CompanySettings | null;
  onRegenerate: (employeeId: string) => Promise<void>;
}

/**
 * QR Standee generator & print sheet.
 * Strictly NEVER includes any gift assignment information.
 */
export function AdminQrSheet({ employees, settings, onRegenerate }: AdminQrSheetProps) {
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const origin = window.location.origin;
  const companyName = settings?.company_name || '';
  const yearTitle = settings?.new_year_title || 'HAPPY NEW YEAR 2027';

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const map: Record<string, string> = {};
      for (const emp of employees) {
        if (emp.qr_token?.token) {
          try {
            const url = `${origin}/surprise/${emp.qr_token.token}`;
            map[emp.id] = await QRCode.toDataURL(url, {
              width: 512,
              margin: 2,
              color: { dark: '#111820', light: '#FFFFFF' },
            });
          } catch (err) {
            console.error(`Failed to generate QR for ${emp.full_name}:`, err);
          }
        }
      }
      if (active) setQrDataUrls(map);
    };
    generateAll();
    return () => {
      active = false;
    };
  }, [employees, origin]);

  const downloadSingle = (emp: EmployeeWithDetails) => {
    const dataUrl = qrDataUrls[emp.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `QR-${emp.full_name.replace(/\s+/g, '_')}.png`;
    a.click();
  };

  const downloadAllPngs = () => {
    employees.forEach((emp, i) => {
      if (!qrDataUrls[emp.id]) return;
      setTimeout(() => downloadSingle(emp), i * 180);
    });
  };

  const downloadAllPdf = async () => {
    setExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const cols = 2;
      const rows = 3;
      const perPage = cols * rows;
      const cardW = 86;
      const cardH = 84;
      const marginX = 14;
      const marginY = 16;
      const gapX = 10;
      const gapY = 9;

      employees.forEach((emp, idx) => {
        if (idx > 0 && idx % perPage === 0) {
          doc.addPage();
        }
        const pageIdx = idx % perPage;
        const col = pageIdx % cols;
        const row = Math.floor(pageIdx / cols);
        const x = marginX + col * (cardW + gapX);
        const y = marginY + row * (cardH + gapY);

        // Ivory standee card base
        doc.setFillColor(247, 245, 240);
        doc.setDrawColor(198, 166, 107);
        doc.setLineWidth(0.5);
        doc.roundedRect(x, y, cardW, cardH, 3.5, 3.5, 'FD');

        // Champagne gold accent footer strip
        doc.setFillColor(198, 166, 107);
        doc.rect(x + 0.5, y + cardH - 5, cardW - 1, 4.5, 'F');

        // Company Name header
        if (companyName) {
          doc.setFontSize(8);
          doc.setTextColor(158, 126, 67);
          doc.text(companyName.toUpperCase(), x + cardW / 2, y + 6.5, {
            align: 'center',
            maxWidth: cardW - 10,
          });
        }

        doc.setFontSize(9.5);
        doc.setTextColor(17, 24, 32);
        doc.text('Scan for Your New Year Surprise', x + cardW / 2, y + (companyName ? 12 : 9), {
          align: 'center',
          maxWidth: cardW - 10,
        });

        const qrImg = qrDataUrls[emp.id];
        if (qrImg) {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(x + 20.5, y + 15, 45, 45, 2, 2, 'F');
          doc.addImage(qrImg, 'PNG', x + 22, y + 16.5, 42, 42);
        }

        doc.setFontSize(11.5);
        doc.setTextColor(17, 24, 32);
        doc.text(emp.full_name, x + cardW / 2, y + 66.5, {
          align: 'center',
          maxWidth: cardW - 10,
        });

        doc.setFontSize(8.2);
        doc.setTextColor(110, 102, 90);
        doc.text(emp.designation, x + cardW / 2, y + 71.5, {
          align: 'center',
          maxWidth: cardW - 10,
        });

        doc.setFontSize(6.5);
        doc.setTextColor(158, 126, 67);
        doc.text(yearTitle.toUpperCase(), x + cardW / 2, y + 76.5, {
          align: 'center',
          maxWidth: cardW - 10,
        });
      });

      doc.save('New-Year-2027-QR-Standees.pdf');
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
        Add employees first to generate their unique QR standees.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#111820]/70">
          {employees.length} secure QR standee{employees.length === 1 ? '' : 's'} ready. No gift details are encoded in QR links.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={downloadAllPngs}
            className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
          >
            <Files className="h-4 w-4 text-[#C6A66B]" />
            <span>Download All PNGs</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:border-[#C6A66B] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Print Sheet</span>
          </button>
          <button
            type="button"
            onClick={downloadAllPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111820] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] hover:bg-[#1E2936] disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-4 w-4 text-[#C6A66B]" />
            <span>{exportingPdf ? 'Generating PDF...' : 'Print-Ready PDF'}</span>
          </button>
        </div>
      </div>

      <div className="print-only-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {employees.map((emp) => (
          <div
            key={emp.id}
            className="print-standee relative overflow-hidden rounded-3xl border border-[#C6A66B]/45 bg-[#F7F5F0] px-6 pt-6 pb-8 text-center shadow-md flex flex-col items-center justify-between"
          >
            {/* Company header */}
            <div className="space-y-1">
              {settings?.logo_url && (
                <img
                  src={settings.logo_url}
                  alt={companyName || 'Company Logo'}
                  className="mx-auto h-7 w-auto object-contain mb-1"
                />
              )}
              {companyName && (
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9E7E43]">
                  {companyName}
                </p>
              )}
              <p className="font-heading text-lg font-semibold text-[#111820]">
                Scan for Your New Year Surprise
              </p>
            </div>

            <div className="my-4 rounded-2xl bg-white p-3 shadow-sm border border-[#111820]/10">
              {qrDataUrls[emp.id] ? (
                <img
                  src={qrDataUrls[emp.id]}
                  alt={`QR for ${emp.full_name}`}
                  className="h-40 w-40 object-contain"
                />
              ) : (
                <div className="h-40 w-40 flex items-center justify-center text-xs text-[#111820]/40">
                  Generating...
                </div>
              )}
            </div>

            <div className="relative z-10">
              <h4 className="font-heading text-2xl font-semibold text-[#111820] leading-tight">
                {emp.full_name}
              </h4>
              <p className="text-[11px] uppercase tracking-wider text-[#111820]/60 mt-0.5">
                {emp.designation}
              </p>
              <p className="mt-2 font-heading text-sm italic text-[#9E7E43]">
                {yearTitle}
              </p>
            </div>

            {/* Standee buttons */}
            <div className="no-print relative z-10 mt-5 flex w-full gap-2">
              <button
                type="button"
                onClick={() => downloadSingle(emp)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                disabled={regeneratingId === emp.id}
                onClick={() => handleRegen(emp.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#111820]/15 bg-white py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${regeneratingId === emp.id ? 'animate-spin' : ''}`}
                />
                <span>Regenerate</span>
              </button>
            </div>

            {/* Decorative bottom gold wave */}
            <svg
              viewBox="0 0 360 36"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 w-full h-7"
              aria-hidden="true"
            >
              <path
                d="M0,18 C90,4 200,32 360,12 L360,36 L0,36 Z"
                fill="url(#standeeGold)"
              />
              <defs>
                <linearGradient id="standeeGold" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#9E7E43" stopOpacity="0.65" />
                  <stop offset="50%" stopColor="#E8CE94" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#C6A66B" stopOpacity="0.7" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}
