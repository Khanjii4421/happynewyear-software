import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  QrCode,
  MessageSquare,
  Settings as SettingsIcon,
  LogOut,
  Plus,
  Search,
  Pencil,
  Trash2,
  Check,
  X,
  EyeOff,
  ExternalLink,
  Upload,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { CompanySettings, EmployeeWithDetails, PublicMessage } from '../types/database';
import { AdminQrSheet } from '../components/AdminQrSheet';

type Tab = 'overview' | 'employees' | 'qr' | 'messages' | 'settings';

interface StatsData {
  totalEmployees: number;
  totalQrGenerated: number;
  totalScanned: number;
  notScanned: number;
  giftsRevealed: number;
  giftsClaimed: number;
  pendingClaims: number;
  approvedMessages: number;
}

interface ActivityItem {
  type: 'scan' | 'claim';
  employee_name: string;
  timestamp: string;
  label: string;
}

export function AdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [token, setToken] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState<StatsData | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithDetails[]>([]);
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [settings, setSettings] = useState<CompanySettings | null>(null);

  // Employee filters & modal
  const [search, setSearch] = useState('');
  const [designationFilter, setDesignationFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeWithDetails | null>(null);
  const [formState, setFormState] = useState({
    full_name: '',
    designation: '',
    personalized_greeting: '',
    gift_name: '',
    gift_description: '',
    gift_image_url: '',
  });
  const [savingEmp, setSavingEmp] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadAll = async (accessToken: string) => {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const [statsRes, empRes, msgRes, setRes] = await Promise.all([
      fetch('/api/admin/stats', { headers }).then((r) => r.json()),
      fetch('/api/admin/employees', { headers }).then((r) => r.json()),
      fetch('/api/admin/messages', { headers }).then((r) => r.json()),
      supabase.from('company_settings').select('*').eq('id', 1).single(),
    ]);

    if (statsRes.stats) {
      setStats(statsRes.stats);
      setActivity(statsRes.recentActivity || []);
    }
    if (empRes.employees) setEmployees(empRes.employees);
    if (msgRes.messages) setMessages(msgRes.messages);
    if (setRes.data) setSettings(setRes.data as CompanySettings);
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        navigate('/admin/login');
        return;
      }
      setToken(data.session.access_token);
      await loadAll(data.session.access_token);
      setLoading(false);
    });
  }, [navigate]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/admin/login');
  };

  const designations = useMemo(() => {
    const set = new Set(employees.map((e) => e.designation).filter(Boolean));
    return Array.from(set).sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      const matchesSearch =
        e.full_name.toLowerCase().includes(search.toLowerCase()) ||
        e.designation.toLowerCase().includes(search.toLowerCase()) ||
        (e.gift?.gift_name || '').toLowerCase().includes(search.toLowerCase());
      const matchesDesig = designationFilter === 'all' || e.designation === designationFilter;
      return matchesSearch && matchesDesig;
    });
  }, [employees, search, designationFilter]);

  const openAddModal = () => {
    setEditingEmp(null);
    setFormState({
      full_name: '',
      designation: '',
      personalized_greeting: '',
      gift_name: '',
      gift_description: '',
      gift_image_url: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (emp: EmployeeWithDetails) => {
    setEditingEmp(emp);
    setFormState({
      full_name: emp.full_name,
      designation: emp.designation,
      personalized_greeting: emp.personalized_greeting,
      gift_name: emp.gift?.gift_name || '',
      gift_description: emp.gift?.gift_description || '',
      gift_image_url: emp.gift?.gift_image_url || '',
    });
    setModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmp(true);
    try {
      const method = editingEmp ? 'PUT' : 'POST';
      const body = editingEmp ? { id: editingEmp.id, ...formState } : formState;
      const res = await fetch('/api/admin/employees', {
        method,
        headers: authHeaders,
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setModalOpen(false);
        await loadAll(token);
      }
    } finally {
      setSavingEmp(false);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!window.confirm('Delete this employee and their QR code?')) return;
    await fetch(`/api/admin/employees?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    await loadAll(token);
  };

  const handleRegenerateQr = async (employeeId: string) => {
    await fetch('/api/admin/qr', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ employee_id: employeeId }),
    });
    await loadAll(token);
  };

  const handleMessageStatus = async (id: string, status: PublicMessage['status']) => {
    await fetch('/api/admin/messages', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ id, status }),
    });
    await loadAll(token);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    setUploadingLogo(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('company-assets').upload(path, file, {
        upsert: true,
      });
      if (!error) {
        const { data } = supabase.storage.from('company-assets').getPublicUrl(path);
        setSettings({ ...settings, logo_url: data.publicUrl });
      }
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setSettingsSavedMsg('Settings saved and live across the portal.');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5F0]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#C6A66B] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#111820] flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="no-print w-full md:w-64 bg-[#111820] text-[#F7F5F0] p-6 flex flex-col justify-between shrink-0">
        <div>
          <div className="mb-8">
            <p className="text-[10px] uppercase tracking-[0.25em] text-[#C6A66B]">
              Celebration 2027
            </p>
            <h1 className="mt-1 font-heading text-2xl font-semibold">Admin Console</h1>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: 'overview', label: 'Overview', icon: LayoutDashboard },
              { id: 'employees', label: 'Employees & Gifts', icon: Users },
              { id: 'qr', label: 'QR Codes & Print', icon: QrCode },
              { id: 'messages', label: 'Message Wall', icon: MessageSquare },
              { id: 'settings', label: 'Portal Settings', icon: SettingsIcon },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as Tab)}
                  className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#C6A66B] text-[#111820]'
                      : 'text-[#F7F5F0]/75 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-white/10 space-y-2">
          <Link
            to="/wall"
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs uppercase tracking-wider text-[#C6A66B] hover:bg-white/5"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Public Message Wall</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs uppercase tracking-wider text-white/60 hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 sm:p-10 overflow-y-auto">
        {tab === 'overview' && stats && (
          <div className="space-y-8">
            <h2 className="font-heading text-3xl font-semibold">Dashboard Overview</h2>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Employees', value: stats.totalEmployees },
                { label: 'QR Codes Generated', value: stats.totalQrGenerated },
                { label: 'Total Scanned', value: stats.totalScanned },
                { label: 'Not Scanned', value: stats.notScanned },
                { label: 'Gifts Revealed', value: stats.giftsRevealed },
                { label: 'Gifts Claimed', value: stats.giftsClaimed },
                { label: 'Pending Claims', value: stats.pendingClaims },
                { label: 'Approved Messages', value: stats.approvedMessages },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-[#C6A66B]/25 bg-white p-5 shadow-sm"
                >
                  <p className="text-xs uppercase tracking-wider text-[#111820]/55">{card.label}</p>
                  <p className="mt-2 font-heading text-3xl font-semibold text-[#111820]">
                    {card.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-3xl border border-[#111820]/10 bg-white p-6">
              <h3 className="font-heading text-xl font-semibold mb-4">Latest Activity</h3>
              {activity.length === 0 ? (
                <p className="text-sm text-[#111820]/55">No activity recorded yet.</p>
              ) : (
                <ul className="divide-y divide-[#111820]/10">
                  {activity.map((item, i) => (
                    <li key={i} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium">{item.employee_name}</span>{' '}
                        <span className="text-[#111820]/65">— {item.label}</span>
                      </div>
                      <span className="text-xs text-[#111820]/45">
                        {new Date(item.timestamp).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {tab === 'employees' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-heading text-3xl font-semibold">Employees & Gifts</h2>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#111820] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] hover:bg-[#1E2936] cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#C6A66B]" />
                <span>Add Employee</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#111820]/40" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, designation, or gift..."
                  className="w-full rounded-xl border border-[#111820]/15 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-[#C6A66B] focus:outline-none"
                />
              </div>
              <select
                value={designationFilter}
                onChange={(e) => setDesignationFilter(e.target.value)}
                className="rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm focus:border-[#C6A66B] focus:outline-none"
              >
                <option value="all">All Designations</option>
                {designations.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {filteredEmployees.length === 0 ? (
              <div className="rounded-3xl border border-[#111820]/10 bg-white p-12 text-center text-sm text-[#111820]/60">
                No employees found. Click “Add Employee” to get started.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-[#111820]/10 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#111820]/10 bg-[#E9E2D5]/40 text-xs uppercase tracking-wider text-[#111820]/65">
                    <tr>
                      <th className="px-5 py-4">Employee</th>
                      <th className="px-5 py-4">Assigned Gift</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111820]/10">
                    {filteredEmployees.map((emp) => {
                      const status = emp.gift_claim
                        ? 'Claimed'
                        : emp.qr_token?.gift_revealed_at
                        ? 'Revealed'
                        : emp.qr_token?.first_scanned_at
                        ? 'Scanned'
                        : 'Not Scanned';
                      return (
                        <tr key={emp.id} className="hover:bg-[#F7F5F0]/50">
                          <td className="px-5 py-4">
                            <p className="font-medium text-[#111820]">{emp.full_name}</p>
                            <p className="text-xs text-[#111820]/55">{emp.designation}</p>
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-medium">{emp.gift?.gift_name || '—'}</p>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-full bg-[#E9E2D5] px-3 py-1 text-xs font-medium text-[#111820]">
                              {status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right space-x-2">
                            {emp.qr_token?.token && (
                              <a
                                href={`/surprise/${emp.qr_token.token}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex p-2 text-[#111820]/60 hover:text-[#C6A66B]"
                                title="Open Portal"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="inline-flex p-2 text-[#111820]/60 hover:text-[#111820] cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEmployee(emp.id)}
                              className="inline-flex p-2 text-red-500/70 hover:text-red-600 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'qr' && (
          <div className="space-y-6">
            <h2 className="no-print font-heading text-3xl font-semibold">QR Code Management</h2>
            <AdminQrSheet employees={employees} onRegenerate={handleRegenerateQr} />
          </div>
        )}

        {tab === 'messages' && (
          <div className="space-y-6">
            <h2 className="font-heading text-3xl font-semibold">Message Wall Moderation</h2>
            {messages.length === 0 ? (
              <div className="rounded-3xl border border-[#111820]/10 bg-white p-10 text-center text-sm text-[#111820]/60">
                No employee messages submitted yet.
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-[#111820]/10 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{m.employee_name}</span>
                        <span className="text-xs text-[#111820]/50">({m.designation})</span>
                        <span className="rounded-full bg-[#E9E2D5] px-2.5 py-0.5 text-[11px] uppercase tracking-wider">
                          {m.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[#111820]/80">“{m.message}”</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMessageStatus(m.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMessageStatus(m.id, 'hidden')}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-600 cursor-pointer"
                      >
                        <EyeOff className="h-3.5 w-3.5" /> Hide
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMessageStatus(m.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'settings' && settings && (
          <form onSubmit={handleSaveSettings} className="max-w-3xl space-y-6">
            <h2 className="font-heading text-3xl font-semibold">Portal Settings</h2>

            <div className="rounded-3xl border border-[#111820]/10 bg-white p-6 space-y-5">
              <h3 className="font-heading text-xl font-semibold">Company Branding</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/65 mb-1.5">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={settings.company_name}
                    onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                    className="w-full rounded-xl border border-[#111820]/15 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/65 mb-1.5">
                    Company Logo
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 px-4 py-2.5 text-xs font-medium cursor-pointer hover:border-[#C6A66B]">
                      <Upload className="h-4 w-4" />
                      <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                      <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    </label>
                    {settings.logo_url && (
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, logo_url: '' })}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#111820]/10 bg-white p-6 space-y-4">
              <h3 className="font-heading text-xl font-semibold">Copy & Headings</h3>
              {[
                { key: 'new_year_title', label: 'New Year Title' },
                { key: 'welcome_heading', label: 'Welcome Heading' },
                { key: 'welcome_description', label: 'Welcome Description' },
                { key: 'default_greeting', label: 'Default Personalized Greeting' },
                { key: 'gift_section_heading', label: 'Gift Section Heading' },
                { key: 'claim_form_heading', label: 'Claim Form Heading' },
                { key: 'claim_button_text', label: 'Claim Button Text' },
                { key: 'success_screen_message', label: 'Success Screen Message' },
                { key: 'message_wall_heading', label: 'Message Wall Heading' },
                { key: 'footer_text', label: 'Footer Text' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/65 mb-1">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={(settings[field.key as keyof CompanySettings] as string) || ''}
                    onChange={(e) => setSettings({ ...settings, [field.key]: e.target.value })}
                    className="w-full rounded-xl border border-[#111820]/15 px-3.5 py-2.5 text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-3xl border border-[#111820]/10 bg-white p-6 space-y-4">
              <h3 className="font-heading text-xl font-semibold">Theme, Animations & Music</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { key: 'theme_primary', label: 'Primary' },
                  { key: 'theme_background', label: 'Background' },
                  { key: 'theme_accent', label: 'Accent' },
                  { key: 'theme_surface', label: 'Surface' },
                  { key: 'theme_sage', label: 'Sage' },
                ].map((c) => (
                  <div key={c.key}>
                    <label className="block text-[11px] uppercase tracking-wider text-[#111820]/60 mb-1">
                      {c.label}
                    </label>
                    <input
                      type="color"
                      value={(settings[c.key as keyof CompanySettings] as string) || '#111820'}
                      onChange={(e) => setSettings({ ...settings, [c.key]: e.target.value })}
                      className="h-10 w-full rounded-lg border border-[#111820]/15 cursor-pointer"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.enable_animations}
                    onChange={(e) => setSettings({ ...settings, enable_animations: e.target.checked })}
                  />
                  <span>Enable Celebration Animations</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.enable_music}
                    onChange={(e) => setSettings({ ...settings, enable_music: e.target.checked })}
                  />
                  <span>Enable Background Music</span>
                </label>
              </div>
            </div>

            {settingsSavedMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-700">
                {settingsSavedMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-[#111820] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#F7F5F0] hover:bg-[#1E2936] disabled:opacity-60 cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        )}
      </main>

      {/* Add/Edit Employee Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#F7F5F0] p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-heading text-2xl font-semibold">
              {editingEmp ? 'Edit Employee & Gift' : 'Add Employee'}
            </h3>
            <form onSubmit={handleSaveEmployee} className="mt-5 space-y-4">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={formState.full_name}
                onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Designation (e.g. Senior Engineer)"
                value={formState.designation}
                onChange={(e) => setFormState({ ...formState, designation: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Personalized Greeting (optional)"
                value={formState.personalized_greeting}
                onChange={(e) =>
                  setFormState({ ...formState, personalized_greeting: e.target.value })
                }
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Assigned Gift Name"
                value={formState.gift_name}
                onChange={(e) => setFormState({ ...formState, gift_name: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Gift Description (optional)"
                value={formState.gift_description}
                onChange={(e) => setFormState({ ...formState, gift_description: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <input
                type="url"
                placeholder="Gift Image URL (optional)"
                value={formState.gift_image_url}
                onChange={(e) => setFormState({ ...formState, gift_image_url: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#111820]/15 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEmp}
                  className="rounded-xl bg-[#111820] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] cursor-pointer"
                >
                  {savingEmp ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
