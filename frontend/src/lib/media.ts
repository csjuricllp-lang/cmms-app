/**
 * Helper to resolve media URLs (images, documents) with API base URL and JWT auth token
 */
export const getAssetImageUrl = (url?: string | null): string | undefined => {
    if (!url) return undefined;
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    
    const token = localStorage.getItem('token');
    const tokenQuery = token ? `token=${encodeURIComponent(token)}` : '';
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');
    
    if (url.startsWith('http://') || url.startsWith('https://')) {
        return url.includes('token=') || !tokenQuery 
            ? url 
            : `${url}${url.includes('?') ? '&' : '?'}${tokenQuery}`;
    }
    
    const path = url.startsWith('/') ? url : `/${url}`;
    return `${base}${path}${tokenQuery ? (path.includes('?') ? `&${tokenQuery}` : `?${tokenQuery}`) : ''}`;
};
