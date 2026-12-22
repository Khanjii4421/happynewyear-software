import { useMemo, useState } from 'react';
import { Upload, Download, X, CheckCircle2, AlertCircle, QrCode } from 'lucide-react';
import { extractApiError, parseJsonSafe } from '../lib/http';

interface BulkRow {
  lineNumber: number;
  full_name: string;
  designation: string;
  gift_name: string;
  gift_price: string;
  gift_description: string;
  personalized_greeting: string;
  valid: boolean;
  reason?: string;
}

interface BulkImportResult {
  importedCount: number;
  failedCount: number;
  failed: { row: number; name: string; error: string }[];
}

interface BulkEmployeeModalProps {
  authHeaders: Record<string, string>;
  onClose: () => void;
  onUnauthorized: () => Promise<void>;
  onImported: () => Promise<void>;
  onViewQrCodes: () => void;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((cell) => cell.trim());
  }
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseBulkText(raw: string): BulkRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const first = lines[0];
  const delimiter = first.includes('\t') ? '\t' : ',';
  const rows: BulkRow[] = [];

  lines.forEach((line, idx) => {
    const cols = splitDelimitedLine(line, delimiter);
    const col0 = (cols[0] || '').toLowerCase();
    // Skip header row
    if (
      idx === 0 &&
      (col0 === 'full name' || col0 === 'full_name' || col0 === 'name' || col0 === 'employee name')
    ) {
      return;
    }

    const full_name = cols[0] || '';
    const designation = cols[1] || '';
    const gift_name = cols[2] || '';
    const gift_price = cols[3] || '';
    const gift_description = cols[4] || '';
    const personalized_greeting = cols[5] || '';

    const missing: string[] = [];
    if (!full_name) missing.push('Name');
    if (!designation) missing.push('Designation');
    if (!gift_name) missing.push('Gift Name');

    rows.push({
      lineNumber: idx + 1,
      full_name,
      designation,
      gift_name,
      gift_price,
      gift_description,
      personalized_greeting,
      valid: missing.length === 0,
      reason: missing.length > 0 ? `Missing: ${missing.join(', ')}` : undefined,
    });
  });

  return rows;
}

const SAMPLE_CSV = `Full Name,Designation,Gift Name,Gift Price,Gift Description,Personalized Greeting
`;

export function BulkEmployeeModal({
  authHeaders,
  onClose,
  onUnauthorized,
  onImported,
  onViewQrCodes,
}: BulkEmployeeModalProps) {
  const [rawText, setRawText] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<BulkImportResult | null>(null);

  const parsedRows = useMemo(() => parseBulkText(rawText), [rawText]);
  const validRows = useMemo(() => parsedRows.filter((r) => r.valid), [parsedRows]);
  const invalidCount = parsedRows.length - validRows.length;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setResult(null);
    const content = await file.text();
    setRawText(content);
  };

  const downloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'employees-bulk-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (validRows.length === 0) {
      setError('Add at least one valid row with Name, Designation, and Gift Name.');
      return;
    }
    setImporting(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          employees: validRows.map((r) => ({
            full_name: r.full_name,
            designation: r.designation,
            gift_name: r.gift_name,
            gift_price: r.gift_price,
            gift_description: r.gift_description,
            personalized_greeting: r.personalized_greeting,
          })),
        }),
      });
      if (res.status === 401) {
        await onUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe<BulkImportResult & { error?: string }>(res);
      if (!res.ok || !parsed.data) {
        setError(extractApiError(parsed.data, `Bulk import failed (HTTP ${res.status})`));
        return;
      }
      setResult({
        importedCount: parsed.data.importedCount || 0,
        failedCount: parsed.data.failedCount || 0,
        failed: parsed.data.failed || [],
      });
      await onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl rounded-3xl bg-[#F7F5F0] p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto border border-[#C6A66B]/40 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-heading text-2xl font-semibold text-[#111820]">
              Bulk Add Employees
            </h3>
            <p className="mt-1 text-xs text-[#6E6455]">
              Paste from Excel / Google Sheets (tab-separated) or CSV, or upload a <code>.csv</code> file. Every employee automatically gets a unique QR code with their name and a private gift assignment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-black/5 cursor-pointer"
            aria-label="Close bulk import modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-xl border border-[#C6A66B]/50 bg-white px-4 py-2 text-xs font-semibold text-[#111820] hover:border-[#C6A66B] cursor-pointer">
            <Upload className="h-4 w-4 text-[#C6A66B]" />
            <span>Upload CSV File</span>
            <input
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-4 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
          >
            <Download className="h-4 w-4 text-[#9E7E43]" />
            <span>Download Blank CSV Header</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65">
            Format: Full Name, Designation, Gift Name, Gift Price (opt), Gift Description (opt), Personalized Greeting (opt)
          </label>
          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setResult(null);
            }}
            placeholder={'Paste rows here (one employee per line, comma or tab separated)...'}
            className="w-full rounded-2xl border border-[#111820]/15 bg-white p-4 text-xs sm:text-sm text-[#111820] focus:border-[#C6A66B] focus:outline-none font-mono"
          />
        </div>

        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111820]">
                Preview: {validRows.length} valid row{validRows.length === 1 ? '' : 's'}
                {invalidCount > 0 && (
                  <span className="ml-2 text-red-600">({invalidCount} incomplete skipped)</span>
                )}
              </span>
            </div>
            <div className="max-h-52 overflow-auto rounded-2xl border border-[#111820]/10 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#E9E2D5] text-[10px] uppercase tracking-wider text-[#111820]/70">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Full Name</th>
                    <th className="px-3 py-2">Designation</th>
                    <th className="px-3 py-2">Private Gift</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#111820]/10">
                  {parsedRows.map((row) => (
                    <tr key={row.lineNumber} className={row.valid ? '' : 'bg-red-50/70'}>
                      <td className="px-3 py-2 text-[#111820]/50">{row.lineNumber}</td>
                      <td className="px-3 py-2 font-medium">{row.full_name || '—'}</td>
                      <td className="px-3 py-2">{row.designation || '—'}</td>
                      <td className="px-3 py-2">{row.gift_name || '—'}</td>
                      <td className="px-3 py-2 text-[#9E7E43]">{row.gift_price || '—'}</td>
                      <td className="px-3 py-2">
                        {row.valid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-600">
                            <AlertCircle className="h-3.5 w-3.5" /> {row.reason}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-xs text-emerald-900">
            <p className="font-semibold text-sm">
              Imported {result.importedCount} employee{result.importedCount === 1 ? '' : 's'} with unique QR codes!
              {result.failedCount > 0 ? ` (${result.failedCount} failed)` : ''}
            </p>
            {result.failed.length > 0 && (
              <ul className="list-disc list-inside text-red-700 space-y-0.5">
                {result.failed.map((f) => (
                  <li key={f.row}>
                    Row {f.row} ({f.name}): {f.error}
                  </li>
                ))}
              </ul>
            )}
            {result.importedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewQrCodes();
                }}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#111820] px-4 py-2 text-xs font-semibold text-[#F7F5F0] cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>View Generated QR Cards</span>
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#111820]/15 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={handleImport}
            className="rounded-xl bg-[#111820] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] disabled:opacity-50 cursor-pointer"
          >
            {importing
              ? 'Importing & Generating QR...'
              : `Import ${validRows.length} Employee${validRows.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
