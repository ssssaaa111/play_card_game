const guestMode = Boolean(globalThis.document?.querySelector('meta[name="guest-duel"]'));
function defaultAuthServerUrl() {
  if (guestMode) return window.location.origin;
  if (typeof window === "undefined") return "http://127.0.0.1:5178";
  const duelServer = new URLSearchParams(window.location.search).get("duelServer");
  if (duelServer) {
    const url = new URL(duelServer, window.location.href);
    url.protocol = url.protocol === "wss:" ? "https:" : "http:";
    return url.origin;
  }
  return `${window.location.protocol}//${window.location.hostname}:5178`;
}

export class OnlineAuthClient {
  constructor({ baseUrl = defaultAuthServerUrl(), fetchImpl = globalThis.fetch, requestTimeoutMs = 10_000, timers = globalThis } = {}) {
    if (!fetchImpl) throw new Error("Fetch is not available in this environment");
    this.baseUrl = String(baseUrl).replace(/\/$/, "");
    this.fetchImpl = (...args) => fetchImpl(...args);
    this.account = null;
    this.requestTimeoutMs = requestTimeoutMs;
    this.timers = timers;
  }

  async session() {
    if (guestMode) {
      this.account = { id: "guest", handle: "访客", displayName: "决斗者", guest: true };
      return { authenticated: true, account: this.account };
    }
    const data = await this.#request("/auth/session");
    this.account = data.authenticated ? data.account : null;
    return data;
  }

  async login({ handle, password }) {
    const data = await this.#request("/auth/login", { method: "POST", body: { handle, password } });
    this.account = data.account;
    return data;
  }

  async register({ handle, password, displayName }) {
    const data = await this.#request("/auth/register", { method: "POST", body: { handle, password, displayName } });
    this.account = data.account;
    return data;
  }

  async logout() {
    const data = await this.#request("/auth/logout", { method: "POST", body: {} });
    this.account = null;
    return data;
  }

  async #request(path, { method = "GET", body } = {}) {
    const controller = new AbortController();
    let timer;
    try {
      return await Promise.race([
        this.#fetch(path, { method, body, signal: controller.signal }),
        new Promise((_, reject) => { timer = this.timers.setTimeout(() => {
          controller.abort();
          reject(Object.assign(new Error("登录服务响应超时，请检查网络后重试。"), { code: "AUTH_TIMEOUT" }));
        }, this.requestTimeoutMs); })
      ]);
    } finally { this.timers.clearTimeout(timer); }
  }

  async #fetch(path, { method, body, signal }) {
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        signal,
        credentials: "include",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (error) {
      throw new Error(`登录服务暂时无法连接${error?.message ? `：${error.message}` : ""}`);
    }
    let data;
    try { data = await response.json(); } catch { data = {}; }
    if (!response.ok) {
      const error = new Error(data.error?.message || "登录请求失败");
      error.code = data.error?.code || "AUTH_REQUEST_FAILED";
      error.retryAfterSeconds = Number(data.error?.retryAfterSeconds) || Number(response.headers.get("retry-after")) || null;
      throw error;
    }
    return data;
  }
}

export { defaultAuthServerUrl };
