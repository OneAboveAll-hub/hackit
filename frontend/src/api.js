const AUTH_KEY = "agrishield-auth-v1";
const API_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/$/, "");
const CHAT_OVERRIDE = (import.meta.env.VITE_CHAT_URL || "").trim();

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getChatEndpoint() {
  return CHAT_OVERRIDE || `${API_BASE}/api/chat`;
}

export function loadAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.access_token || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuth(session) {
  try {
    if (session) localStorage.setItem(AUTH_KEY, JSON.stringify(session));
    else localStorage.removeItem(AUTH_KEY);
  } catch {
    /* ignore storage failures */
  }
}

export function getToken() {
  return loadAuth()?.access_token || "";
}

async function request(path, { method = "GET", body, auth = true, signal, isForm = false, fullUrl = false } = {}) {
  const url = fullUrl ? path : `${API_BASE}${path}`;
  const headers = {};
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined && !isForm) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new Error("Unable to reach the AgriShield server. Check that the backend is running.");
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth && unauthorizedHandler) {
      saveAuth(null);
      unauthorizedHandler();
    }
    const detail = data?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail) && detail[0]?.msg
          ? detail[0].msg
          : `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

export const api = {
  health: () => request("/api/health", { auth: false }),
  auth: {
    signup: ({ email, password, full_name }) =>
      request("/api/auth/signup", {
        method: "POST",
        auth: false,
        body: { email, password, full_name },
      }),
    login: ({ email, password }) =>
      request("/api/auth/login", {
        method: "POST",
        auth: false,
        body: { email, password },
      }),
    me: () => request("/api/auth/me"),
  },
  farms: {
    list: () => request("/api/farms"),
    create: (data) => request("/api/farms", { method: "POST", body: data }),
    update: (farmId, data) =>
      request(`/api/farms/${encodeURIComponent(farmId)}`, {
        method: "PATCH",
        body: data,
      }),
  },
  activities: {
    list: (farmId) =>
      request(`/api/farms/${encodeURIComponent(farmId)}/activities`),
    create: (farmId, data) =>
      request(`/api/farms/${encodeURIComponent(farmId)}/activities`, {
        method: "POST",
        body: data,
      }),
    update: (farmId, activityId, data) =>
      request(
        `/api/farms/${encodeURIComponent(farmId)}/activities/${encodeURIComponent(activityId)}`,
        { method: "PATCH", body: data },
      ),
    timeline: () => request("/api/activities"),
  },
  weather: {
    get: (target, signal) => {
      const params = new URLSearchParams();
      if (typeof target === "string") {
        params.set("location", target);
      } else if (target?.lat != null && target?.lon != null) {
        params.set("lat", String(target.lat));
        params.set("lon", String(target.lon));
        if (target.label) params.set("label", target.label);
      } else if (target?.location) {
        params.set("location", target.location);
      }
      params.set("t", String(Date.now()));
      return request(`/api/weather?${params.toString()}`, {
        auth: false,
        signal,
      });
    },
  },
  cropCare: {
    assess: (payload) =>
      request("/api/crop-care", { method: "POST", body: payload }),
  },
  disease: {
    analyze: (fileOrBlob, cropType, farmId) => {
      const form = new FormData();
      const filename =
        fileOrBlob?.name ||
        (fileOrBlob?.type === "image/png"
          ? "crop.png"
          : fileOrBlob?.type === "image/webp"
            ? "crop.webp"
            : "crop.jpg");
      form.append("image", fileOrBlob, filename);
      form.append("crop_type", cropType);
      if (farmId) form.append("farm_id", farmId);
      return request("/api/disease-analysis", {
        method: "POST",
        body: form,
        isForm: true,
      });
    },
  },
  chat: {
    send: (payload, signal) =>
      request(getChatEndpoint(), {
        method: "POST",
        body: payload,
        signal,
        fullUrl: true,
      }),
  },
};
