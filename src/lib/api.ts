import type {
  ActiveSessionDTO,
  AdminDashboardDTO,
  AdminUserDTO,
  AnonymousSessionInfo,
  BlockedUserDTO,
  ChatMode,
  ModerationEventDTO,
  PublicStats,
  ReportCategory,
  ReportDTO,
  ReportStatus,
  RtcConfigResponse,
} from '../../shared/types';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, { ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Request failed.');
  }
  return data as T;
}

export interface SessionCredentials {
  sessionId: string;
  sessionToken: string;
  session: AnonymousSessionInfo;
}

export const api = {
  getStats(): Promise<PublicStats> {
    return request<PublicStats>('/api/stats');
  },

  getRtcConfig(): Promise<RtcConfigResponse> {
    return request<RtcConfigResponse>('/api/rtc-config');
  },

  createSession(payload: {
    mode: ChatMode;
    language: string;
    interests: string[];
    ageConfirmed: true;
  }): Promise<SessionCredentials> {
    return request<SessionCredentials>('/api/session', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitReport(
    creds: { sessionId: string; sessionToken: string },
    payload: {
      reportedSessionId: string;
      roomId?: string;
      mode: ChatMode;
      category: ReportCategory;
      description: string;
    }
  ): Promise<{ ok: boolean; reportId: string; message: string }> {
    return request('/api/reports', {
      method: 'POST',
      headers: {
        'X-Session-Id': creds.sessionId,
        'X-Session-Token': creds.sessionToken,
      },
      body: JSON.stringify(payload),
    });
  },

  blockUser(
    creds: { sessionId: string; sessionToken: string },
    payload: { blockedSessionId: string; reason: string }
  ): Promise<{ ok: boolean; blockId: string; message: string }> {
    return request('/api/blocks', {
      method: 'POST',
      headers: {
        'X-Session-Id': creds.sessionId,
        'X-Session-Token': creds.sessionToken,
      },
      body: JSON.stringify(payload),
    });
  },

  submitContact(payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }): Promise<{ ok: boolean; message: string }> {
    return request('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Admin API (token held strictly in React state memory)
  adminStatus(): Promise<{
    setupRequired: boolean;
    envConfigured: boolean;
    storageEngine: 'mongodb' | 'memory';
  }> {
    return request('/api/admin/status');
  },

  adminSetup(payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; admin: AdminUserDTO }> {
    return request('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminLogin(payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; admin: AdminUserDTO }> {
    return request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminDashboard(token: string): Promise<AdminDashboardDTO> {
    return request('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  adminReports(token: string, status?: ReportStatus): Promise<{ reports: ReportDTO[] }> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/api/admin/reports${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  adminUpdateReport(
    token: string,
    reportId: string,
    payload: { status: ReportStatus; adminNotes?: string }
  ): Promise<{ report: ReportDTO }> {
    return request(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  },

  adminBlocks(token: string): Promise<{ blocks: BlockedUserDTO[] }> {
    return request('/api/admin/blocks', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  adminBanSession(
    token: string,
    payload: { sessionId: string; reason: string; durationHours?: number }
  ): Promise<{ block: BlockedUserDTO; disconnected: boolean }> {
    return request('/api/admin/blocks', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  },

  adminRemoveBlock(token: string, blockId: string): Promise<{ ok: boolean }> {
    return request(`/api/admin/blocks/${encodeURIComponent(blockId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  adminEvents(token: string): Promise<{ events: ModerationEventDTO[] }> {
    return request('/api/admin/events', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  adminSessions(token: string): Promise<{ sessions: ActiveSessionDTO[] }> {
    return request('/api/admin/sessions', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  adminDisconnectSession(token: string, sessionId: string): Promise<{ ok: boolean }> {
    return request(`/api/admin/sessions/${encodeURIComponent(sessionId)}/disconnect`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  },
};
