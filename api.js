(function () {
  const C = window.JD_CONFIG, FN = C.supabaseUrl + "/functions/v1/" + C.functionName, KEY = "jd-app-session", VIEWS = C.supabaseUrl + "/functions/v1/make-server-feb995b4/gallery/view";
  class ApiError extends Error { constructor(status, body) { super(body.error || "failed"); this.status = status; this.code = String(body.error_code || body.error || body.code || "failed"); this.say = body.message && body.error === "invalid" ? body.message : ""; this.field = body.field; } }
  let session = null; try { session = JSON.parse(localStorage.getItem(KEY)); } catch { /* none */ }
  const store = (s) => { session = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* private mode */ } };
  async function call(url, method, body, token, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 20000); let res;
    try { res = await fetch(url, { method, signal: ctl.signal, cache: "no-store", headers: { apikey: C.anonKey, Authorization: "Bearer " + (token || C.anonKey), ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body) }); } catch { throw new ApiError(0, { error: "network" }); } finally { clearTimeout(t); }
    const out = await res.json().catch(() => ({})); if (!res.ok) throw new ApiError(res.status, out); return out;
  }
  const auth = (path, body, token) => call(C.supabaseUrl + "/auth/v1/" + path, "POST", body || {}, token);
  const keep = (r) => store({ access: r.access_token, refresh: r.refresh_token, exp: Date.now() + (r.expires_in || 3600) * 1000 });
  let refreshing = null;
  const refresh = () => (refreshing ??= auth("token?grant_type=refresh_token", { refresh_token: session.refresh }).then(keep, (e) => { if (e.status >= 400 && e.status < 500 && e.status !== 429) { store(null); throw new ApiError(401, {}); } throw e; }).finally(() => { refreshing = null; }));
  async function user(method, path, body, ms) {
    if (!session) throw new ApiError(401, {});
    if (session.exp < Date.now() + 30000) await refresh();
    const go = () => call(FN + path, method, body, session.access, ms);
    try { return await go(); } catch (e) { if (e.status !== 401 || !session) throw e; await refresh(); return go(); }
  }
  window.JDApi = {
    signedIn: () => !!session,
    sendCode: (email) => auth("otp", { email, create_user: true }),
    verifyCode: async (email, token) => keep(await auth("verify", { type: "email", email, token })),
    password: async (email, password) => keep(await auth("token?grant_type=password", { email, password })),
    async signOut() { const t = session && session.access; store(null); if (t) await auth("logout?scope=local", {}, t).catch(() => {}); },
    get: (p) => user("GET", p), post: (p, b) => user("POST", p, b), put: (p, b) => user("PUT", p, b),
    /** Sends one file straight to storage. Give a pilot to store it as that pilot's private ID. */
    upload: async (file, pilot) => {
      const t = await user("POST", pilot ? "/ids/upload" : "/site/upload", { type: file.type, size: file.size, pilot });
      await new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open("PUT", t.upload); x.setRequestHeader("Content-Type", file.type); x.setRequestHeader("cache-control", "max-age=31536000"); x.onload = () => x.status < 300 ? ok() : no(new ApiError(x.status, { error: "invalid", message: x.status === 413 ? "الملف أكبر من المسموح. ارفع الفيديو على يوتيوب أو فيمو وضيف رابطه." : "ما انرفع الملف. جرّب مرة تانية." })); x.onerror = () => no(new ApiError(0, { error: "network" })); x.send(file); });
      return pilot ? t.name : t.url;
    },
    /** The private Drive folder: "list", "thumb" or "take". Copying a video can take a while. */
    drive: (act, id) => user("POST", "/site/drive/" + act, { id }, act === "take" ? 120000 : 30000),
    open: (p, b) => call(FN + p, "POST", b),
    /** How many times each gallery video was opened, counted together with the website. */
    views: async () => (await call(VIEWS + "s", "GET")).views || {},
    view: async (id) => (await call(VIEWS, "POST", { id })).views,
    /** The same public row every website visitor reads. Needs no account and cannot change anything. */
    gallery: async () => { const r = await call(C.supabaseUrl + "/rest/v1/kv_store_feb995b4?key=eq.jd_cms_gallery&select=value", "GET"); const v = Array.isArray(r) && r[0] && r[0].value; return Array.isArray(v) ? v : []; },
  };
})();
