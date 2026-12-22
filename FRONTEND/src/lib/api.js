import axios from "axios";

const defaultApiUrl = `${window.location.protocol}//${window.location.hostname}:8000`;

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || defaultApiUrl
).replace(/\/$/, "");

export const apiUrl = (path) => `${API_BASE_URL}${path}`;

// Global Axios configuration
axios.defaults.withCredentials = true;

let isRefreshing = false;
let failedQueue = [];
let sessionExpiredEmitted = false;

export const resetSessionExpiredFlag = () => {
  sessionExpiredEmitted = false;
};

const emitSessionExpired = () => {
  if (sessionExpiredEmitted) return;
  sessionExpiredEmitted = true;
  window.dispatchEvent(new CustomEvent("nova:session-expired"));
  // Reset after a short window so future logins/expirations work normally
  setTimeout(() => {
    sessionExpiredEmitted = false;
  }, 4000);
};

const processQueue = (error) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

// Single global response interceptor for automatic silent token renewal + clean auto-logout
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) return Promise.reject(error);

    const reqUrl = originalRequest.url || "";
    const isRefreshEndpoint = reqUrl.includes("/api/v1/user/refresh-token");
    const isAuthEndpoint =
      isRefreshEndpoint ||
      reqUrl.includes("/api/v1/user/login") ||
      reqUrl.includes("/api/v1/user/register") ||
      reqUrl.includes("/api/v1/user/password") ||
      reqUrl.includes("/api/v1/user/verify-password") ||
      reqUrl.includes("/api/v1/user/logout");

    // If the refresh endpoint itself returns 401, force clean auto-logout immediately
    if (error.response?.status === 401 && isRefreshEndpoint) {
      emitSessionExpired();
      return Promise.reject(error);
    }

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => axios(originalRequest))
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        await axios.post(
          apiUrl("/api/v1/user/refresh-token"),
          {},
          { withCredentials: true },
        );
        processQueue(null);
        return axios(originalRequest);
      } catch (refreshErr) {
        const isAuthFailure =
          refreshErr?.response?.status === 401 ||
          refreshErr?.response?.status === 403;

        if (isAuthFailure) {
          emitSessionExpired();
        }

        const sessionExpiredError = {
          ...refreshErr,
          config: originalRequest,
          isSessionExpired: isAuthFailure,
          message: isAuthFailure
            ? "Session expired. Please log in again."
            : refreshErr?.message || "Network error. Please retry.",
          response: refreshErr?.response
            ? {
                ...refreshErr.response,
                data: {
                  ...(refreshErr.response.data || {}),
                  message: isAuthFailure
                    ? "Session expired. Please log in again."
                    : refreshErr.response.data?.message ||
                      "Network error. Please retry.",
                },
              }
            : undefined,
        };
        processQueue(sessionExpiredError);
        return Promise.reject(sessionExpiredError);
      } finally {
        isRefreshing = false;
      }
    }

    // Retried request still returned 401 after refresh -> session is definitely invalid
    if (
      error.response?.status === 401 &&
      originalRequest._retry &&
      !isAuthEndpoint
    ) {
      emitSessionExpired();
    }

    return Promise.reject(error);
  },
);
