import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Gift as GiftIcon,
  QrCode,
  MessageSquare,
  Activity,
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
  RefreshCw,
  Volume2,
  VolumeX,
  CheckCircle2,
  PackageCheck,
  Eye,
  Clock,
  Send,
  AlertTriangle,
  CopyPlus,
  Music2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { extractApiError, parseJsonSafe } from '../lib/http';
import { formatDisplayName, getCleanInitials } from '../lib/names';
import type {
  ActivityItem,
  AdminStats,
  ChartPoint,
  CompanySettings,
  EmployeeWithDetails,
  GiftHandoverStatus,
  PublicMessage,
  ScanLogEntry,
} from '../types/database';
import { AdminQrSheet } from '../components/AdminQrSheet';
import { LiveActivityChart } from '../components/LiveActivityChart';
import { BulkEmployeeModal } from '../components/BulkEmployeeModal';

type Tab =
  | 'overview'
  | 'employees'
  | 'gifts'
  | 'qr'
  | 'messages'
  | 'tracking'
  | 'settings';

function playHandoverChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(987.77, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio errors cleanly
  }
}

const HANDOVER_LABEL: Record<GiftHandoverStatus, string> = {
  assigned: 'Assigned',
  ready_for_handover: 'Ready for Handover',
  handed_over: 'Handed Over',
};

const HANDOVER_BADGE: Record<GiftHandoverStatus, string> = {
  assigned: 'bg-[#E9E2D5] text-[#111820]',
  ready_for_handover: 'bg-amber-100 text-amber-800 border border-amber-300/60',
  handed_over: 'bg-emerald-100 text-emerald-800 border border-emerald-300/60',
};

export function AdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [token, setToken] = useState<string>('');
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [migrationMissing, setMigrationMissing] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [chartSeries, setChartSeries] = useState<ChartPoint[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithDetails[]>([]);
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>([]);
  const [settings, setSettings] = useState<CompanySettings | null>(null);

  // Employee filters & modals
  const [search, setSearch] = useState('');
  const [designationFilter, setDesignationFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeWithDetails | null>(null);
  const [detailEmp, setDetailEmp] = useState<EmployeeWithDetails | null>(null);
  const [formState, setFormState] = useState({
    full_name: '',
    designation: '',
    personalized_greeting: '',
    gift_name: '',
    gift_description: '',
    gift_price: '',
    gift_image_url: '',
  });
  const [savingEmp, setSavingEmp] = useState(false);
  const [modalError, setModalError] = useState('');
  const [uploadingGiftImg, setUploadingGiftImg] = useState(false);

  // Gift Assignments controls
  const [handoverMuted, setHandoverMuted] = useState(false);
  const [giftFilter, setGiftFilter] = useState<'all' | GiftHandoverStatus>('all');
  const [giftModalEmp, setGiftModalEmp] = useState<EmployeeWithDetails | null>(null);
  const [giftForm, setGiftForm] = useState({
    gift_name: '',
    gift_description: '',
    gift_price: '',
    gift_image_url: '',
  });
  const [savingGift, setSavingGift] = useState(false);
  const [giftModalError, setGiftModalError] = useState('');

  // Message editing
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');

  // Settings
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingMusic, setUploadingMusic] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const handleUnauthorized = useCallback(async () => {
    await supabase.auth.signOut();
    navigate('/admin/login', { replace: true });
  }, [navigate]);

  const loadAll = useCallback(
    async (accessToken: string) => {
      setPageError('');
      const headers = { Authorization: `Bearer ${accessToken}` };

      const [statsHttp, empHttp, msgHttp, trackHttp, setRes] = await Promise.all([
        fetch('/api/admin/stats', { headers }),
        fetch('/api/admin/employees', { headers }),
        fetch('/api/admin/messages', { headers }),
        fetch('/api/admin/tracking', { headers }),
        supabase.from('company_settings').select('*').eq('id', 1).maybeSingle(),
      ]);

      if (
        statsHttp.status === 401 ||
        empHttp.status === 401 ||
        msgHttp.status === 401 ||
        trackHttp.status === 401
      ) {
        await handleUnauthorized();
        return;
      }

      const [statsParsed, empParsed, msgParsed, trackParsed] = await Promise.all([
        parseJsonSafe<{
          stats?: AdminStats;
          chartSeries?: ChartPoint[];
          recentActivity?: ActivityItem[];
          migrationMissing?: boolean;
          error?: string;
        }>(statsHttp),
        parseJsonSafe<{
          employees?: EmployeeWithDetails[];
          migrationMissing?: boolean;
          error?: string;
        }>(empHttp),
        parseJsonSafe<{ messages?: PublicMessage[]; error?: string }>(msgHttp),
        parseJsonSafe<{ scanLogs?: ScanLogEntry[]; error?: string }>(trackHttp),
      ]);

      const errors: string[] = [];

      if (statsHttp.ok && statsParsed.data?.stats) {
        setStats(statsParsed.data.stats);
        setChartSeries(statsParsed.data.chartSeries || []);
        setActivity(statsParsed.data.recentActivity || []);
        setMigrationMissing(
          Boolean(statsParsed.data.migrationMissing || empParsed.data?.migrationMissing)
        );
      } else {
        errors.push(
          extractApiError(
            statsParsed.data,
            `Failed to load dashboard stats (HTTP ${statsHttp.status})`
          )
        );
      }

      if (empHttp.ok && empParsed.data?.employees) {
        setEmployees(empParsed.data.employees);
      } else {
        errors.push(
          extractApiError(empParsed.data, `Failed to load employees (HTTP ${empHttp.status})`)
        );
      }

      if (msgHttp.ok && msgParsed.data?.messages) {
        setMessages(msgParsed.data.messages);
      } else {
        errors.push(
          extractApiError(msgParsed.data, `Failed to load messages (HTTP ${msgHttp.status})`)
        );
      }

      if (trackHttp.ok && trackParsed.data?.scanLogs) {
        setScanLogs(trackParsed.data.scanLogs);
      }

      if (setRes.error) {
        errors.push(`Failed to load portal settings: ${setRes.error.message}`);
      } else if (setRes.data) {
        const s = setRes.data as CompanySettings;
        setSettings(s);
        document.documentElement.style.setProperty(
          '--font-heading',
          `'${s.font_heading || 'Poppins'}', -apple-system, BlinkMacSystemFont, sans-serif`
        );
        document.documentElement.style.setProperty(
          '--font-body',
          `'${s.font_body || 'Calibri'}', 'Segoe UI', Arial, sans-serif`
        );
      }

      if (errors.length > 0) {
        setPageError(errors.join(' | '));
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) {
          if (active) navigate('/admin/login', { replace: true });
          return;
        }
        if (active) {
          setToken(data.session.access_token);
          setAdminEmail(data.session.user.email || 'Admin');
        }
        await loadAll(data.session.access_token);
      } catch (err) {
        if (active) {
          setPageError(
            err instanceof Error ? err.message : 'Unable to load admin dashboard data.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [navigate, loadAll]);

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
      const q = search.toLowerCase();
      const matchesSearch =
        e.full_name.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        (e.gift?.gift_name || '').toLowerCase().includes(q);
      const matchesDesig = designationFilter === 'all' || e.designation === designationFilter;
      return matchesSearch && matchesDesig;
    });
  }, [employees, search, designationFilter]);

  const filteredGifts = useMemo(() => {
    return employees.filter((e) => {
      const status: GiftHandoverStatus = e.gift_handover?.status || 'assigned';
      return giftFilter === 'all' || status === giftFilter;
    });
  }, [employees, giftFilter]);

  const uploadPrivateGiftImage = async (file: File): Promise<string | null> => {
    setUploadingGiftImg(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `gift-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from('gift-assets').upload(path, file, {
        upsert: true,
      });
      if (error) {
        throw new Error(error.message);
      }
      return `private:${path}`;
    } finally {
      setUploadingGiftImg(false);
    }
  };

  const openAddModal = () => {
    setEditingEmp(null);
    setModalError('');
    setFormState({
      full_name: '',
      designation: '',
      personalized_greeting: '',
      gift_name: '',
      gift_description: '',
      gift_price: '',
      gift_image_url: '',
    });
    setModalOpen(true);
  };

  const openDuplicateModal = (emp: EmployeeWithDetails) => {
    setEditingEmp(null);
    setModalError('');
    setFormState({
      full_name: formatDisplayName(emp.full_name),
      designation: emp.designation,
      personalized_greeting: emp.personalized_greeting,
      gift_name: emp.gift?.gift_name || '',
      gift_description: emp.gift?.gift_description || '',
      gift_price: emp.gift?.gift_price || '',
      gift_image_url: emp.gift?.gift_image_url || '',
    });
    setModalOpen(true);
  };

  const openEditModal = (emp: EmployeeWithDetails) => {
    setEditingEmp(emp);
    setModalError('');
    setFormState({
      full_name: emp.full_name,
      designation: emp.designation,
      personalized_greeting: emp.personalized_greeting,
      gift_name: emp.gift?.gift_name || '',
      gift_description: emp.gift?.gift_description || '',
      gift_price: emp.gift?.gift_price || '',
      gift_image_url: emp.gift?.gift_image_url || '',
    });
    setModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setSavingEmp(true);
    try {
      const method = editingEmp ? 'PUT' : 'POST';
      const body = editingEmp ? { id: editingEmp.id, ...formState } : formState;
      const res = await fetch('/api/admin/employees', {
        method,
        headers: authHeaders,
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setModalError(extractApiError(parsed.data, `Failed to save employee (HTTP ${res.status})`));
        return;
      }
      setModalOpen(false);
      await loadAll(token);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save employee.');
    } finally {
      setSavingEmp(false);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!window.confirm('Delete this employee, their private gift assignment, QR code, and messages?')) return;
    setPageError('');
    try {
      const res = await fetch(`/api/admin/employees?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setPageError(extractApiError(parsed.data, `Failed to delete employee (HTTP ${res.status})`));
        return;
      }
      if (detailEmp?.id === id) setDetailEmp(null);
      await loadAll(token);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to delete employee.');
    }
  };

  const handleSaveGiftOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftModalEmp) return;
    setGiftModalError('');
    setSavingGift(true);
    try {
      const res = await fetch('/api/admin/gifts', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          employee_id: giftModalEmp.id,
          ...giftForm,
        }),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setGiftModalError(extractApiError(parsed.data, `Failed to save gift (HTTP ${res.status})`));
        return;
      }
      setGiftModalEmp(null);
      await loadAll(token);
    } catch (err) {
      setGiftModalError(err instanceof Error ? err.message : 'Unable to save gift.');
    } finally {
      setSavingGift(false);
    }
  };

  const handleHandoverStatus = async (employeeId: string, status: GiftHandoverStatus) => {
    setPageError('');
    try {
      const res = await fetch('/api/admin/gifts', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ employee_id: employeeId, status }),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setPageError(
          extractApiError(parsed.data, `Failed to update handover status (HTTP ${res.status})`)
        );
        return;
      }
      if (status === 'handed_over' && settings?.enable_handover_sound && !handoverMuted) {
        playHandoverChime();
      }
      await loadAll(token);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to update handover status.');
    }
  };

  const handleRegenerateQr = async (employeeId: string) => {
    if (!window.confirm('Regenerating will invalidate the previously printed QR link. Continue?')) {
      return;
    }
    setPageError('');
    try {
      const res = await fetch('/api/admin/qr', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ employee_id: employeeId }),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setPageError(
          extractApiError(parsed.data, `Failed to regenerate QR code (HTTP ${res.status})`)
        );
        return;
      }
      await loadAll(token);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to regenerate QR code.');
    }
  };

  const handleMessageStatus = async (id: string, status: PublicMessage['status']) => {
    setPageError('');
    try {
      const res = await fetch('/api/admin/messages', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ id, status }),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setPageError(
          extractApiError(parsed.data, `Failed to update message status (HTTP ${res.status})`)
        );
        return;
      }
      await loadAll(token);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to update message status.');
    }
  };

  const handleSaveMessageEdit = async (id: string) => {
    setPageError('');
    try {
      const res = await fetch('/api/admin/messages', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ id, message: editingMsgText }),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setPageError(extractApiError(parsed.data, `Failed to edit message (HTTP ${res.status})`));
        return;
      }
      setEditingMsgId(null);
      setEditingMsgText('');
      await loadAll(token);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to edit message.');
    }
  };

  const handleDeleteMessage = async (id: string) => {
    if (!window.confirm('Permanently delete this employee message?')) return;
    setPageError('');
    try {
      const res = await fetch(`/api/admin/messages?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe(res);
      if (!res.ok) {
        setPageError(extractApiError(parsed.data, `Failed to delete message (HTTP ${res.status})`));
        return;
      }
      await loadAll(token);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to delete message.');
    }
  };

  const uploadAndSaveLogoFile = async (file: File) => {
    if (!settings) return;
    setUploadingLogo(true);
    setSettingsError('');
    setPageError('');
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('company-assets').upload(path, file, {
        upsert: true,
      });
      if (error) {
        const msg = `Logo upload failed: ${error.message}`;
        setSettingsError(msg);
        setPageError(msg);
        return;
      }
      const { data } = supabase.storage.from('company-assets').getPublicUrl(path);
      const nextSettings = { ...settings, logo_url: data.publicUrl };
      setSettings(nextSettings);

      // Persist immediately so QR Codes tab upload takes effect right away
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(nextSettings),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe<{ settings?: CompanySettings; error?: string }>(res);
      if (res.ok && parsed.data?.settings) {
        setSettings(parsed.data.settings);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Logo upload failed.';
      setSettingsError(msg);
      setPageError(msg);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAndSaveLogoFile(file);
  };

  const handleMusicUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    setUploadingMusic(true);
    setSettingsError('');
    try {
      const ext = file.name.split('.').pop() || 'mp3';
      const path = `music-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('company-assets').upload(path, file, {
        upsert: true,
      });
      if (error) {
        setSettingsError(`Music upload failed: ${error.message}`);
        return;
      }
      const { data } = supabase.storage.from('company-assets').getPublicUrl(path);
      setSettings({ ...settings, music_url: data.publicUrl, enable_music: true });
      setSettingsSavedMsg('Music uploaded! Click Save Settings to apply it across the portal.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Music upload failed.');
    } finally {
      setUploadingMusic(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setSettingsSavedMsg('');
    setSettingsError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(settings),
      });
      if (res.status === 401) {
        await handleUnauthorized();
        return;
      }
      const parsed = await parseJsonSafe<{ settings?: CompanySettings; error?: string }>(res);
      if (!res.ok) {
        setSettingsError(
          extractApiError(parsed.data, `Failed to save settings (HTTP ${res.status})`)
        );
        return;
      }
      if (parsed.data?.settings) {
        setSettings(parsed.data.settings);
      }
      setSettingsSavedMsg('Settings saved and live across the portal.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading) {
    return (
      <div className="celebration-bg min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#C6A66B] border-t-transparent" />
        <p className="text-xs uppercase tracking-[0.25em] text-[#E8CE94]/75">
          Loading admin console...
        </p>
      </div>
    );
  }

  const navItems: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'employees', label: 'Employees', icon: Users },
    { id: 'gifts', label: 'Gift Assignments', icon: GiftIcon },
    { id: 'qr', label: 'QR Codes', icon: QrCode },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'tracking', label: 'Live Tracking', icon: Activity },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  const kpiCards = stats
    ? [
        { label: 'Total Employees', value: stats.totalEmployees, icon: Users, color: '#5E7C99' },
        { label: 'Total QR Codes', value: stats.totalQrCodes, icon: QrCode, color: '#111820' },
        { label: 'Total Scanned', value: stats.totalScanned, icon: Eye, color: '#78926F' },
        { label: 'Not Scanned', value: stats.notScanned, icon: Clock, color: '#9E7E43' },
        { label: 'Messages Submitted', value: stats.messagesSubmitted, icon: Send, color: '#C6A66B' },
        { label: 'Pending Approval', value: stats.pendingApproval, icon: MessageSquare, color: '#B57B4C' },
        { label: 'Approved Messages', value: stats.approvedMessages, icon: CheckCircle2, color: '#5E8A63' },
        { label: 'Gifts Handed Over', value: stats.giftsHandedOver, icon: PackageCheck, color: '#C6A66B' },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#111820] flex flex-col md:flex-row">
      {/* Dark Midnight Black Luxury Sidebar */}
      <aside className="no-print relative w-full md:w-64 bg-[#111820] text-[#F7F5F0] p-6 flex flex-col justify-between shrink-0 overflow-hidden">
        <div className="relative z-10">
          <div className="mb-8 flex items-center gap-3">
            {settings?.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.company_name || 'Logo'}
                className="h-9 w-9 object-contain rounded-lg bg-white/5 p-1"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F3DEAA] via-[#C6A66B] to-[#9E7E43] text-[#111820]">
                <GiftIcon className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-heading text-base font-semibold truncate text-[#F7F5F0]">
                {settings?.company_name || 'Celebration 2027'}
              </p>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#C6A66B]">
                Admin Panel
              </p>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#C6A66B]/22 text-[#F3DEAA] border border-[#C6A66B]/45'
                      : 'text-[#F7F5F0]/70 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#E8CE94]' : ''}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="relative z-10 mt-8 pt-5 border-t border-white/10 space-y-1.5">
          <Link
            to="/messages"
            target="_blank"
            className="flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs uppercase tracking-wider text-[#E8CE94] hover:bg-white/5"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Message Wall</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs uppercase tracking-wider text-white/60 hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>

        {/* Subtle golden wave accent at bottom of sidebar */}
        <svg
          viewBox="0 0 260 90"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-24 opacity-20"
          aria-hidden="true"
        >
          <path d="M0,45 C70,10 170,80 260,30 L260,90 L0,90 Z" fill="#C6A66B" />
        </svg>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10 overflow-y-auto space-y-6">
        {/* Top bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-[#111820]/10 pb-5">
          <div>
            <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-[#111820]">
              {tab === 'overview' && 'Dashboard Overview'}
              {tab === 'employees' && 'Employees'}
              {tab === 'gifts' && 'Private Gift Assignments'}
              {tab === 'qr' && 'QR Code Standees'}
              {tab === 'messages' && 'Message Moderation'}
              {tab === 'tracking' && 'Live Tracking'}
              {tab === 'settings' && 'Portal Settings'}
            </h1>
            <p className="text-xs uppercase tracking-[0.2em] text-[#9E7E43] mt-0.5">
              {settings?.new_year_title || 'New Year 2027 Celebration'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => token && loadAll(token)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C6A66B]/35 bg-white px-4 py-2 text-xs font-medium text-[#111820] hover:border-[#C6A66B] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#9E7E43]" />
              <span>Refresh</span>
            </button>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#C6A66B]/35 bg-white pl-1.5 pr-4 py-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#111820] text-[#E8CE94] font-heading text-sm font-semibold">
                {(adminEmail[0] || 'A').toUpperCase()}
              </span>
              <span className="text-xs font-medium text-[#111820] max-w-[140px] truncate">
                {adminEmail || 'Admin'}
              </span>
            </div>
          </div>
        </div>

        {/* Migration warning banner if migration 002 hasn't been executed yet */}
        {migrationMissing && (
          <div
            role="alert"
            className="no-print flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs sm:text-sm text-amber-900"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold">Database Migration Required</p>
              <p className="mt-0.5">
                Please run <code>supabase/migrations/002_update_schema.sql</code> in your Supabase SQL Editor to enable private gift handover tracking, private gift images, and 1-message-per-employee submissions.
              </p>
            </div>
          </div>
        )}

        {pageError && (
          <div
            role="alert"
            className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5 text-xs sm:text-sm text-red-700"
          >
            <span>{pageError}</span>
            <button
              type="button"
              onClick={() => setPageError('')}
              className="rounded-lg p-1 hover:bg-red-100 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {stats ? (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {kpiCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.label}
                        className="rounded-2xl border border-[#C6A66B]/25 bg-white p-5 shadow-sm flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#111820]/55">
                            {card.label}
                          </span>
                          <span
                            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E9E2D5]/65"
                            style={{ color: card.color }}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                        </div>
                        <p className="mt-3 font-heading text-4xl font-semibold text-[#111820]">
                          {card.value}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 rounded-3xl border border-[#C6A66B]/25 bg-white p-6 shadow-sm">
                    <LiveActivityChart data={chartSeries} />
                  </div>
                  <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-6 shadow-sm">
                    <h3 className="font-heading text-xl font-semibold mb-4 text-[#111820]">
                      Recent Activity
                    </h3>
                    {activity.length === 0 ? (
                      <p className="text-sm text-[#111820]/55">No activity recorded yet.</p>
                    ) : (
                      <ul className="divide-y divide-[#111820]/10">
                        {activity.slice(0, 7).map((item, i) => (
                          <li key={i} className="py-3 flex items-start gap-3 text-sm">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#111820] text-[#E8CE94] font-heading text-xs font-semibold">
                              {getCleanInitials(item.employee_name)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs leading-snug text-[#111820]">
                                <span className="font-semibold">{formatDisplayName(item.employee_name)}</span>{' '}
                                <span className="text-[#111820]/65">{item.label.toLowerCase()}</span>
                              </p>
                              <p className="text-[11px] text-[#111820]/45 mt-0.5">
                                {new Date(item.timestamp).toLocaleString()}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-10 text-center text-sm text-[#111820]/60">
                Unable to load dashboard stats. Check the error banner above and click Refresh.
              </div>
            )}
          </div>
        )}

        {/* TAB 2: EMPLOYEES */}
        {tab === 'employees' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-3 flex-1">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#111820]/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search employee, designation, or gift..."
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
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C6A66B]/60 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#111820] hover:bg-[#E9E2D5]/50 cursor-pointer"
                >
                  <Upload className="h-4 w-4 text-[#C6A66B]" />
                  <span>Bulk Add</span>
                </button>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#111820] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] hover:bg-[#1E2936] cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-[#C6A66B]" />
                  <span>Add Employee</span>
                </button>
              </div>
            </div>

            {filteredEmployees.length === 0 ? (
              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-12 text-center text-sm text-[#111820]/60">
                No employees found. Click “Add Employee” to get started.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-[#C6A66B]/25 bg-white shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#111820]/10 bg-[#E9E2D5]/55 text-[11px] uppercase tracking-wider text-[#111820]/65">
                    <tr>
                      <th className="px-5 py-4">Employee</th>
                      <th className="px-5 py-4">Code</th>
                      <th className="px-5 py-4">Private Gift</th>
                      <th className="px-5 py-4">Scan Status</th>
                      <th className="px-5 py-4">Message Status</th>
                      <th className="px-5 py-4">Gift Handover</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111820]/10">
                    {filteredEmployees.map((emp) => {
                      const handoverStatus: GiftHandoverStatus =
                        emp.gift_handover?.status || 'assigned';
                      const scanStatus = emp.qr_token?.first_scanned_at
                        ? `Scanned (${emp.qr_token.scan_count || 1}×)`
                        : 'Not Scanned';
                      const msgStatus = emp.message ? emp.message.status : 'Not Submitted';
                      return (
                        <tr key={emp.id} className="hover:bg-[#F7F5F0]/60">
                          <td className="px-5 py-4">
                            <p className="font-semibold text-[#111820]">{formatDisplayName(emp.full_name)}</p>
                            <p className="text-xs text-[#111820]/55">{emp.designation}</p>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-lg bg-[#111820] px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#E8CE94]">
                              {emp.pickup_code || '—'}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-medium text-[#111820]">
                              {emp.gift?.gift_name || '—'}
                            </p>
                            {emp.gift?.gift_price && (
                              <p className="text-xs text-[#9E7E43]">{emp.gift.gift_price}</p>
                            )}
                          </td>
                          <td className="px-5 py-4 text-xs">{scanStatus}</td>
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-full bg-[#E9E2D5] px-2.5 py-1 text-[11px] font-medium capitalize text-[#111820]">
                              {msgStatus}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${HANDOVER_BADGE[handoverStatus]}`}
                            >
                              {HANDOVER_LABEL[handoverStatus]}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => setDetailEmp(emp)}
                              className="inline-flex p-2 text-[#111820]/60 hover:text-[#111820] cursor-pointer"
                              title="View Details"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {emp.qr_token?.token && (
                              <a
                                href={`/surprise/${emp.qr_token.token}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex p-2 text-[#111820]/60 hover:text-[#C6A66B]"
                                title="Open Employee Page"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openDuplicateModal(emp)}
                              className="inline-flex p-2 text-[#9E7E43] hover:text-[#111820] cursor-pointer"
                              title="Add another card / gift for this person"
                            >
                              <CopyPlus className="h-4 w-4" />
                            </button>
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

        {/* TAB 3: PRIVATE GIFT ASSIGNMENTS & PHYSICAL HANDOVER */}
        {tab === 'gifts' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C6A66B]/30 bg-[#111820] px-5 py-4 text-[#F7F5F0]">
              <p className="text-xs sm:text-sm text-[#E8CE94]">
                Private Admin-Only View — Employees never see assigned gift names, descriptions, prices, or images.
              </p>
              <div className="flex items-center gap-2">
                <select
                  value={giftFilter}
                  onChange={(e) => setGiftFilter(e.target.value as 'all' | GiftHandoverStatus)}
                  className="rounded-lg bg-white/10 border border-[#C6A66B]/40 px-3 py-1.5 text-xs text-[#F7F5F0] focus:outline-none"
                >
                  <option value="all" className="text-[#111820]">All Statuses</option>
                  <option value="assigned" className="text-[#111820]">Assigned</option>
                  <option value="ready_for_handover" className="text-[#111820]">Ready for Handover</option>
                  <option value="handed_over" className="text-[#111820]">Handed Over</option>
                </select>
                {settings?.enable_handover_sound && (
                  <button
                    type="button"
                    onClick={() => setHandoverMuted((m) => !m)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A66B]/40 px-3 py-1.5 text-xs text-[#E8CE94] cursor-pointer"
                    title={handoverMuted ? 'Unmute handover chime' : 'Mute handover chime'}
                  >
                    {handoverMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{handoverMuted ? 'Muted' : 'Chime On'}</span>
                  </button>
                )}
              </div>
            </div>

            {filteredGifts.length === 0 ? (
              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-10 text-center text-sm text-[#111820]/60">
                No gift assignments match this filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredGifts.map((emp) => {
                  const status: GiftHandoverStatus = emp.gift_handover?.status || 'assigned';
                  const previewImg = emp.gift?.signed_image_url || '';
                  return (
                    <div
                      key={emp.id}
                      className="rounded-3xl border border-[#C6A66B]/25 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-heading text-xl font-semibold text-[#111820] truncate">
                              {formatDisplayName(emp.full_name)}
                            </p>
                            <p className="text-xs text-[#111820]/55">
                              {emp.designation}
                              {emp.pickup_code && (
                                <span className="ml-2 font-semibold text-[#9E7E43]">• {emp.pickup_code}</span>
                              )}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${HANDOVER_BADGE[status]}`}
                          >
                            {HANDOVER_LABEL[status]}
                          </span>
                        </div>

                        {previewImg && (
                          <img
                            src={previewImg}
                            alt={emp.gift?.gift_name || 'Gift'}
                            className="h-32 w-full rounded-2xl object-cover border border-[#111820]/10"
                          />
                        )}

                        <div className="rounded-2xl bg-[#F7F5F0] p-3.5 border border-[#C6A66B]/20">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="font-semibold text-sm text-[#111820]">
                              {emp.gift?.gift_name || 'No gift assigned'}
                            </p>
                            {emp.gift?.gift_price && (
                              <span className="text-xs font-semibold text-[#9E7E43]">
                                {emp.gift.gift_price}
                              </span>
                            )}
                          </div>
                          {emp.gift?.gift_description && (
                            <p className="mt-1 text-xs text-[#111820]/65">
                              {emp.gift.gift_description}
                            </p>
                          )}
                          {emp.gift_handover?.handed_over_at && (
                            <p className="mt-2 text-[11px] text-emerald-700">
                              Handed over {new Date(emp.gift_handover.handed_over_at).toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#111820]/10">
                        <select
                          value={status}
                          onChange={(e) =>
                            handleHandoverStatus(emp.id, e.target.value as GiftHandoverStatus)
                          }
                          className="flex-1 rounded-xl border border-[#111820]/15 bg-white px-3 py-2 text-xs focus:border-[#C6A66B] focus:outline-none"
                        >
                          <option value="assigned">Assigned</option>
                          <option value="ready_for_handover">Ready for Handover</option>
                          <option value="handed_over">Handed Over</option>
                        </select>
                        {status !== 'handed_over' && (
                          <button
                            type="button"
                            onClick={() => handleHandoverStatus(emp.id, 'handed_over')}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                            <span>Hand Over</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setGiftModalEmp(emp);
                            setGiftModalError('');
                            setGiftForm({
                              gift_name: emp.gift?.gift_name || '',
                              gift_description: emp.gift?.gift_description || '',
                              gift_price: emp.gift?.gift_price || '',
                              gift_image_url: emp.gift?.gift_image_url || '',
                            });
                          }}
                          className="rounded-xl border border-[#111820]/15 p-2 text-[#111820]/70 hover:border-[#C6A66B] hover:text-[#111820] cursor-pointer"
                          title="Edit gift details"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: QR CODES */}
        {tab === 'qr' && (
          <AdminQrSheet
            employees={employees}
            settings={settings}
            onRegenerate={handleRegenerateQr}
            onUploadLogo={uploadAndSaveLogoFile}
          />
        )}

        {/* TAB 5: MESSAGES MODERATION */}
        {tab === 'messages' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#C6A66B]/30 bg-white px-5 py-3.5 text-xs text-[#111820]/75">
              New employee messages are <strong>published directly</strong> to the public Message Wall (no approval required). You can still edit, hide, reject, or delete any message below.
            </div>
            {messages.length === 0 ? (
              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-10 text-center text-sm text-[#111820]/60">
                No employee messages submitted yet.
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-[#C6A66B]/25 bg-white p-5 shadow-sm flex flex-col gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-xl font-semibold text-[#111820]">
                          {m.employee_name}
                        </span>
                        <span className="text-xs text-[#9E7E43]">{m.designation}</span>
                        <span className="rounded-full bg-[#E9E2D5] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#111820]">
                          {m.status}
                        </span>
                        <span className="text-[11px] text-[#111820]/45">
                          {new Date(m.created_at).toLocaleString()}
                        </span>
                      </div>

                      {editingMsgId === m.id ? (
                        <div className="mt-3 space-y-2">
                          <textarea
                            rows={3}
                            maxLength={300}
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            className="w-full rounded-xl border border-[#C6A66B] bg-[#F7F5F0] px-3.5 py-2.5 text-sm focus:outline-none"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveMessageEdit(m.id)}
                              className="rounded-lg bg-[#111820] px-4 py-1.5 text-xs font-medium text-[#F7F5F0] cursor-pointer"
                            >
                              Save Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingMsgText('');
                              }}
                              className="rounded-lg border border-[#111820]/20 px-4 py-1.5 text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-[#111820]/85 italic">“{m.message}”</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(m.id);
                          setEditingMsgText(m.message);
                        }}
                        className="rounded-lg border border-[#111820]/15 p-1.5 text-[#111820]/70 hover:border-[#C6A66B] cursor-pointer"
                        title="Edit message"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(m.id)}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete message"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 6: LIVE TRACKING */}
        {tab === 'tracking' && (
          <div className="space-y-6">
            <div className="overflow-x-auto rounded-3xl border border-[#C6A66B]/25 bg-white shadow-sm">
              <div className="px-6 py-4 border-b border-[#111820]/10">
                <h2 className="font-heading text-xl font-semibold text-[#111820]">
                  Employee Engagement & Physical Handover Matrix
                </h2>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="bg-[#E9E2D5]/55 text-[11px] uppercase tracking-wider text-[#111820]/65">
                  <tr>
                    <th className="px-5 py-3.5">Employee</th>
                    <th className="px-5 py-3.5">Scans</th>
                    <th className="px-5 py-3.5">First Scanned</th>
                    <th className="px-5 py-3.5">Last Scanned</th>
                    <th className="px-5 py-3.5">Message</th>
                    <th className="px-5 py-3.5">Gift Handover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#111820]/10">
                  {employees.map((emp) => {
                    const handoverStatus: GiftHandoverStatus =
                      emp.gift_handover?.status || 'assigned';
                    return (
                      <tr key={emp.id}>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold">{formatDisplayName(emp.full_name)}</p>
                          <p className="text-xs text-[#111820]/50">
                            {emp.designation}
                            {emp.pickup_code && ` • ${emp.pickup_code}`}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold">
                          {emp.qr_token?.scan_count || 0}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#111820]/65">
                          {emp.qr_token?.first_scanned_at
                            ? new Date(emp.qr_token.first_scanned_at).toLocaleString()
                            : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#111820]/65">
                          {emp.qr_token?.last_scanned_at
                            ? new Date(emp.qr_token.last_scanned_at).toLocaleString()
                            : '—'}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex rounded-full bg-[#E9E2D5] px-2.5 py-0.5 text-[11px] capitalize">
                            {emp.message ? emp.message.status : 'Not Submitted'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] ${HANDOVER_BADGE[handoverStatus]}`}
                          >
                            {HANDOVER_LABEL[handoverStatus]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {employees.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-sm text-[#111820]/55">
                        No employees added yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-6 shadow-sm">
              <h3 className="font-heading text-xl font-semibold text-[#111820] mb-4">
                Recent Scan Audit Log
              </h3>
              {scanLogs.length === 0 ? (
                <p className="text-sm text-[#111820]/55">No QR scans logged yet.</p>
              ) : (
                <ul className="divide-y divide-[#111820]/10 max-h-96 overflow-y-auto">
                  {scanLogs.map((log) => (
                    <li
                      key={log.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#111820]">{log.employee_name}</span>{' '}
                        <span className="text-[#9E7E43]">({log.designation})</span>
                      </div>
                      <span className="text-[#111820]/50">
                        {new Date(log.scanned_at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* TAB 7: SETTINGS */}
        {tab === 'settings' &&
          (settings ? (
            <form onSubmit={handleSaveSettings} className="max-w-3xl space-y-6">
              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-6 space-y-5 shadow-sm">
                <h3 className="font-heading text-xl font-semibold">Company Branding</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65 mb-1.5">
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
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65 mb-1.5">
                      Company Logo
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 rounded-xl border border-[#111820]/15 px-4 py-2.5 text-xs font-medium cursor-pointer hover:border-[#C6A66B]">
                        <Upload className="h-4 w-4 text-[#C6A66B]" />
                        <span>{uploadingLogo ? 'Uploading...' : settings.logo_url ? 'Replace Logo' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>
                      {settings.logo_url && (
                        <>
                          <img
                            src={settings.logo_url}
                            alt="Logo preview"
                            className="h-9 w-auto object-contain rounded border border-[#111820]/10 p-0.5 bg-[#111820]"
                          />
                          <button
                            type="button"
                            onClick={() => setSettings({ ...settings, logo_url: '' })}
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-6 space-y-4 shadow-sm">
                <h3 className="font-heading text-xl font-semibold">Copy & Headings</h3>
                {[
                  { key: 'new_year_title', label: 'New Year Heading' },
                  { key: 'welcome_heading', label: 'Welcome Heading' },
                  { key: 'welcome_description', label: 'Welcome Description' },
                  { key: 'default_greeting', label: 'Default Greeting' },
                  { key: 'celebration_heading', label: 'Celebration / Gift Section Heading' },
                  { key: 'celebration_description', label: 'Celebration Description' },
                  { key: 'claim_form_heading', label: 'Message Form Heading' },
                  { key: 'claim_button_text', label: 'Message Submit Button Text' },
                  { key: 'success_screen_message', label: 'Success Message' },
                  { key: 'message_wall_heading', label: 'Public Message Wall Heading' },
                  { key: 'message_wall_subtitle', label: 'Public Message Wall Subtitle' },
                  { key: 'footer_text', label: 'Footer Text' },
                ].map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65 mb-1">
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

              <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-6 space-y-4 shadow-sm">
                <h3 className="font-heading text-xl font-semibold">
                  Theme Colors, Typography & Sound
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { key: 'theme_primary', label: 'Primary' },
                    { key: 'theme_background', label: 'Background' },
                    { key: 'theme_accent', label: 'Accent' },
                    { key: 'theme_surface', label: 'Surface' },
                    { key: 'theme_sage', label: 'Sage' },
                  ].map((c) => (
                    <div key={c.key}>
                      <label className="block text-[10px] uppercase tracking-wider text-[#111820]/60 mb-1">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65 mb-1">
                      Heading Font
                    </label>
                    <input
                      type="text"
                      value={settings.font_heading || 'Poppins'}
                      onChange={(e) => setSettings({ ...settings, font_heading: e.target.value })}
                      className="w-full rounded-xl border border-[#111820]/15 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65 mb-1">
                      Body Font
                    </label>
                    <input
                      type="text"
                      value={settings.font_body || 'Calibri'}
                      onChange={(e) => setSettings({ ...settings, font_body: e.target.value })}
                      className="w-full rounded-xl border border-[#111820]/15 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-6 pt-2">
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.enable_animations}
                      onChange={(e) =>
                        setSettings({ ...settings, enable_animations: e.target.checked })
                      }
                    />
                    <span>Enable Celebration Animations</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.enable_music}
                      onChange={(e) => setSettings({ ...settings, enable_music: e.target.checked })}
                    />
                    <span>Optional Background Music (Off by Default)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.enable_handover_sound)}
                      onChange={(e) =>
                        setSettings({ ...settings, enable_handover_sound: e.target.checked })
                      }
                    />
                    <span>Admin Gift Handover Chime</span>
                  </label>
                </div>

                <div className="space-y-3">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/65">
                    Background Music (Upload Audio File or Paste URL)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 rounded-xl border border-[#C6A66B]/60 bg-[#F7F5F0] px-4 py-2.5 text-xs font-semibold text-[#111820] hover:border-[#C6A66B] cursor-pointer">
                      <Music2 className="h-4 w-4 text-[#C6A66B]" />
                      <span>{uploadingMusic ? 'Uploading...' : settings.music_url ? 'Replace Music File' : 'Upload Music (MP3 / WAV)'}</span>
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.ogg,.m4a"
                        onChange={handleMusicUpload}
                        className="hidden"
                      />
                    </label>
                    {settings.music_url && (
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, music_url: '', enable_music: false })}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Remove Music
                      </button>
                    )}
                  </div>
                  {settings.music_url && (
                    <audio controls src={settings.music_url} className="w-full h-9" />
                  )}
                  <input
                    type="url"
                    placeholder="Or paste direct audio URL (https://example.com/celebration.mp3)"
                    value={settings.music_url || ''}
                    onChange={(e) => setSettings({ ...settings, music_url: e.target.value })}
                    className="w-full rounded-xl border border-[#111820]/15 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {settingsError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700"
                >
                  {settingsError}
                </div>
              )}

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
          ) : (
            <div className="rounded-3xl border border-[#C6A66B]/25 bg-white p-10 text-center text-sm text-[#111820]/60">
              Portal settings row not found. Ensure <code>001_initial_schema.sql</code> and <code>002_update_schema.sql</code> have been run.
            </div>
          ))}
      </main>

      {/* Bulk Add Employees Modal */}
      {bulkModalOpen && (
        <BulkEmployeeModal
          authHeaders={authHeaders}
          onClose={() => setBulkModalOpen(false)}
          onUnauthorized={handleUnauthorized}
          onImported={() => loadAll(token)}
          onViewQrCodes={() => setTab('qr')}
        />
      )}

      {/* Add/Edit Employee Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#F7F5F0] p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto border border-[#C6A66B]/35">
            <h3 className="font-heading text-2xl font-semibold">
              {editingEmp ? 'Edit Employee & Private Gift' : 'Add Employee'}
            </h3>
            <p className="mt-1 text-xs text-[#9E7E43]">
              Gift details remain private inside the admin console and are never shown to the employee.
            </p>
            <form onSubmit={handleSaveEmployee} className="mt-5 space-y-3.5">
              <div className="flex gap-2">
                <select
                  aria-label="Title"
                  value={
                    /^(Mr|Miss|Mrs|Ms|Dr)\.?\s+/i.test(formState.full_name)
                      ? (formState.full_name.match(/^(Mr|Miss|Mrs|Ms|Dr)/i)?.[1] || 'Mr')
                      : ''
                  }
                  onChange={(e) => {
                    const title = e.target.value;
                    const bare = formState.full_name.replace(/^(Mr|Miss|Mrs|Ms|Dr)\.?\s+/i, '').trim();
                    setFormState({
                      ...formState,
                      full_name: title ? (bare ? `${title} ${bare}` : `${title} `) : bare,
                    });
                  }}
                  className="rounded-xl border border-[#111820]/15 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Title</option>
                  <option value="Mr">Mr</option>
                  <option value="Miss">Miss</option>
                  <option value="Mrs">Mrs</option>
                  <option value="Ms">Ms</option>
                  <option value="Dr">Dr</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Full Name (e.g. Mr Bilal Yousaf or Miss Sara Ali)"
                  value={formState.full_name}
                  onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                  className="flex-1 rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
                />
              </div>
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
                placeholder="Private Assigned Gift Name"
                value={formState.gift_name}
                onChange={(e) => setFormState({ ...formState, gift_name: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Gift Price (private, optional)"
                  value={formState.gift_price}
                  onChange={(e) => setFormState({ ...formState, gift_price: e.target.value })}
                  className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
                />
                <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-3 py-2.5 text-xs font-medium cursor-pointer hover:border-[#C6A66B]">
                  <Upload className="h-3.5 w-3.5 text-[#C6A66B]" />
                  <span>{uploadingGiftImg ? 'Uploading...' : 'Private Gift Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const ref = await uploadPrivateGiftImage(file);
                        if (ref) setFormState({ ...formState, gift_image_url: ref });
                      } catch (err) {
                        setModalError(err instanceof Error ? err.message : 'Image upload failed.');
                      }
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={2}
                placeholder="Gift Description (private, optional)"
                value={formState.gift_description}
                onChange={(e) => setFormState({ ...formState, gift_description: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />

              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700"
                >
                  {modalError}
                </div>
              )}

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
                  className="rounded-xl bg-[#111820] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] disabled:opacity-60 cursor-pointer"
                >
                  {savingEmp ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Gift Only Modal */}
      {giftModalEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#F7F5F0] p-6 sm:p-8 shadow-2xl border border-[#C6A66B]/35">
            <h3 className="font-heading text-2xl font-semibold">
              Gift Assignment — {giftModalEmp.full_name}
            </h3>
            <form onSubmit={handleSaveGiftOnly} className="mt-5 space-y-3.5">
              <input
                type="text"
                required
                placeholder="Gift Name"
                value={giftForm.gift_name}
                onChange={(e) => setGiftForm({ ...giftForm, gift_name: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <input
                type="text"
                placeholder="Gift Price (private, optional)"
                value={giftForm.gift_price}
                onChange={(e) => setGiftForm({ ...giftForm, gift_price: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Gift Description (private, optional)"
                value={giftForm.gift_description}
                onChange={(e) => setGiftForm({ ...giftForm, gift_description: e.target.value })}
                className="w-full rounded-xl border border-[#111820]/15 bg-white px-4 py-2.5 text-sm"
              />
              <label className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#111820]/15 bg-white px-3 py-2.5 text-xs font-medium cursor-pointer hover:border-[#C6A66B]">
                <Upload className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>{uploadingGiftImg ? 'Uploading...' : 'Upload Private Gift Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const ref = await uploadPrivateGiftImage(file);
                      if (ref) setGiftForm({ ...giftForm, gift_image_url: ref });
                    } catch (err) {
                      setGiftModalError(err instanceof Error ? err.message : 'Image upload failed.');
                    }
                  }}
                />
              </label>

              {giftModalError && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
                  {giftModalError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setGiftModalEmp(null)}
                  className="rounded-xl border border-[#111820]/15 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGift}
                  className="rounded-xl bg-[#111820] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#F7F5F0] disabled:opacity-60 cursor-pointer"
                >
                  {savingGift ? 'Saving...' : 'Save Gift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Details Modal */}
      {detailEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#F7F5F0] p-6 sm:p-8 shadow-2xl border border-[#C6A66B]/35 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-heading text-2xl font-semibold">{detailEmp.full_name}</h3>
                <p className="text-xs uppercase tracking-wider text-[#9E7E43]">
                  {detailEmp.designation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailEmp(null)}
                className="rounded-lg p-1 hover:bg-black/5 cursor-pointer"
                aria-label="Close details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="rounded-2xl bg-white p-3.5 border border-[#111820]/10">
                <p className="text-[10px] uppercase tracking-wider text-[#111820]/50">Greeting</p>
                <p className="mt-1 italic">{detailEmp.personalized_greeting || 'Uses default greeting'}</p>
              </div>
              <div className="rounded-2xl bg-white p-3.5 border border-[#111820]/10">
                <p className="text-[10px] uppercase tracking-wider text-[#111820]/50">Private Assigned Gift</p>
                <p className="mt-1 font-semibold">{detailEmp.gift?.gift_name || '—'}</p>
                {detailEmp.gift?.gift_price && <p className="text-xs text-[#9E7E43]">{detailEmp.gift.gift_price}</p>}
                {detailEmp.gift?.gift_description && <p className="text-xs text-[#111820]/70 mt-1">{detailEmp.gift.gift_description}</p>}
              </div>
              <div className="rounded-2xl bg-white p-3.5 border border-[#111820]/10">
                <p className="text-[10px] uppercase tracking-wider text-[#111820]/50">QR & Message Status</p>
                <p className="mt-1 text-xs">
                  Secret Gift Code:{' '}
                  <strong className="text-[#9E7E43]">{detailEmp.pickup_code || '—'}</strong>
                </p>
                <p className="mt-1 text-xs">Scans: {detailEmp.qr_token?.scan_count || 0}</p>
                <p className="text-xs">Message: {detailEmp.message ? `${detailEmp.message.status} — “${detailEmp.message.message}”` : 'Not submitted'}</p>
                <p className="text-xs mt-1">
                  Handover: {HANDOVER_LABEL[detailEmp.gift_handover?.status || 'assigned']}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
