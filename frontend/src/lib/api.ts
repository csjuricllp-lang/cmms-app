import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'https://cmms-app-1-zmfn.onrender.com';

export const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
});

// DEVICE ID: Required for high-fidelity offline sync tracking
let deviceId = localStorage.getItem('deviceId');
if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem('deviceId', deviceId);
}

// REQUEST INTERCEPTOR: Automatically attach token and device context
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    if (deviceId) {
        config.headers['x-device-id'] = deviceId;
    }
    return config;
});

// RESPONSE INTERCEPTOR: Automatic silent token refresh & global error handling
let isRefreshing = false;
let failedQueue: Array<{ resolve: (token: string | null) => void; reject: (err: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
    failedQueue.forEach(prom => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        // --- Maintenance Mode Intercept ---
        if (
            error.response?.status === 503 && 
            error.response?.data?.maintenance === true
        ) {
            const message = error.response.data.message || 'System is down for maintenance.';
            sessionStorage.setItem('maintenanceMessage', message);
            if (window.location.pathname !== '/maintenance') {
                window.location.href = '/maintenance';
            }
            return Promise.reject(error);
        }

        // --- Module Entitlement Forbidden Intercept ---
        if (error.response?.status === 403) {
            const message = error.response.data?.message;
            if (typeof message === 'string' && message.includes('feature requires the following module')) {
                try {
                    axios.get(`${API_URL}/auth/organization`, {
                        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
                    }).then(res => {
                        if (res.data) {
                            const orgStr = localStorage.getItem('organization');
                            const existing = orgStr ? JSON.parse(orgStr) : {};
                            localStorage.setItem('organization', JSON.stringify({ ...existing, ...res.data }));
                            window.dispatchEvent(new Event('organization-modules-updated'));
                        }
                    }).catch(() => {});
                } catch (_) {}
            }
        }

        // A platform admin's "view as" session never refreshes into the admin's
        // own account: when it ends, go back to the Control Center.
        if (error.response?.status === 401 && localStorage.getItem('superAdminToken')) {
            const { endImpersonation } = await import('../features/super-admin/impersonation');
            await endImpersonation('The view-as session ended.');
            return Promise.reject(error);
        }

        // Keep the reason a company was blocked so the login page can show it.
        if (error.response?.status === 401) {
            const reason = error.response?.data?.message;
            if (typeof reason === 'string' && /company|subscription/i.test(reason)) {
                sessionStorage.setItem('loginNotice', reason);
            }
        }

        // --- Auth Token Intercept ---
        if (
            error.response?.status === 401 &&
            !originalRequest._retry &&
            !originalRequest.url?.includes('/auth/login') &&
            !originalRequest.url?.includes('/auth/refresh')
        ) {
            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then(token => {
                        originalRequest.headers.Authorization = 'Bearer ' + token;
                        return api(originalRequest);
                    })
                    .catch(err => {
                        return Promise.reject(err);
                    });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const res = await axios.post(`${API_URL}/auth/refresh`, {}, { withCredentials: true });
                const newToken = res.data?.access_token;
                if (!newToken) throw new Error('No access token returned from refresh');
                
                localStorage.setItem('token', newToken);
                if (res.data.user) {
                    localStorage.setItem('user', JSON.stringify(res.data.user));
                }
                api.defaults.headers.common['Authorization'] = 'Bearer ' + newToken;
                originalRequest.headers['Authorization'] = 'Bearer ' + newToken;
                processQueue(null, newToken);
                return api(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError, null);
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                if (window.location.pathname !== '/login') {
                    window.location.href = '/login';
                }
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }
        return Promise.reject(error);
    }
);
