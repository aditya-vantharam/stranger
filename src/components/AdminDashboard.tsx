import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  LogOut,
  Users,
  Flag,
  Ban,
  Activity,
  Database,
  ArrowLeft,
  PowerOff,
  Trash2,
} from 'lucide-react';
import type {
  ActiveSessionDTO,
  AdminDashboardDTO,
  AdminUserDTO,
  BlockedUserDTO,
  ModerationEventDTO,
  ReportDTO,
  ReportStatus,
} from '../../shared/types';
import { api } from '../lib/api';

interface AdminDashboardProps {
  onBackHome: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type AdminTab = 'overview' | 'reports' | 'blocks' | 'events' | 'sessions';

export function AdminDashboard({ onBackHome, onNotify }: AdminDashboardProps) {
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminUserDTO | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [storageEngine, setStorageEngine] = useState<'mongodb' | 'memory'>('memory');

  // Auth form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardDTO | null>(null);
  const [reports, setReports] = useState<ReportDTO[]>([]);
  const [reportFilter, setReportFilter] = useState<ReportStatus | 'all'>('all');
  const [blocks, setBlocks] = useState<BlockedUserDTO[]>([]);
  const [events, setEvents] = useState<ModerationEventDTO[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionDTO[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Manual ban form
  const [banSessionId, setBanSessionId] = useState('');
  const [banReason, setBanReason] = useState('');

  useEffect(() => {
    let active = true;
    api
      .adminStatus()
      .then((res) => {
        if (!active) return;
        setSetupRequired(res.setupRequired);
        setEnvConfigured(res.envConfigured);
        setStorageEngine(res.storageEngine);
      })
      .catch(() => {
        if (!active) return;
        setAuthError('Could not reach admin server status endpoint.');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(
    async (authToken: string) => {
      setRefreshing(true);
      try {
        const [dash, rpts, blks, evts, sess] = await Promise.all([
          api.adminDashboard(authToken),
          api.adminReports(authToken, reportFilter === 'all' ? undefined : reportFilter),
          api.adminBlocks(authToken),
          api.adminEvents(authToken),
          api.adminSessions(authToken),
        ]);
        setDashboard(dash);
        setReports(rpts.reports);
        setBlocks(blks.blocks);
        setEvents(evts.events);
        setSessions(sess.sessions);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load dashboard data.';
        onNotify('error', message);
        if (message.toLowerCase().includes('session') || message.toLowerCase().includes('auth')) {
          setToken(null);
          setAdmin(null);
        }
      } finally {
        setRefreshing(false);
      }
    },
    [onNotify, reportFilter]
  );

  useEffect(() => {
    if (token) {
      void loadData(token);
    }
  }, [token, loadData]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = setupRequired
        ? await api.adminSetup({ email, password })
        : await api.adminLogin({ email, password });
      setToken(res.token);
      setAdmin(res.admin);
      setSetupRequired(false);
      setPassword('');
      onNotify('success', 'Signed in to StrangerConnect Admin.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleUpdateReport = async (reportId: string, status: ReportStatus) => {
    if (!token) return;
    try {
      await api.adminUpdateReport(token, reportId, { status });
      onNotify('success', `Report marked as ${status}.`);
      await loadData(token);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update report.');
    }
  };

  const handleBanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !banSessionId.trim() || !banReason.trim()) return;
    try {
      await api.adminBanSession(token, {
        sessionId: banSessionId.trim(),
        reason: banReason.trim(),
        durationHours: 168,
      });
      setBanSessionId('');
      setBanReason('');
      onNotify('success', 'Session banned globally for 7 days.');
      await loadData(token);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not ban session.');
    }
  };

  const handleQuickBan = async (sessionId: string, reason: string) => {
    if (!token) return;
    try {
      await api.adminBanSession(token, { sessionId, reason, durationHours: 168 });
      onNotify('success', `Banned session ${sessionId}.`);
      await loadData(token);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not ban session.');
    }
  };

  const handleRemoveBlock = async (blockId: string) => {
    if (!token) return;
    try {
      await api.adminRemoveBlock(token, blockId);
      onNotify('success', 'Block removed.');
      await loadData(token);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not remove block.');
    }
  };

  const handleDisconnect = async (sessionId: string) => {
    if (!token) return;
    try {
      await api.adminDisconnectSession(token, sessionId);
      onNotify('info', `Disconnected session ${sessionId}.`);
      await loadData(token);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not disconnect session.');
    }
  };

  if (statusLoading) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center px-5">
        <p className="text-sm text-slate-400">Checking admin access...</p>
      </div>
    );
  }

  if (!token || !admin) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-5 py-12">
        <button
          type="button"
          onClick={onBackHome}
          className="mb-6 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to StrangerConnect
        </button>

        <div className="sc-panel rounded-2xl p-7 sm:p-8">
          <div className="flex items-center gap-2.5 text-violet-300">
            <ShieldCheck className="h-6 w-6" />
            <h1 className="text-xl font-bold text-white">
              {setupRequired ? 'Set Up Admin Account' : 'Admin Sign In'}
            </h1>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {setupRequired
              ? 'No administrator account is configured yet. Create the initial superadmin password to lock this dashboard. For production, you can also set ADMIN_EMAIL and ADMIN_PASSWORD in .env.'
              : envConfigured
                ? 'Sign in with your server-configured administrator credentials.'
                : 'Sign in to manage safety reports, blocks, and live anonymous sessions.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1 block text-xs font-medium text-slate-300">
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-pw" className="mb-1 block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                id="admin-pw"
                type="password"
                required
                minLength={setupRequired ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={setupRequired ? 'Minimum 8 characters' : 'Enter password'}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            {authError && <p className="text-xs text-rose-400">{authError}</p>}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-sm font-semibold text-white transition-all hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
            >
              {authSubmitting
                ? 'Please wait...'
                : setupRequired
                  ? 'Create Admin Account'
                  : 'Sign In'}
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-500">
            Storage engine: <span className="font-mono text-slate-300">{storageEngine}</span>
          </p>
        </div>
      </div>
    );
  }

  const m = dashboard?.metrics;

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'reports', label: 'Reports', icon: Flag },
    { id: 'blocks', label: 'Blocked Users', icon: Ban },
    { id: 'sessions', label: 'Active Sessions', icon: Users },
    { id: 'events', label: 'Moderation Log', icon: Database },
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={onBackHome}
              className="cursor-pointer hover:text-white"
            >
              StrangerConnect
            </button>
            <span>/</span>
            <span className="text-violet-300">Admin Console</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
            Moderation Dashboard
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Signed in as {admin.email} · Role: {admin.role} · Storage:{' '}
            {dashboard?.storageEngine ?? storageEngine}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData(token)}
            disabled={refreshing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setToken(null);
              setAdmin(null);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0A0F20] p-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-violet-600/25 text-white'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && m && (
        <div className="mt-6 space-y-8">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Total Visitors', value: m.totalVisitors },
              { label: 'Active Users', value: m.activeUsers },
              { label: 'Active Text Chats', value: m.activeTextConversations },
              { label: 'Active Video Chats', value: m.activeVideoConversations },
              { label: 'Active Voice Chats', value: m.activeVoiceConversations },
              { label: 'Users in Queue', value: m.queuedUsers },
              { label: 'Total Reports', value: m.totalReports },
              { label: 'Blocked Users', value: m.blockedUsers },
            ].map((item) => (
              <div key={item.label} className="sc-panel rounded-xl p-5">
                <p className="text-xs text-slate-400">{item.label}</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="sc-panel rounded-2xl p-6">
              <h2 className="text-base font-semibold text-white">Environment Status</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-slate-800/70 pb-2.5">
                  <dt className="text-slate-400">Database Mode</dt>
                  <dd className="font-mono text-xs text-slate-200">
                    {dashboard?.storageEngine === 'mongodb'
                      ? 'MongoDB Connected'
                      : 'In-Memory Fallback (set MONGODB_URI)'}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-800/70 pb-2.5">
                  <dt className="text-slate-400">TURN Relay Server</dt>
                  <dd className="font-mono text-xs text-slate-200">
                    {dashboard?.hasTurnServer ? 'Configured' : 'STUN Only (set TURN_* in .env)'}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-400">Open Reports</dt>
                  <dd className="font-mono text-xs tabular-nums text-violet-300">
                    {m.openReports}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="sc-panel rounded-2xl p-6">
              <h2 className="text-base font-semibold text-white">Recent Moderation Events</h2>
              {events.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">No moderation events recorded yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-800/70 text-xs">
                  {events.slice(0, 5).map((ev) => (
                    <li key={ev.eventId} className="flex items-start justify-between gap-3 py-2.5">
                      <div>
                        <span className="font-medium text-slate-200">
                          {ev.type.replace(/_/g, ' ')}
                        </span>
                        <p className="mt-0.5 text-slate-400">{ev.details}</p>
                      </div>
                      <span className="shrink-0 font-mono tabular-nums text-slate-500">
                        {new Date(ev.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reports Tab */}
      {activeTab === 'reports' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-white">User Reports</h2>
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value as ReportStatus | 'all')}
              className="rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="reviewing">Reviewing</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>

          <div className="sc-panel overflow-x-auto rounded-2xl">
            {reports.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">
                No reports match this filter.
              </p>
            ) : (
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reported Session</th>
                    <th className="px-4 py-3 font-medium">Mode</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium">Details</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {reports.map((r) => (
                    <tr key={r.reportId} className="hover:bg-slate-900/50">
                      <td className="px-4 py-3 font-mono text-slate-200">
                        {r.reportedSessionId}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-300">{r.mode}</td>
                      <td className="px-4 py-3 capitalize text-slate-300">
                        {r.category.replace(/_/g, ' ')}
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-slate-400">
                        {r.description || '—'}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-200">{r.status}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleUpdateReport(r.reportId, 'resolved')}
                            className="cursor-pointer rounded border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-950/50"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateReport(r.reportId, 'dismissed')}
                            className="cursor-pointer rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                          >
                            Dismiss
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleQuickBan(r.reportedSessionId, `Report: ${r.category}`)
                            }
                            className="cursor-pointer rounded border border-rose-500/40 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-950/50"
                          >
                            Ban 7d
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Blocks Tab */}
      {activeTab === 'blocks' && (
        <div className="mt-6 space-y-6">
          <form onSubmit={handleBanSubmit} className="sc-panel rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white">Suspend an Anonymous Session</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={banSessionId}
                onChange={(e) => setBanSessionId(e.target.value)}
                placeholder="Session ID (e.g. sc_...)"
                className="rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
              <input
                type="text"
                required
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Reason for suspension"
                className="rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Ban Session (7 Days)
              </button>
            </div>
          </form>

          <div className="sc-panel overflow-x-auto rounded-2xl">
            {blocks.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">No blocked users yet.</p>
            ) : (
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Blocked Session</th>
                    <th className="px-4 py-3 font-medium">Scope</th>
                    <th className="px-4 py-3 font-medium">By</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {blocks.map((b) => (
                    <tr key={b.blockId} className="hover:bg-slate-900/50">
                      <td className="px-4 py-3 font-mono text-slate-200">{b.blockedSessionId}</td>
                      <td className="px-4 py-3 capitalize text-slate-300">{b.scope}</td>
                      <td className="px-4 py-3 capitalize text-slate-400">{b.blockedBy}</td>
                      <td className="px-4 py-3 text-slate-300">{b.reason}</td>
                      <td className="px-4 py-3 text-right">
                        {admin.role === 'superadmin' && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveBlock(b.blockId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                            Unblock
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Active Sessions Tab */}
      {activeTab === 'sessions' && (
        <div className="mt-6 sc-panel overflow-x-auto rounded-2xl">
          {sessions.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-400">
              No active anonymous sessions connected right now.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Session ID</th>
                  <th className="px-4 py-3 font-medium">Mode</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Language</th>
                  <th className="px-4 py-3 text-right font-medium">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sessions.map((s) => (
                  <tr key={s.socketId} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3 font-mono text-slate-200">{s.sessionId}</td>
                    <td className="px-4 py-3 capitalize text-slate-300">{s.mode}</td>
                    <td className="px-4 py-3 capitalize text-slate-300">{s.status}</td>
                    <td className="px-4 py-3 text-slate-400">{s.language}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDisconnect(s.sessionId)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/40 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-950/50"
                      >
                        <PowerOff className="h-3 w-3" />
                        Disconnect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Events Tab */}
      {activeTab === 'events' && (
        <div className="mt-6 sc-panel overflow-x-auto rounded-2xl">
          {events.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-400">No moderation events yet.</p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Session</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {events.map((ev) => (
                  <tr key={ev.eventId} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-400">
                      {new Date(ev.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-200">
                      {ev.type.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-300">{ev.severity}</td>
                    <td className="px-4 py-3 font-mono text-slate-400">
                      {ev.sessionId || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{ev.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
