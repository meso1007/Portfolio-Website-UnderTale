// API Configuration
// In production the frontend calls the same-origin /api path, which Vercel
// rewrites to the Fly.io backend (avoids cross-origin/CORS issues on any domain).
const API_BASE_URL = import.meta.env.DEV ? 'https://undertale-api.fly.dev' : '';

export const API_ENDPOINTS = {
    GUESTBOOK: `${API_BASE_URL}/api/guestbook`,
    PROJECTS: `${API_BASE_URL}/api/projects`,
    HEALTH: `${API_BASE_URL}/health`,
} as const;
