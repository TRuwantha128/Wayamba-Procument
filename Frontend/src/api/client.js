import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";

console.log("🌐 API Client initialized with base URL:", API_BASE_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  // If Authorization already set (e.g. by adminApi), don't overwrite it
  if (config.headers.Authorization) {
    return config;
  }

  const token = sessionStorage.getItem("token");
  const user = sessionStorage.getItem("user");

  console.log("🔑 [REQUEST INTERCEPTOR]", {
    url: config.url,
    method: config.method.toUpperCase(),
    hasToken: !!token,
    tokenLength: token ? token.length : 0,
    hasUser: !!user,
  });

  if (!token) {
    console.warn("⚠️  WARNING: No token in sessionStorage!");
    console.log("📦 sessionStorage contents:", {
      keys: Object.keys(sessionStorage),
      token: sessionStorage.getItem("token") ? "exists" : "NOT FOUND",
      user: sessionStorage.getItem("user") ? "exists" : "NOT FOUND",
    });
  } else {
    config.headers.Authorization = `Bearer ${token}`;
    console.log("✅ Authorization header set");
  }

  console.log("📤 Request details:", {
    method: config.method.toUpperCase(),
    url: config.url,
    headers: {
      ...config.headers,
      Authorization: token ? `Bearer ${token.substring(0, 20)}...` : "MISSING",
    },
  });

  return config;
});

api.interceptors.response.use(
  (response) => {
    console.log("📥 Response:", {
      status: response.status,
      url: response.config.url,
      data: response.data,
    });
    return response;
  },
  (error) => {
    const parseError = async () => {
      let message = error.response?.data?.message;
      if (!message && error.response?.data instanceof Blob) {
        try {
          const text = await error.response.data.text();
          const json = JSON.parse(text);
          message = json.message;
        } catch {
          message = "Server error";
        }
      }
      console.error("❌ API Error:", {
        status: error.response?.status,
        message,
        fullError: error.response?.data,
        url: error.config?.url,
      });
    };
    parseError();

    if (error.response?.status === 401) {
  console.error("🔓 Unauthorized (401) - Token invalid or missing");
  const publicPaths = ["/delivery-confirm/", "/admin"];
  const isPublicPath = publicPaths.some((p) =>
    window.location.pathname.startsWith(p)
  );
  if (!isPublicPath) {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    window.location.href = "/login";
  }
}

    return Promise.reject(error);
  },
);

export default api;