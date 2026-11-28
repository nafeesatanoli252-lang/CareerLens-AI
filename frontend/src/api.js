const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const TOKEN_STORAGE_KEY = "careerlens_auth_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error("Unable to connect to the backend server. Ensure FastAPI is running on port 8000.");
  }

  let data;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = { detail: text || "Unexpected server response." };
  }

  if (!response.ok) {
    if (response.status === 401 && token) {
      setStoredToken("");
      window.dispatchEvent(new Event("careerlens:unauthorized"));
    }
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d) => d.msg || JSON.stringify(d)).join("; ")
          : "Request failed. Please try again.";
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }

  return data;
}

export const api = {
  getHealth: () => request("/health"),
  register: (payload) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  getMe: () => request("/auth/me"),
  getDashboard: () => request("/dashboard"),

  uploadCV: (file, applyToProfile = true) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("apply_to_profile", applyToProfile ? "true" : "false");
    return request("/upload-cv", { method: "POST", body: formData });
  },
  listCVs: () => request("/cvs"),
  getCV: (cvId) => request(`/cvs/${cvId}`),
  updateCVExtracted: (cvId, payload) =>
    request(`/cvs/${cvId}/extracted`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteCV: (cvId) => request(`/cvs/${cvId}`, { method: "DELETE" }),
  analyzeCV: (extractedText, cvId = null) =>
    request("/analyze-cv", {
      method: "POST",
      body: JSON.stringify({ extracted_text: extractedText, cv_id: cvId }),
    }),

  getProfile: () => request("/profile"),
  updateProfile: (payload) =>
    request("/profile", { method: "PUT", body: JSON.stringify(payload) }),

  listVerifications: () => request("/profiles/verifications"),
  verifyGitHub: (urlOrUsername) =>
    request("/profiles/verify/github", {
      method: "POST",
      body: JSON.stringify({ url_or_username: urlOrUsername }),
    }),
  verifyLinkedIn: (url) =>
    request("/profiles/verify/linkedin", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),
  confirmLinkedIn: (url, confirmed, confirmationNote) =>
    request("/profiles/linkedin/confirm", {
      method: "POST",
      body: JSON.stringify({
        url,
        confirmed,
        confirmation_note: confirmationNote,
      }),
    }),
  verifyPortfolio: (url) =>
    request("/profiles/verify/portfolio", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),

  getSkillGap: (career) =>
    request(`/skills/gap?career=${encodeURIComponent(career)}`),
};
