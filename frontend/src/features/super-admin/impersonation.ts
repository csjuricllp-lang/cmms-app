import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'https://cmms-app-1-zmfn.onrender.com';

// localStorage keys for the platform admin's own session while they look into a company.
const KEYS = {
  token: 'superAdminToken',
  user: 'superAdminUser',
  organization: 'superAdminOrganization',
  sessionId: 'impersonationSessionId',
  label: 'impersonationLabel',
};

export const isImpersonating = () => Boolean(localStorage.getItem(KEYS.token));
export const impersonationLabel = () => localStorage.getItem(KEYS.label) || '';

/**
 * Switches the browser into an impersonation session returned by
 * POST /system/impersonation/start or /system/support/impersonate/:userId,
 * then opens the company's dashboard.
 */
export async function beginImpersonation(
  data: { token?: string; access_token?: string; session?: { id: string } },
  label: string,
) {
  const token = data.access_token || data.token;
  if (!token) throw new Error('No session was returned.');

  // Keep the admin's own session so "Exit" can return to it.
  if (!isImpersonating()) {
    localStorage.setItem(KEYS.token, localStorage.getItem('token') || '');
    localStorage.setItem(KEYS.user, localStorage.getItem('user') || '');
    localStorage.setItem(KEYS.organization, localStorage.getItem('organization') || '');
  }
  if (data.session?.id) localStorage.setItem(KEYS.sessionId, data.session.id);
  localStorage.setItem(KEYS.label, label);
  localStorage.setItem('token', token);

  // Load who and which company the app should show for this session.
  try {
    const { data: me } = await axios.get(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (me?.user) localStorage.setItem('user', JSON.stringify(me.user));
    if (me?.organization) localStorage.setItem('organization', JSON.stringify(me.organization));
  } catch {
    // The dashboard loads these itself if this fails.
  }
  window.location.href = '/dashboard';
}

/** Ends the session on the server and returns to the Control Center. */
export async function endImpersonation(notice?: string) {
  const adminToken = localStorage.getItem(KEYS.token);
  const sessionId = localStorage.getItem(KEYS.sessionId);
  if (adminToken && sessionId) {
    try {
      await axios.patch(
        `${API_URL}/system/impersonation/${sessionId}/end`,
        {},
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
    } catch {
      // Already ended or expired: nothing more to do.
    }
  }
  if (adminToken) localStorage.setItem('token', adminToken);
  const restore = (key: string, value: string | null) => {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  };
  restore('user', localStorage.getItem(KEYS.user));
  restore('organization', localStorage.getItem(KEYS.organization));
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  if (notice) sessionStorage.setItem('superAdminNotice', notice);
  window.location.href = '/super-admin/organizations';
}
