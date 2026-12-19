// API Configuration
// Guestbook is a Vercel Function at /api/guestbook (same-origin).
// In development Vite proxies /api to the production deployment.
export const API_ENDPOINTS = {
    GUESTBOOK: '/api/guestbook',
} as const;
