export const API_BASE = import.meta.env.VITE_SOCKET_URL || '';

export const apiUrl = (path) => `${API_BASE}${path}`;
