import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, RefreshCw } from 'lucide-react';
import type { EmployeeWithDetails } from '../types/database';

interface AdminQrSheetProps {
  employees: EmployeeWithDetails[];
  onRegenerate: (employeeId: string) => Promise<void>;
}

export function AdminQrSheet({ employees, onRegenerate }: AdminQrSheetProps) {
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const origin = window.location.origin;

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

  const downloadAllPdf = async () => {
    setExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const cols = 2;
      const rows = 3;
      const perPage = cols * rows;
      const cardW = 85;
      const cardH = 82;
      const marginX = 15;
      const marginY = 18;
      const gapX = 10;
      const gapY = 10;

      employees.forEach((emp, idx) => {
        if (idx > 0 && idx % perPage === 0) {
          doc.addPage();
        }
        const pageIdx = idx % perPage;
        const col = pageIdx % cols;
        const row = Math.floor(pageIdx / cols);
        const x = marginX + col * (cardW + gapX);
        const y = marginY + row * (cardH + gapY);

        doc.setDrawColor(198, 166, 107);
        doc.roundedRect(x, y, cardW, cardH, 3, 3);

        const qrImg = qrDataUrls[emp.id];
        if (qrImg) {
          doc.addImage(qrImg, 'PNG', x + 17.5, y + 6, 50, 50);
        }

        doc.setFontSize(12);
        doc.setTextColor(17, 24, 32);
        doc.text(emp.full_name, x + cardW / 2, y + 64, { align: 'center', maxWidth: cardW - 10 });

        doc.setFontSize(9);
        doc.setTextColor(120, 120, 120);
        doc.text(emp.designation, x + cardW / 2, y + 70, { align: 'center', maxWidth: cardW - 10 });

        doc.setFontSize(7);
        doc.setTextColor(198, 166, 107);
        doc.text('SCAN FOR YOUR 2027 SURPRISE', x + cardW / 2, y + 77, { align: 'center' });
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
      <div className="rounded-3xl border border-[#111820]/10 bg-white/70 p-10 text-center text-sm text-[#111820]/60">
        Add employees first to generate their unique QR codes.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#111820]/70">
          {employees.length} unique QR standee{employees.length === 1 ? '' : 's'} ready.
        </p>
        <div className="flex flex-wrap gap-3">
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
            <span>{exportingPdf ? 'Generating PDF...' : 'Download Print-Ready PDF'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {employees.map((emp) => (
          <div
            key={emp.id}
            className="rounded-3xl border border-[#C6A66B]/30 bg-white p-6 text-center shadow-sm flex flex-col items-center justify-between"
          >
            {qrDataUrls[emp.id] ? (
              <img
                src={qrDataUrls[emp.id]}
                alt={`QR for ${emp.full_name}`}
                className="h-44 w-44 object-contain"
              />
            ) : (
              <div className="h-44 w-44 flex items-center justify-center text-xs text-[#111820]/40">
                Generating...
              </div>
            )}

            <div className="mt-4">
              <h4 className="font-heading text-xl font-semibold text-[#111820]">
                {emp.full_name}
              </h4>
              <p className="text-xs uppercase tracking-wider text-[#C6A66B]">
                {emp.designation}
              </p>
            </div>

            <div className="no-print mt-5 flex w-full gap-2">
              <button
                type="button"
                onClick={() => downloadSingle(emp)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#111820]/15 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                disabled={regeneratingId === emp.id}
                onClick={() => handleRegen(emp.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#111820]/15 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${regeneratingId === emp.id ? 'animate-spin' : ''}`} />
                <span>Regenerate</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
