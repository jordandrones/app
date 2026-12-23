(function () {
  const J = window.JD, api = window.JDApi, root = document.getElementById("app"), live = document.getElementById("live");
  const fresh = () => ({ me: null, items: [], site: null, loaded: false, error: "", at: 0, forms: {}, sig: "", busy: false, mail: "", sent: false });
  let S = fresh(), epoch = 0;
  const local = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } };
  // Customer text only ever becomes text nodes, never markup.
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "value") e.value = v; else e.setAttribute(k, v === true ? "" : v); }
    for (const c of kids.flat(4)) if (c !== null && c !== undefined && c !== false) e.append(c); return e;
  }
  const P = { home: "M3 11l9-8 9 8v10h-6v-6H9v6H3z", inbox: "M3 13h5l2 3h4l2-3h5M3 13l3-9h12l3 9v7H3z", plus: "M12 5v14M5 12h14", out: "M15 21h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4M8 17l-5-5 5-5M3 12h12", back: "M9 18l6-6-6-6", sync: "M20 11a8 8 0 1 0-2 6M20 5v6h-6", site: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", staff: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M19 15a6 6 0 0 1 3 6" };
  function icon(n) { const N = "http://www.w3.org/2000/svg", s = document.createElementNS(N, "svg"), p = document.createElementNS(N, "path"); for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: 22, height: 22, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, v); p.setAttribute("d", P[n]); s.append(p); return s; }
  let tt; const toast = (m) => { live.textContent = m; live.className = "toast on"; clearTimeout(tt); tt = setTimeout(() => { live.className = "toast"; }, 3500); };
  const errText = (e) => e.say || (e.code === "suspended" ? "حسابك موقوف. احكي مع المدير." : e.code === "network" ? "ما في اتصال بالسيرفر. تأكد من الإنترنت وجرّب مرة تانية." : e.code === "invalid_credentials" || e.code === "invalid_grant" ? "الإيميل أو كلمة السر غلط." : e.code === "otp_expired" ? "الكود غلط أو خلصت مدته." : e.status === 429 ? "محاولات كتيرة. استنى شوي وجرّب مرة تانية." : e.status === 403 ? "صلاحيتك ما بتسمح بهالخطوة." : e.status === 401 ? "انتهت الجلسة. سجّل دخولك مرة تانية." : "صار خطأ بالسيرفر (" + (e.status || "؟") + "). جرّب بعد شوي.");
  const route = () => (location.hash.slice(2) || "home").split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const go = (...p) => { location.hash = "#/" + p.map(encodeURIComponent).join("/"); };
  const role = () => S.me && S.me.role, isStaff = () => role() && role() !== "customer";
  const KINDS = () => role() === "admin" ? ["booking", "service", "message", "academy"] : role() === "academy" ? ["academy", "booking"] : ["booking", "service", "message"];
  const PUBLIC = ["academy", "student"];

  async function load(quiet) {
    if (S.busy || !api.signedIn()) return; const my = epoch; S.busy = true; const had = S.loaded ? new Set(S.items.map((x) => x.id)) : null;
    try {
      const me = await api.get("/me"); const r = await api.get(me.role === "customer" ? "/my/bookings" : "/requests"); if (my !== epoch) return;
      S.me = me; S.items = r.items.map((x) => (x.title ? x : { ...x, name: J.str(x.raw.name), title: J.serviceLabel(x.raw.service) })); S.loaded = true; S.error = ""; S.at = Date.now();
      const news = had && me.role !== "customer" ? S.items.filter((x) => !had.has(x.id) && x.raw.addedBy !== me.email) : [];
      if (news.length) toast(news.length === 1 ? "وصل " + J.KINDS[news[0].kind] + " من " + news[0].name : "وصل " + news.length + " طلبات جديدة");
    } catch (e) { if (my !== epoch) return; if (e.status === 401 || e.code === "suspended") return leave(errText(e), e.code === "suspended" || isStaff()); S.error = errText(e); } finally { if (my === epoch) S.busy = false; }
    const sig = JSON.stringify([S.me, S.items, S.error]), changed = sig !== S.sig; S.sig = sig;
    if ((!had && !PUBLIC.includes(route()[0])) || (!["book", "staff", "site", "gallery", ...PUBLIC].includes(route()[0]) && (changed || !quiet))) render();
  }
  function leave(msg, staff = isStaff()) { epoch++; const p = api.signOut(); S = fresh(); history.replaceState(null, "", msg ? (staff ? "#/login/staff" : "#/login") : "#/home"); render(); if (msg) toast(msg); return p; }

  // The same text sent again after a lost reply carries the same id, so the server keeps it once.
  const tries = {}, once = (k, f, make) => { const text = JSON.stringify(f); if (!tries[k] || tries[k].text !== text) tries[k] = { text, id: make() }; return tries[k].id; };
  const secret = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");

  const back = (to) => h("button", { class: "link back", type: "button", onclick: to || (() => go("home")) }, icon("back"), "رجوع");
  const H1 = (t) => h("h1", { tabindex: -1 }, t), dim = (t) => h("p", { class: "dim" }, t);
  /** Form helper: keeps typed values across redraws and shows one error next to the button. */
  function form(id, defaults, submitText, build, onsubmit) {
    const f = (S.forms[id] ??= structuredClone(defaults)), err = h("p", { class: "err", role: "alert", hidden: true }), btn = h("button", { class: "btn", type: "submit" }, submitText);
    const wrap = (k, l, el, cls) => { el.id = "f-" + k; el.classList.add("fld"); el.addEventListener("input", () => { f[k] = el.value; el.removeAttribute("aria-invalid"); err.hidden = true; }); return h("div", { class: cls }, h("label", { for: el.id }, l), el); };
    const F = { f, inp: (k, l, p, cls) => wrap(k, l, h("input", { value: f[k], autocomplete: "off", ...p }), cls), area: (k, l) => wrap(k, l, h("textarea", { value: f[k], rows: 3 })), sel: (k, l, opts, ph, cls) => { const e = h("select", k.startsWith("time") ? { dir: "ltr" } : null, ph && h("option", { value: "" }, ph), opts.map(([v, t]) => h("option", { value: v }, t))); e.value = f[k]; return wrap(k, l, e, cls); } };
    const bad = (msg, field) => { err.textContent = msg; err.hidden = false; const el = field && document.getElementById("f-" + field); if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); } };
    return h("form", { class: "grid", novalidate: true, onsubmit: async (ev) => {
      ev.preventDefault(); if (btn.disabled) return; btn.disabled = true; btn.textContent = "لحظة…"; err.hidden = true;
      try { await onsubmit(f, bad); } catch (e) { if (e.status === 401 && api.signedIn() === false && S.me) return leave(errText(e)); if (e.code === "network" && id === "book") load(true); bad(e.code === "network" && (id === "book" || id === "enroll") ? "انقطع الاتصال. اكبس مرة تانية بدون ما تغيّر إشي، والطلب ما رح يتكرر." : errText(e), e.field); }
      finally { btn.disabled = false; btn.textContent = submitText; }
    } }, build(F), err, btn);
  }

  // ---- Visitors
  const brand = () => h("div", { class: "brand" }, h("img", { src: "logo-white.png", alt: "Jordan Drones", width: 880, height: 134 }));
  const choice = (t, s, to) => h("button", { class: "card choice", onclick: to }, h("b", null, t), h("span", null, s));
  const landing = () => [brand(), H1("كيف منقدر نساعدك؟"), choice("احجز خدمة", "تصوير، مسح، فحص أو عرض درون. الدخول بالإيميل.", () => go("login")), choice("معرض أعمالنا", "فيديوهات وصور من شغلنا، بدون تسجيل دخول.", () => go("gallery")), choice("الأكاديمية", "سجّل بدورة بدون إيميل أو كلمة سر.", () => go("academy")), h("button", { class: "link", onclick: () => go("login", "staff") }, "دخول الموظفين")];
  function login(staff) {
    const done = async () => { S.sent = false; S.forms = {}; history.replaceState(null, "", "#/home"); await load(); render(); };
    if (staff) return [back(), H1("دخول الموظفين"), dim("الإيميل وكلمة السر اللي أعطاك إياهم المدير."), form("pw", { email: S.mail, password: "" }, "تسجيل الدخول", (F) => [F.inp("email", "الإيميل", { type: "email", dir: "ltr", autocomplete: "username" }), F.inp("password", "كلمة السر", { type: "password", dir: "ltr", autocomplete: "current-password" })], async (f, bad) => { if (!J.validEmail(f.email)) return bad("اكتب إيميل صحيح.", "email"); if (!f.password) return bad("اكتب كلمة السر.", "password"); await api.password(f.email.trim(), f.password); await done(); })];
    if (S.sent) return [back(() => { S.sent = false; render(); }), H1("اكتب الكود"), dim("بعتنالك كود على " + S.mail + "."), form("code", { code: "" }, "دخول", (F) => F.inp("code", "الكود", { inputmode: "numeric", dir: "ltr", autocomplete: "one-time-code", maxlength: 10 }), async (f, bad) => { const c = J.digits(f.code); if (c.length < 6) return bad("اكتب الكود كامل.", "code"); await api.verifyCode(S.mail, c); await done(); })];
    return [back(), H1("ادخل بإيميلك"), dim("بنبعتلك كود على إيميلك. ما في كلمة سر."), form("mail", { email: S.mail }, "ابعت الكود", (F) => F.inp("email", "الإيميل", { type: "email", dir: "ltr", autocomplete: "email" }), async (f, bad) => { if (!J.validEmail(f.email)) return bad("اكتب إيميل صحيح.", "email"); S.mail = f.email.trim().toLowerCase(); await api.sendCode(S.mail); S.sent = true; S.forms.code = null; delete S.forms.code; render(); })];
  }
  function academy() {
    const mine = local("jd-student", []);
    return [back(), H1("التسجيل بالأكاديمية"), dim("بدون حساب. منتواصل معك على هاتفك لتأكيد الموعد والسعر."), mine.length > 0 && h("button", { class: "link", onclick: () => go("student", mine[0]) }, "شوف حالة تسجيلك"),
      form("enroll", { courseCode: "", name: "", phone: "", experience: "none", message: "" }, "سجّلني", (F) => [F.sel("courseCode", "الدورة *", J.COURSES.map((c) => [c, c]), "اختار دورة…"), F.inp("name", "الاسم *", { autocomplete: "name" }), F.inp("phone", "رقم الهاتف *", { type: "tel", dir: "ltr", placeholder: "07X XXX XXXX", autocomplete: "tel" }), F.sel("experience", "خبرتك", Object.entries(J.EXPERIENCE)), F.area("message", "ملاحظات")], async (f) => { const r = await api.open("/academy/enroll", { ...f, token: once("enroll", f, secret) }); keep("jd-student", [...new Set([r.token, ...local("jd-student", [])])].slice(0, 10)); delete tries.enroll; delete S.forms.enroll; go("student", r.token); })];
  }
  function student(token) {
    const box = h("div", { class: "card pad" }, dim("لحظة…"));
    api.open("/academy/status", { token }).then((r) => box.replaceChildren(h("b", null, "دورة " + r.course), " ", chip(r.status)), (e) => box.replaceChildren(dim(e.status === 404 ? "هالرابط مش صحيح." : errText(e))));
    return [back(), H1("تسجيلك بالأكاديمية"), box, dim("هالصفحة خاصة فيك. احفظ رابطها لترجعلها من جهاز تاني."), h("button", { class: "btn2", onclick: async () => { try { await navigator.clipboard.writeText(location.href); toast("انتسخ الرابط"); } catch { toast("انسخ الرابط من شريط العنوان"); } } }, "انسخ الرابط"), choice("دورة تانية", "سجّل بدورة إضافية.", () => go("academy"))];
  }

  // ---- Shared by customers and staff
  const chip = (s) => h("span", { class: "chip s-" + s }, J.STATUS[s] || s);
  function row(x) {
    const when = x.kind === "booking" ? J.dateText(x.raw.date) + (J.str(x.raw.time) ? "، " + J.str(x.raw.time) : "") : "";
    return h("button", { class: "row", onclick: () => go("item", x.id) }, h("span", { class: "grow" }, h("span", { class: "name" }, isStaff() ? x.name : x.title), isStaff() && h("span", { class: "sub" }, J.KINDS[x.kind] + ": " + x.title), when && h("span", { class: "sub" }, when)), h("span", { class: "side" }, chip(x.status), h("span", { class: "time" }, J.ago(x.created))));
  }
  const list = (xs, empty) => !S.loaded ? h("p", { class: "card pad dim" }, "عم بنحمّل…") : xs.length ? h("div", { class: "card" }, xs.map(row)) : h("p", { class: "card pad dim" }, empty);
  const oops = () => S.error && h("div", { class: "err", role: "alert" }, S.error, h("button", { class: "link", onclick: () => load() }, "جرّب مرة تانية"));
  const top = (sub, t) => h("header", null, h("div", { class: "grow" }, sub && dim(sub), H1(t)), h("button", { class: "ic", "aria-label": "حدّث", onclick: () => load() }, icon("sync")), h("button", { class: "ic", "aria-label": "تسجيل الخروج", onclick: () => leave() }, icon("out")));
  const upcoming = () => { const t = J.iso(new Date()), k = (x) => x.raw.date + String(J.minutes(x.raw.time) ?? 0).padStart(4, "0"); return S.items.filter((x) => x.kind === "booking" && x.status !== "cancelled" && (J.str(x.raw.dateTo) || J.str(x.raw.date)) >= t).sort((a, b) => k(a).localeCompare(k(b))); };
  function home() {
    if (!S.me) return [brand(), oops() || dim("لحظة…"), S.error && h("button", { class: "link", onclick: () => leave() }, "تسجيل الخروج")];
    if (!isStaff()) return [top(S.me.email, "حجوزاتي"), oops(), h("button", { class: "btn", onclick: () => go("book") }, "+ احجز موعد"), list(S.items, "ما عندك حجوزات لسا.")];
    const n = (k) => S.items.filter((x) => x.kind === k && x.status === "new").length, labels = { booking: "حجوزات جديدة", service: "طلبات خدمة", message: "رسائل جديدة", academy: "تسجيلات جديدة" };
    return [top(J.ROLES[role()], "أهلاً " + J.str(S.me.name)), oops(), h("div", { class: "stats" }, KINDS().map((k) => h("button", { class: "card stat", onclick: () => go("inbox", k) }, h("b", null, S.loaded ? String(n(k)) : "–"), h("span", null, labels[k])))), h("button", { class: "btn", onclick: () => go("book") }, "+ حجز جديد"), h("h2", null, "المواعيد الجاية"), list(upcoming().slice(0, 6), "ما في مواعيد جاية.")];
  }
  function inbox(kind) {
    const ks = KINDS(); kind = ks.includes(kind) ? kind : ks[0]; const L = { booking: "الحجوزات", service: "الخدمات", message: "الرسائل", academy: role() === "academy" ? "الطلاب" : "الأكاديمية" };
    return [top("", "الطلبات"), oops(), h("div", { class: "tabs", style: null, "data-n": ks.length }, ks.map((k) => { const c = S.items.filter((x) => x.kind === k && x.status === "new").length; return h("button", { "aria-pressed": String(k === kind), onclick: () => go("inbox", k) }, L[k], h("small", null, c ? c + " جديد" : "—")); })), list(S.items.filter((x) => x.kind === kind), "ما في طلبات هون.")];
  }
  function detail(id) {
    const x = S.items.find((i) => i.id === id); if (!x) return [back(), h("p", { class: "card pad dim" }, S.loaded ? "هالطلب مش موجود." : "عم بنحمّل…"), oops()];
    const dl = h("dl", { class: "card" }, J.details(x).filter(([k]) => isStaff() || k !== "التحقق").map(([k, v, l]) => h("div", null, h("dt", null, k), h("dd", { dir: l ? "ltr" : "auto" }, v))));
    if (!isStaff()) return [back(), H1(x.title), h("p", null, chip(x.status)), dl, dim("منتواصل معك لتأكيد الموعد والسعر. لتعديل الحجز أو إلغائه، احكي معنا.")];
    const tel = J.latin(x.raw.phone).replace(/[^\d+]/g, ""), wa = J.waNumber(x.raw.phone), mail = J.validEmail(x.raw.email) ? J.str(x.raw.email) : "", act = (href, t, out) => href ? h("a", { class: "btn2", href, target: out && "_blank", rel: out && "noopener noreferrer" }, t) : h("span", { class: "btn2 off" }, t);
    return [back(() => go("inbox", x.kind)), dim(J.KINDS[x.kind] + "، " + J.ago(x.created)), H1(x.name), h("div", { class: "acts" }, act(tel && "tel:" + tel, "اتصال"), act(wa && "https://wa.me/" + wa, "واتساب", true), act(mail && "mailto:" + encodeURIComponent(mail).replace("%40", "@"), "إيميل")), dl,
      J.canManage(role(), x) ? [h("h2", null, "الحالة"), h("div", { class: "opts" }, J.statuses(x.kind).map((s) => h("button", { class: "btn2", "aria-pressed": String(s === x.status), onclick: async (ev) => { if (s === x.status) return; const all = ev.currentTarget.parentNode.querySelectorAll("button"); all.forEach((b) => { b.disabled = true; }); try { await api.put("/requests/status", { id: x.id, status: s }); x.status = s; toast("انحفظت الحالة: " + J.STATUS[s]); } catch (e) { if (e.status === 401) return leave(errText(e)); toast(errText(e)); } if (route()[0] === "item") render(); } }, J.STATUS[s])))] : h("p", null, chip(x.status))];
  }
  function book() {
    const staff = isStaff(), opts = J.SERVICES.filter((s) => staff ? J.canBook(role(), s.v) : s.v !== J.ACADEMY), times = J.TIMES.map((t) => [t, t]), t = J.iso(new Date());
    return [back(), H1(staff ? "حجز جديد" : "احجز موعد"), dim(staff ? "السعر بتتفقوا عليه مع الزبون." : "اختار الخدمة والموعد. بعدها منتواصل معك لتأكيد الموعد والسعر."),
      form("book", { service: opts.length === 1 ? opts[0].v : "", course: "", location: "", droneType: "any", date: "", dateTo: "", time: "", timeTo: "", name: "", phone: "", email: "", note: "" }, staff ? "احفظ الحجز" : "ابعت طلب الحجز", (F) => {
        const s = J.svcOf(F.f.service) || {}, svc = F.sel("service", "الخدمة *", opts.map((x) => [x.v, x.l]), opts.length > 1 && "اختار خدمة…"); svc.querySelector("select").addEventListener("change", () => { render(); document.getElementById("f-service").focus(); });
        return [svc, s.course && F.sel("course", "الدورة *", J.COURSES.map((c) => [c, c]), "اختار دورة…"), s.place && F.inp("location", "الموقع *", { placeholder: "المنطقة أو العنوان" }), s.drone && F.sel("droneType", "نوع الدرون", Object.entries(J.DRONES)), F.inp("date", "من تاريخ *", { type: "date", min: t }, "half"), F.inp("dateTo", "لتاريخ (اختياري)", { type: "date", min: t }, "half"), F.sel("time", "من الساعة *", times, "—", "half"), F.sel("timeTo", "للساعة (اختياري)", times, "—", "half"), F.inp("name", staff ? "اسم الزبون *" : "اسمك *"), F.inp("phone", "رقم الهاتف *", { type: "tel", dir: "ltr", placeholder: "07X XXX XXXX" }), staff && F.inp("email", "الإيميل (اختياري)", { type: "email", dir: "ltr" }), F.area("note", "ملاحظات")];
      }, async (f, bad) => { const e = J.bookingError(f, [], J.iso(new Date()), !staff); if (e) return bad(e[1], e[0]); const r = await api.post(staff ? "/requests/bookings" : "/my/bookings", { ...f, requestId: once("book", f, () => crypto.randomUUID()) }); delete tries.book; delete S.forms.book; await load(true); toast(staff ? "انحفظ الحجز" : "وصلنا طلبك"); location.replace("#/item/" + encodeURIComponent(r.id)); })];
  }
  function staffPage() {
    if (role() !== "admin") return [back(), dim("هالصفحة للمدير بس.")];
    const box = h("div", { class: "card" }, h("p", { class: "pad dim" }, "عم بنحمّل…"));
    api.get("/staff").then((r) => box.replaceChildren(...(r.staff.length ? r.staff.map((p) => h("button", { class: "row", onclick: () => { S.forms.staff = { name: p.name, email: p.email, role: p.role, active: p.active ? "1" : "", password: "", edit: p.email }; render(); document.getElementById("f-name").focus(); } }, h("span", { class: "grow" }, h("span", { class: "name" }, p.name), h("span", { class: "sub", dir: "ltr" }, p.email), h("span", { class: "sub" }, J.ROLES[p.role])), h("span", { class: "chip " + (p.active ? "s-confirmed" : "s-cancelled") }, p.active ? "فعّال" : "موقوف"))) : [h("p", { class: "pad dim" }, "ما في موظفين لسا.")])), (e) => e.status === 401 ? leave(errText(e)) : box.replaceChildren(h("p", { class: "pad dim" }, errText(e))));
    const ed = S.forms.staff && S.forms.staff.edit;
    return [top("", "الموظفين"), box, h("h2", null, ed ? "تعديل موظف" : "موظف جديد"), dim(ed ? "اترك كلمة السر فاضية إذا ما بدك تغيّرها." : "أعطي الموظف الإيميل وكلمة السر، وبيدخل فيهم على طول."),
      form("staff", { name: "", email: "", password: "", role: "", active: "1" }, ed ? "احفظ التعديل" : "اعمل الحساب", (F) => [F.inp("name", "الاسم *"), F.inp("email", "الإيميل *", { type: "email", dir: "ltr", readonly: !!ed }), F.inp("password", ed ? "كلمة سر جديدة" : "كلمة السر *", { dir: "ltr", autocapitalize: "none", spellcheck: "false", placeholder: "8 أحرف أو أكتر" }), F.sel("role", "الصلاحية *", Object.entries(J.ROLES), "اختار…"), F.sel("active", "الحساب", [["1", "فعّال"], ["", "موقوف"]])], async (f) => { await api.put("/staff", { name: f.name, email: f.email, password: f.password, role: f.role, active: !!f.active }); delete S.forms.staff; toast(ed ? "انحفظ التعديل" : "انعمل حساب الموظف"); render(); }), ed && h("button", { class: "link", onclick: () => { delete S.forms.staff; render(); } }, "إلغاء التعديل")];
  }

  // ---- Website content (admin)
  const thumb = (src, video) => h("span", { class: "thumb" }, src ? h("img", { src: J.driveId(src) ? J.drivePhoto(J.driveId(src), 800) : src, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (e) => e.target.remove() }) : null, video && h("i", null, "▶"));
  const draw = (w, hgt, src, type) => { const c = document.createElement("canvas"); c.width = w; c.height = hgt; c.getContext("2d").drawImage(src, 0, 0, w, hgt); return new Promise((ok) => c.toBlob(ok, type || "image/jpeg", 0.86)); };
  /** Shrinks for the web. Redrawing also drops the photo's hidden GPS location. */
  async function photo(file) {
    const u = URL.createObjectURL(file), i = new Image(); i.src = u;
    try { await i.decode(); const k = Math.min(1, 2200 / Math.max(i.naturalWidth, i.naturalHeight)); return await draw(Math.round(i.naturalWidth * k), Math.round(i.naturalHeight * k), i, file.type === "image/png" ? "image/webp" : ""); } catch { throw { say: "ما قدرنا نفتح الصورة " + file.name + "." }; } finally { URL.revokeObjectURL(u); }
  }
  async function poster(file) {
    const u = URL.createObjectURL(file), v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = u;
    try { await new Promise((ok, no) => { const t = setTimeout(no, 8000); v.onerror = no; v.onloadeddata = () => { v.onseeked = () => { clearTimeout(t); ok(); }; v.currentTime = Math.min(1, (v.duration || 2) / 2); }; v.load(); }); const k = Math.min(1, 1280 / v.videoWidth); const b = await draw(Math.round(v.videoWidth * k), Math.round(v.videoHeight * k), v); b.tall = v.videoHeight > v.videoWidth; return b; } catch { return null; } finally { URL.revokeObjectURL(u); }
  }
  async function loadSite() { const r = await api.get("/site"); S.site = r.site; }
  const siteFail = (e) => e.status === 401 ? leave(errText(e)) : toast(errText(e));
  const picker = (label, multiple, accept, onfiles) => { const i = h("input", { type: "file", accept, multiple, class: "file" }); i.addEventListener("change", () => { const fs = [...i.files]; i.value = ""; if (fs.length) onfiles(fs, i); }); return h("label", { class: "btn2 pick" }, label, i); };
  /** Plays here; the viewer is never sent to another site. YouTube needs to know which site embeds it. */
  const player = (x) => { const u = J.embedUrl(x.videoUrl); return h("div", { class: "player" }, u ? h("iframe", { src: u, title: x.title, allow: "fullscreen; encrypted-media; picture-in-picture", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin", sandbox: J.driveId(x.videoUrl) ? "allow-scripts allow-same-origin allow-presentation allow-storage-access-by-user-activation" : null }) : h("video", { src: x.videoUrl, poster: x.src || null, controls: true, playsinline: true, preload: "metadata" })); };
  function sitePage(sec, id) {
    if (role() !== "admin") return [back(), dim("هالصفحة للمدير بس.")];
    if (!S.site) { loadSite().then(() => { if (route()[0] === "site") render(); }, siteFail); return [top("", "الموقع"), h("p", { class: "card pad dim" }, "عم بنحمّل…")]; }
    if (!sec || !Object.hasOwn(J.SITE, sec)) return [top("", "الموقع"), dim("اللي بتحفظه هون بيظهر على jordandrones.com مباشرة."), h("div", { class: "card" }, Object.entries(J.SITE).map(([k, s]) => h("button", { class: "row", onclick: () => go("site", k) }, h("span", { class: "grow name" }, s.label), h("span", { class: "time" }, s.list ? String(S.site[k].length) : "")))), h("a", { class: "btn2", href: "https://www.jordandrones.com", target: "_blank", rel: "noopener noreferrer" }, "افتح الموقع")];
    const def = J.SITE[sec], up = () => { const x = sec === "gallery" && id && S.was === id && S.wasAlbum; x && albums().some((a) => a.name === x) ? go("site", sec, "album:" + x) : go("site", sec); };
    if (def.list && !id) return [back(() => go("site")), H1(def.label), def.add && h("button", { class: "btn", onclick: () => go("site", sec, "new") }, "+ إضافة"),
      sec === "gallery" ? galleryList() : S.site[sec].length ? (h("div", { class: "card" }, S.site[sec].map((x) => h("button", { class: "row", onclick: () => go("site", sec, x.id) }, (def.fields.image || def.fields.photo) && thumb(x.image || x.photo), h("span", { class: "grow" }, h("span", { class: "name" }, x.nameAr || x[def.name]), x.code && h("span", { class: "sub" }, x.code)), x.status && h("span", { class: "chip " + (x.status === "published" ? "s-confirmed" : "s-cancelled") }, J.PUB[x.status] || x.status))))) : h("p", { class: "card pad dim" }, "ما في شي هون لسا.")];
    if (sec === "gallery" && id === "new-album") return newAlbum(); if (sec === "gallery" && id === "new-video") return newVideo(); if (sec === "gallery" && id.startsWith("album:")) return albumPage(id.slice(6));
    const cur = def.list ? (id === "new" && def.add ? { ...def.blank } : S.site[sec].find((x) => x.id === id)) : S.site[sec]; if (!cur) return [back(up), dim("هالعنصر مش موجود.")]; if (sec === "gallery" && isPhoto(cur)) { S.was = id; S.wasAlbum = albumOf(cur); }
    const shown = Object.entries(def.fields).filter(([k]) => sec !== "gallery" || (!["vertical", "category"].includes(k) || cur.videoUrl) && !["album", "albumAr"].includes(k));
    const fid = "site:" + sec + ":" + (id || ""), base = Object.fromEntries(shown.map(([k, d]) => [k, d[1] === "images" ? [...(cur[k] || [])] : cur[k] ?? ""]));
    return [back(() => { delete S.forms[fid]; def.list ? up() : go("site"); }), H1(id === "new" ? "إضافة" : sec === "gallery" ? galTitle(cur) : def.list ? cur.nameAr || cur[def.name] : def.label), sec === "gallery" && (cur.videoUrl ? player(cur) : cur.src && h("div", { class: "big" }, thumb(cur.src))),
      form(fid, base, "احفظ على الموقع", (F) => shown.map(([k, [label, type, , must]]) => {
        const l = label + (must ? " *" : ""), ltr = /[؀-ۿ]/.test(J.str(F.f[k])) ? "rtl" : "ltr";
        if (type === "long") { const a = F.area(k, l); a.querySelector("textarea").dir = "auto"; return a; }
        if (type === "status") return F.sel(k, l, Object.entries(J.PUB)); if (type === "album") return F.sel(k, l, J.ALBUMS.map((a) => [a, catName(a)]));
        if (type === "shape") return F.sel(k, l, Object.entries(J.SHAPES));
        if (type === "date") return F.inp(k, l, { type: "date" });
        if (type === "image" || type === "images") {
          const many = type === "images", box = h("div", { class: "imgs" }), paint = () => box.replaceChildren(...(many ? F.f[k] : [F.f[k]].filter(Boolean)).map((u, i) => h("span", { class: "im" }, thumb(u), many && i > 0 && h("button", { type: "button", "aria-label": "قدّم الصورة", onclick: () => { const a = F.f[k]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; paint(); } }, "→"), h("button", { type: "button", "aria-label": "شيل الصورة", onclick: () => { many ? F.f[k].splice(i, 1) : (F.f[k] = ""); paint(); } }, "×")))); paint();
          return h("div", null, h("label", null, l), box, picker(many ? "+ صور من الموبايل" : "غيّر الصورة", many, "image/*", async (fs) => { for (const x of fs) { try { toast("عم بنرفع الصورة…"); const u = await api.upload(await photo(x)); many ? F.f[k].push(u) : (F.f[k] = u); paint(); toast("انرفعت. اضغط احفظ لتظهر على الموقع."); } catch (e) { siteFail(e); } } }));
        }
        return F.inp(k, l, { dir: type === "text" ? ltr : "ltr", type: type === "link" ? "url" : type === "phone" ? "tel" : "text" });
      }), async (f, bad) => {
        const changed = {}; for (const [k] of shown) if (id === "new" || JSON.stringify(f[k]) !== JSON.stringify(base[k])) changed[k] = f[k];
        if (!Object.keys(changed).length) return bad("ما غيّرت شي."); for (const [k, v] of Object.entries(changed)) { const e = J.siteField(def.fields[k], v)[1]; if (e) return bad(e, k); }
        await api.put("/site", { section: sec, id: id === "new" ? undefined : id, fields: changed }); delete S.forms[fid]; await loadSite(); toast("انحفظ على الموقع"); def.list ? up() : render();
      }),
      sec === "pilots" && idCard(cur),
      sec === "gallery" && isPhoto(cur) && h("button", { class: "btn2", type: "button", onclick: async () => { try { await api.put("/site/album", { name: albumOf(cur), op: "cover", ids: [cur.id] }); await loadSite(); toast("صارت غلاف الألبوم"); up(); } catch (e) { siteFail(e); } } }, "خليها غلاف الألبوم"),
      def.remove && id !== "new" && h("button", { class: "link danger", onclick: async () => { if (!confirm("بدك تحذف هالعنصر من الموقع؟ ما بيرجع.")) return; try { await api.put("/site/remove", { section: sec, id }); await loadSite(); toast("انحذف"); up(); } catch (e) { siteFail(e); } } }, "احذف من الموقع")];
  }
  /** A pilot's ID card: private, admin only, shown through a link that stops working after a minute. */
  function idCard(pilot) {
    const box = h("div", { class: "card pad stack" }), view = h("div"); let hide;
    const paint = (x) => {
      clearTimeout(hide); view.replaceChildren();
      const busy = async (b, fn) => { const bs = box.querySelectorAll("button, input"); bs.forEach((i) => { i.disabled = true; }); try { await fn(); } catch (e) { siteFail(e); } bs.forEach((i) => { i.disabled = false; }); };
      const refresh = async () => paint((await api.get("/ids")).ids[pilot.id]);
      box.replaceChildren(h("b", null, "الهوية"), dim(x ? "محفوظة بمكان خاص. ما بتظهر على الموقع ولا للموظفين." : "ما في هوية محفوظة لهالطيار."),
        x ? h("button", { class: "btn2", type: "button", onclick: (ev) => busy(ev, async () => {
          const r = await api.post("/ids/view", { pilot: pilot.id }); clearTimeout(hide);
          view.replaceChildren(r.pdf ? h("a", { class: "btn2", href: r.url, target: "_blank", rel: "noopener noreferrer" }, "افتح ملف الـ PDF") : h("img", { class: "idimg", src: r.url, alt: "هوية " + (pilot.nameAr || pilot.name) }), dim("بتختفي لحالها بعد دقيقة."));
          hide = setTimeout(() => view.replaceChildren(), r.seconds * 1000);
        }) }, "اعرض الهوية") : "", view,
        picker(x ? "بدّل الهوية" : "+ ارفع الهوية", false, "image/*,application/pdf", ([file]) => busy(null, async () => {
          toast("عم بنرفع الهوية…"); const name = await api.upload(file.type === "application/pdf" ? file : await photo(file), pilot.id); await api.post("/ids/done", { pilot: pilot.id, name }); await refresh(); toast("انحفظت الهوية");
        })),
        x ? h("button", { class: "link danger", type: "button", onclick: (ev) => { if (confirm("بدك تحذف هوية " + (pilot.nameAr || pilot.name) + "؟ ما بترجع.")) busy(ev, async () => { await api.put("/ids/remove", { pilot: pilot.id }); await refresh(); toast("انحذفت الهوية"); }); } }, "احذف الهوية") : "");
    };
    box.append(dim("لحظة…")); api.get("/ids").then((r) => paint(r.ids[pilot.id]), (e) => e.status === 401 ? leave(errText(e)) : box.replaceChildren(dim(errText(e))));
    return box;
  }
  /** Same order as the website: newest first, split into videos, reels and albums. */
  const shapes = new Map();
  /** Only YouTube Shorts have an "oardefault" picture, so it tells a reel from a wide video. */
  function findShapes(list = S.site.gallery) {
    const ask = list.filter((x) => x.videoUrl && typeof x.vertical !== "boolean").map((x) => (J.videoLink(x.videoUrl) || {})).filter((v) => v.kind === "youtube" && !shapes.has(v.id));
    if (!ask.length) return;
    Promise.all(ask.map((v) => new Promise((ok) => { shapes.set(v.id, false); const i = new Image(), t = setTimeout(ok, 4000), end = (is) => { clearTimeout(t); shapes.set(v.id, is); ok(); }; i.onload = () => end(i.naturalWidth > 120 && i.naturalHeight > i.naturalWidth); i.onerror = () => end(false); i.src = "https://i.ytimg.com/vi/" + v.id + "/oardefault.jpg"; }))).then(() => { const [v, a, b] = route(); if (v === "gallery" && !a) return paintGallery(); if (v === "site" && a === "gallery" && !b && !root.contains(document.activeElement)) render(); else if (v === "site" && a === "gallery" && !b) paintGallery && paintGallery(); });
  }
  const isReel = (x) => !!x.videoUrl && (typeof x.vertical === "boolean" ? x.vertical : shapes.get((J.videoLink(x.videoUrl) || {}).id) === true);
  const isPhoto = (x) => !x.videoUrl && x.type !== "video", albumOf = (x) => J.str(x.album) || x.category;
  const catName = (c) => J.ALBUM_AR[c] || c, galTitle = (x) => J.str(x.titleAr) || catName(x.title), photos = (n) => n === 1 ? "صورة واحدة" : n === 2 ? "صورتين" : n + (n > 10 ? " صورة" : " صور");
  /** Photos by album, newest first, with the chosen cover at the front: the same order as the website. */
  function albums(list = S.site.gallery) {
    const m = new Map(); for (const x of list.filter(isPhoto).sort((a, b) => b.order - a.order)) m.set(albumOf(x), [...(m.get(albumOf(x)) || []), x]);
    return [...m].map(([name, xs]) => ({ name, ar: J.str((xs.find((x) => J.str(x.albumAr)) || {}).albumAr), photos: xs.sort((a, b) => !!b.cover - !!a.cover) }));
  }
  const albName = (a) => a.ar || catName(a.name);
  let paintGallery = null;
  // Views: shown on the public gallery's videos, once there is at least one.
  let views = {};
  const viewsText = (id) => { const n = views[id]; if (!n) return ""; return n === 1 ? "مشاهدة وحدة" : n === 2 ? "مشاهدتين" : n.toLocaleString("en-US") + (n % 100 >= 3 && n % 100 <= 10 ? " مشاهدات" : " مشاهدة"); };
  const showViews = () => root.querySelectorAll("[data-views]").forEach((e) => { e.textContent = viewsText(e.dataset.views); });
  const loadViews = () => api.views().then((v) => { views = { ...v, ...views }; showViews(); }, () => {});
  /** Counts one opening. The same phone counts again only after half an hour. */
  const countView = (id) => { const now = Date.now(), seen = Object.fromEntries(Object.entries(local("jd-viewed", {})).filter(([, at]) => now - at < 18e5)); if (seen[id]) return; keep("jd-viewed", { ...seen, [id]: now }); api.view(id).then((n) => { views[id] = n; showViews(); }, () => {}); };
  const tile = (x, o = {}) => {
    const reel = isReel(x), v = reel && J.videoLink(x.videoUrl), t = thumb(x.src, !!x.videoUrl); if (v && v.kind === "youtube" && /i\.ytimg\.com/.test(x.src)) t.querySelector("img").src = "https://i.ytimg.com/vi/" + v.id + "/oardefault.jpg";
    if (o.tag) t.append(h("em", null, o.tag));
    if (o.views) t.append(h("em", { "data-views": x.id }, viewsText(x.id)));
    return h("button", { type: "button", class: "tile" + (reel ? " reel" : x.videoUrl ? " wide" : "") + (o.on ? " on" : ""), "aria-pressed": o.on === undefined ? null : String(o.on), onclick: o.onclick || (() => go("site", "gallery", x.id)) }, t, h("b", null, o.name || galTitle(x)), h("span", { class: "dim" }, o.sub || [J.str(x.locationAr) || J.str(x.location), catName(x.category)].filter(Boolean).join(" · ")), !o.name && x.status !== "published" && h("span", { class: "chip s-cancelled" }, J.PUB[x.status] || x.status));
  };
  function galleryList() {
    const g = (S.gal ??= { tab: "albums" }), tabs = h("div", { class: "tabs", "data-n": 3 }), out = h("div", { class: "stack" });
    paintGallery = () => {
      const as = albums(), films = S.site.gallery.filter((x) => !isPhoto(x)).sort((a, b) => b.order - a.order), reels = films.filter(isReel), videos = films.filter((x) => !isReel(x));
      tabs.replaceChildren(...[["albums", "ألبومات", as.length], ["videos", "فيديوهات", videos.length], ["reels", "ريلز", reels.length]].map(([k, l, n]) => h("button", { type: "button", "aria-pressed": String(g.tab === k), onclick: () => { g.tab = k; paintGallery(); } }, l, h("small", null, String(n)))));
      const empty = (t) => h("p", { class: "card pad dim" }, t);
      out.replaceChildren(...(g.tab === "albums"
        ? [h("button", { class: "btn", type: "button", onclick: () => go("site", "gallery", "new-album") }, "+ ألبوم جديد"), as.length ? h("div", { class: "tiles" }, as.map((a) => tile(a.photos[0], { name: albName(a), sub: photos(a.photos.length), onclick: () => go("site", "gallery", "album:" + a.name) }))) : empty("ما في ألبومات لسا.")]
        : [h("button", { class: "btn", type: "button", onclick: () => go("site", "gallery", "new-video") }, g.tab === "reels" ? "+ ريل جديد" : "+ فيديو جديد"), (g.tab === "reels" ? reels : videos).length ? h("div", { class: "tiles" + (g.tab === "reels" ? " reels" : "") }, (g.tab === "reels" ? reels : videos).map((x) => tile(x))) : empty("ما في شي هون لسا.")]));
    };
    findShapes(); paintGallery(); return [tabs, out];
  }
  const toGallery = () => go("site", "gallery");
  /** Picks from the private Drive folder. The server copies a light version; the Drive file stays private. */
  function drivePicker(kind, ontake) {
    const video = kind === "video", say = h("p", { class: "dim", role: "status" }), grid = h("div", { class: "tiles" }), bar = h("div", { class: "opts" }), sel = new Set(), thumbs = new Map();
    let files = null, shown = 12, busy = false;
    const tell = (m, bad) => { say.className = bad ? "err" : "dim"; say.textContent = m; }, fail = (e) => { if (e.status === 401) leave(errText(e)); else tell(errText(e), true); };
    const pic = (f) => { let b = thumbs.get(f.id); if (!b) { thumbs.set(f.id, b = h("span", { class: "thumb" }, null, video && h("i", null, "▶"))); api.drive("thumb", f.id).then(async (r) => { const [t, d] = String(r.thumb).split(","); b.prepend(h("img", { alt: "", src: URL.createObjectURL(new Blob([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], { type: t.slice(5).split(";")[0] })) })); }).catch(() => {}); } return b; };
    const why = { type: "لازم يكون MP4" }, mb = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(1) + " جيجا" : Math.max(0.1, n / 1048576).toFixed(1) + " ميغا";
    const paint = () => {
      grid.replaceChildren(...(files || []).slice(0, shown).map((f) => h("button", { class: "tile" + (sel.has(f.id) ? " on" : ""), type: "button", "aria-pressed": String(sel.has(f.id)), disabled: busy || !!f.problem, onclick: () => { if (sel.has(f.id)) sel.delete(f.id); else { if (video) sel.clear(); sel.add(f.id); } paint(); } }, pic(f), h("b", { dir: "auto" }, f.name), h("small", null, why[f.problem] || mb(f.size)))));
      bar.replaceChildren(h("button", { class: "btn2", type: "button", disabled: busy || !sel.size, onclick: take }, video ? "ضيف هالفيديو" : "ضيف " + photos(sel.size)), files && files.length > shown ? h("button", { class: "btn2", type: "button", disabled: busy, onclick: () => { shown += 12; paint(); } }, "كمان") : "", h("button", { class: "btn2", type: "button", disabled: busy, onclick: load }, "حدّث"));
    };
    async function load() {
      files = null; sel.clear(); shown = 12; paint(); tell("عم بنفتح المجلد…");
      try { files = (await api.drive("list")).files.filter((f) => f.kind === kind); tell(files.length ? (video ? "اختار فيديو واحد. بيشتغل من درايف مباشرة بأي حجم. نسخة 1080p MP4 بتمشي أنعم على الموبايل." : "اختار الصور. الأصلية بتضل خاصة بدرايف.") : (video ? "ما في فيديوهات بالمجلد لسا." : "ما في صور بالمجلد لسا.")); } catch (e) { fail(e); } paint();
    }
    async function take() {
      const ids = [...sel], got = []; let bad = null; busy = true; paint();
      for (const [i, id] of ids.entries()) { tell("عم بننسخ " + (i + 1) + " من " + ids.length + "… خلي التطبيق مفتوح."); try { got.push(await api.drive("take", id)); sel.delete(id); } catch (e) { if (e.status === 401) return leave(errText(e)); bad = e; } }
      try { if (got.length) await ontake(got); tell(got.length ? "انضاف." : ""); } catch (e) { bad = e; } busy = false; if (bad) { const m = (sel.size ? (video ? "الفيديو ما انضاف. " : photos(sel.size) + " ما انضافت. ") : "") + errText(bad); box.isConnected ? tell(m, true) : toast(m); } paint();
    }
    const box = h("details", { class: "card pad" }, h("summary", null, video ? "+ فيديو من مجلد درايف الخاص" : "+ صور من مجلد درايف الخاص"), h("div", { class: "stack" }, say, grid, bar)); box.addEventListener("toggle", () => { if (box.open && !files) load(); }); return box;
  }
  /** Sends photos one by one, last first, so the first one picked ends up first on the website. */
  async function sendPhotos(fs, info, say) {
    let ok = 0; const bad = [];
    for (const [i, x] of fs.slice().reverse().entries()) {
      say.className = "dim"; say.textContent = "عم بنرفع " + (i + 1) + " من " + fs.length + "… خلي التطبيق مفتوح.";
      try { await api.post("/site/gallery", { ...info, src: x.src || await api.upload(await photo(x)) }); ok++; } catch (e) { if (e.status === 401) { leave(errText(e)); return null; } bad.push(errText(e)); }
    }
    await loadSite().catch(() => {}); if (ok) toast("انضاف " + photos(ok)); say.className = bad.length ? "err" : "dim"; say.textContent = bad.length ? photos(bad.length) + " ما انرفعت. " + [...new Set(bad)].join(" ") : ""; return { ok, bad: bad.length };
  }
  const albumFields = (F) => [F.inp("album", "اسم الألبوم بالإنجليزي *", { dir: "ltr", placeholder: "Petra" }), F.inp("albumAr", "اسم الألبوم بالعربي", { placeholder: "البترا" }), F.sel("category", "التصنيف", J.ALBUMS.map((c) => [c, catName(c)])), F.inp("location", "المكان بالإنجليزي", { dir: "ltr" }), F.inp("locationAr", "المكان بالعربي")];
  function newAlbum() {
    const files = (S.newFiles ??= []), box = h("div", { class: "imgs" }), say = h("p", { class: "dim", role: "status" });
    const paint = () => box.replaceChildren(...files.map((f, i) => h("span", { class: "im" }, thumb(f.src || (f.url ??= URL.createObjectURL(f))), h("button", { type: "button", "aria-label": "شيل الصورة", onclick: () => { files.splice(i, 1); paint(); } }, "×")))); paint();
    return [back(() => { delete S.forms.album; S.newFiles = null; toGallery(); }), H1("ألبوم جديد"), form("album", { album: "", albumAr: "", category: J.ALBUMS[0], location: "", locationAr: "" }, "احفظ الألبوم", (F) => [...albumFields(F), h("div", null, h("label", null, "الصور *"), box, picker("+ اختار صور من الموبايل", true, "image/*", (fs) => { files.push(...fs); paint(); })), drivePicker("photo", (got) => { files.push(...got.map((x) => ({ src: x.src }))); paint(); }), say], async (f, bad) => {
      const name = J.str(f.album); if (!name) return bad("اكتب اسم الألبوم.", "album"); if (albums().some((a) => a.name.toLowerCase() === name.toLowerCase())) return bad("في ألبوم بنفس الاسم. افتحه وضيف عليه، أو اختار اسم تاني.", "album"); if (!files.length) return bad("اختار صورة وحدة على الأقل.");
      const r = await sendPhotos(files, { album: name, albumAr: f.albumAr, titleAr: f.albumAr, category: f.category, location: f.location, locationAr: f.locationAr }, say); if (r && r.ok) { delete S.forms.album; S.newFiles = null; go("site", "gallery", "album:" + name); }
    })];
  }
  function albumPage(name) {
    const a = albums().find((x) => x.name === name); if (!a) return [back(toGallery), dim("هالألبوم مش موجود.")];
    const first = a.photos[0], info = { album: a.name, albumAr: a.ar, category: first.category, location: J.str(first.location), locationAr: J.str(first.locationAr) }, fid = "album:" + name;
    const sel = new Set(), say = h("p", { class: "dim", role: "status" }), grid = h("div", { class: "tiles" }), bar = h("div", { class: "stack" }); let choosing = false;
    const run = async (b, msg) => { try { await api.put("/site/album", { name, ...b }); await loadSite(); toast(msg); if (albums().some((x) => x.name === name)) render(); else toGallery(); } catch (e) { siteFail(e); } };
    const paint = () => {
      grid.replaceChildren(...a.photos.map((x, i) => tile(x, { tag: i === 0 ? "الغلاف" : "", ...(choosing && { on: sel.has(x.id), onclick: () => { sel.has(x.id) ? sel.delete(x.id) : sel.add(x.id); paint(); } }) })));
      const others = albums().filter((x) => x.name !== name), ids = [...sel], none = !ids.length;
      const mv = h("select", { class: "fld", "aria-label": "انقل لألبوم", disabled: none }, h("option", { value: "" }, "انقل لألبوم…"), others.map((x) => h("option", { value: x.name }, albName(x)))); mv.addEventListener("change", () => mv.value && run({ op: "move", ids, to: mv.value }, "انتقلت " + photos(ids.length)));
      bar.replaceChildren(...(choosing ? [dim(none ? "اضغط على الصور اللي بدك ياها." : "اخترت " + photos(ids.length)), others.length ? mv : "", h("div", { class: "opts" }, h("button", { class: "btn2 del", type: "button", disabled: none, onclick: () => { if (confirm("بدك تحذف " + photos(ids.length) + " من الموقع؟ ما بترجع.")) run({ op: "remove", ids }, "انحذفت " + photos(ids.length)); } }, "احذف"), h("button", { class: "btn2", type: "button", onclick: () => { choosing = false; sel.clear(); paint(); } }, "إلغاء"))] : [h("button", { class: "btn2", type: "button", onclick: () => { choosing = true; paint(); } }, "اختار صور للحذف أو النقل")]));
    }; paint();
    return [back(toGallery), H1(albName(a)), dim([photos(a.photos.length), catName(first.category), info.locationAr || info.location].filter(Boolean).join(" · ")),
      picker("+ ضيف صور على الألبوم", true, "image/*", async (fs, input) => { input.disabled = true; const r = await sendPhotos(fs, { ...info, titleAr: a.ar }, say); if (r && !r.bad) render(); else input.disabled = false; }), drivePicker("photo", async (got) => { const r = await sendPhotos(got.map((x) => ({ src: x.src })), { ...info, titleAr: a.ar }, say); if (r && !r.bad) render(); }), say, bar, grid,
      h("details", { class: "card pad" }, h("summary", null, "تعديل اسم الألبوم ومعلوماته"), form(fid, info, "احفظ التعديل", albumFields, async (f) => { await api.put("/site/album", { name, op: "edit", fields: f }); delete S.forms[fid]; await loadSite(); toast("انحفظ الألبوم"); const n = J.str(f.album); n === name ? render() : location.replace("#/site/gallery/" + encodeURIComponent("album:" + n)); })),
      h("button", { class: "link danger", type: "button", onclick: () => { if (confirm("بدك تحذف ألبوم " + albName(a) + " كامل وفيه " + photos(a.photos.length) + "؟ ما بيرجع.")) run({ op: "delete" }, "انحذف الألبوم"); } }, "احذف الألبوم كامل")];
  }
  function newVideo() {
    const say = h("p", { class: "dim", role: "status" }), done = async (v) => { delete S.forms.video; await loadSite(); S.gal = { tab: v.vertical ? "reels" : "videos" }; toast("انضاف للمعرض"); toGallery(); };
    const extra = (f) => ({ category: f.category, title: f.title, titleAr: f.titleAr, location: f.location, locationAr: f.locationAr });
    const file = picker("+ فيديو من الموبايل", false, "video/mp4,video/quicktime,video/webm", async ([x], input) => {
      if (x.size > 50 * 1024 * 1024) { say.className = "err"; say.textContent = "الفيديو أكبر من 50 ميغا. حطه بمجلد درايف الخاص واختاره من تحت، بيشتغل بأي حجم."; return; }
      input.disabled = true; say.className = "dim"; say.textContent = "عم بنرفع الفيديو… خلي التطبيق مفتوح.";
      try { const p = await poster(x), v = { vertical: !!(p && p.tall) }; await api.post("/site/gallery", { ...extra(S.forms.video), video: await api.upload(x), src: p ? await api.upload(p) : "", ...(p && v) }); await done(v); } catch (e) { if (e.status === 401) return leave(errText(e)); input.disabled = false; say.className = "err"; say.textContent = errText(e); }
    });
    const fromDrive = drivePicker("video", async ([x]) => { const v = { vertical: !!x.vertical }; await api.post("/site/gallery", { ...extra(S.forms.video), video: x.url, src: x.src, ...(x.vertical !== undefined && v) }); await done(v); });
    return [back(() => { delete S.forms.video; toGallery(); }), H1("فيديو أو ريل جديد"), dim("الفيديو الطولي بيظهر بالريلز لحاله."), form("video", { title: "", titleAr: "", category: J.ALBUMS[0], location: "", locationAr: "", link: "" }, "ضيف الرابط", (F) => [F.inp("title", "العنوان بالإنجليزي", { dir: "ltr" }), F.inp("titleAr", "العنوان بالعربي"), F.sel("category", "التصنيف", J.ALBUMS.map((c) => [c, catName(c)])), F.inp("location", "المكان بالإنجليزي", { dir: "ltr" }), F.inp("locationAr", "المكان بالعربي"), file, fromDrive, say, F.inp("link", "أو رابط يوتيوب / فيمو", { type: "url", dir: "ltr", placeholder: "https://…" })], async (f, bad) => {
      const v = J.videoLink(f.link); if (!v) return bad("الصق رابط فيديو من يوتيوب أو فيمو.", "link"); if (v.kind === "drive") return bad("رابط درايف بيخلي أي حدا ينزّل الأصلي. حط الفيديو بالمجلد الخاص واختاره من فوق.", "link");
      await api.post("/site/gallery", { ...extra(f), link: f.link }); await done({ vertical: v.short });
    })];
  }

  // ---- Public gallery: anyone can look; nothing here can add, delete or download
  const lock = (e) => { e.addEventListener("contextmenu", (x) => x.preventDefault()); e.addEventListener("dragstart", (x) => x.preventDefault()); return e; };
  const order = () => go(api.signedIn() ? "book" : "login");
  function publicGallery(id, photoId) {
    const home = back(() => go("home"));
    if (!S.pub) {
      const box = h("p", { class: "card pad dim" }, "عم بنحمّل…");
      api.gallery().then((v) => { S.pub = v.filter((x) => x && x.id && x.status === "published" && (x.src || x.videoUrl)); loadViews(); if (route()[0] === "gallery") render(); }, (e) => box.replaceChildren(errText(e), " ", h("button", { class: "link", type: "button", onclick: render }, "جرّب مرة تانية")));
      return [home, H1("معرض أعمالنا"), box];
    }
    const list = S.pub, as = albums(list), want = h("button", { class: "btn", type: "button", onclick: order }, "اطلب تصوير مثل هذا");
    const gone = [back(() => go("gallery")), dim("هالعمل مش موجود.")];
    if (id && id.startsWith("album:")) {
      const a = as.find((x) => x.name === id.slice(6)); if (!a) return gone;
      const place = J.str(a.photos[0].locationAr) || J.str(a.photos[0].location);
      return [back(() => go("gallery")), H1(albName(a)), dim([photos(a.photos.length), place].filter(Boolean).join(" · ")), lock(h("div", { class: "tiles look" }, a.photos.map((x) => h("button", { type: "button", class: "tile", "aria-label": galTitle(x), onclick: () => go("gallery", id, x.id) }, thumb(x.src))))), want, photoId && viewer(a, photoId, id)];
    }
    if (id) {
      const x = list.find((v) => v.id === id && v.videoUrl); if (!x) return gone;
      countView(x.id); const p = player(x), v = p.querySelector("video"), text = J.str(x.captionAr) || J.str(x.caption); if (v) { v.setAttribute("controlslist", "nodownload noremoteplayback"); v.setAttribute("disablepictureinpicture", ""); } if (isReel(x)) p.classList.add("tall");
      return [back(() => go("gallery")), lock(p), H1(galTitle(x)), dim([J.str(x.locationAr) || J.str(x.location), catName(x.category)].filter(Boolean).join(" · ")), h("p", { class: "dim", "data-views": x.id }, viewsText(x.id)), text && h("p", null, text), want];
    }
    const films = list.filter((x) => !isPhoto(x)).sort((a, b) => b.order - a.order), g = (S.look ??= { tab: "" }), tabs = h("div", { class: "tabs" }), out = lock(h("div", { class: "stack" }));
    paintGallery = () => {
      const reels = films.filter(isReel), videos = films.filter((x) => !isReel(x)), all = [["videos", "فيديوهات", videos.length], ["reels", "ريلز", reels.length], ["albums", "ألبومات", as.length]].filter((x) => x[2]); if (!all.some((x) => x[0] === g.tab)) g.tab = (all[0] || [""])[0];
      tabs.dataset.n = all.length; tabs.hidden = all.length < 2; tabs.replaceChildren(...all.map(([k, l, n]) => h("button", { type: "button", "aria-pressed": String(g.tab === k), onclick: () => { g.tab = k; paintGallery(); } }, l, h("small", null, String(n)))));
      const open = (x) => ({ views: true, onclick: () => go("gallery", x.id) });
      out.replaceChildren(!all.length ? h("p", { class: "card pad dim" }, "أعمال جديدة قريباً.") : g.tab === "albums" ? h("div", { class: "tiles" }, as.map((a) => tile(a.photos[0], { name: albName(a), sub: photos(a.photos.length), onclick: () => go("gallery", "album:" + a.name) }))) : h("div", { class: "tiles" + (g.tab === "reels" ? " reels" : " one") }, (g.tab === "reels" ? reels : videos).map((x) => tile(x, open(x)))));
    };
    findShapes(list); paintGallery();
    return [home, H1("معرض أعمالنا"), tabs, out, h("button", { class: "btn", type: "button", onclick: order }, "احجز تصوير")];
  }
  function viewer(a, photoId, id) {
    const n = Math.max(0, a.photos.findIndex((x) => x.id === photoId)), x = a.photos[n], len = a.photos.length, step = (d) => location.replace("#/gallery/" + encodeURIComponent(id) + "/" + encodeURIComponent(a.photos[(n + d + len) % len].id)), shut = () => location.replace("#/gallery/" + encodeURIComponent(id));
    const text = J.str(x.captionAr) || J.str(x.caption); let sx = null;
    const e = lock(h("div", { class: "viewer", role: "dialog", "aria-modal": "true", "aria-label": galTitle(x) }, h("div", { class: "vtop" }, h("button", { type: "button", "aria-label": "إغلاق", onclick: shut }, "×"), len > 1 && h("span", { dir: "ltr" }, n + 1 + " / " + len)),
      h("img", { src: x.src, alt: galTitle(x), draggable: "false", referrerpolicy: "no-referrer" }), h("div", { class: "vbot" }, len > 1 && h("button", { type: "button", "aria-label": "السابقة", onclick: () => step(-1) }, "›"), h("div", { class: "grow" }, h("b", null, galTitle(x)), text && h("p", { class: "dim" }, text)), len > 1 && h("button", { type: "button", "aria-label": "التالية", onclick: () => step(1) }, "‹"))));
    e.addEventListener("touchstart", (t) => { sx = t.touches.length === 1 ? t.touches[0].clientX : null; }, { passive: true });
    e.addEventListener("touchend", (t) => { if (sx === null || len < 2) return; const d = t.changedTouches[0].clientX - sx; sx = null; if (Math.abs(d) > 50) step(d > 0 ? 1 : -1); });
    return e;
  }

  function render() {
    const [v, a] = route(); let body, nav = null;
    if (v === "academy") body = academy(); else if (v === "student") body = student(a);
    else if (!api.signedIn()) body = v === "login" ? login(a) : v === "gallery" ? publicGallery(...route().slice(1)) : landing();
    else {
      body = v === "gallery" ? publicGallery(...route().slice(1)) : v === "item" ? detail(a) : v === "book" && S.me ? book() : v === "inbox" && isStaff() ? inbox(a) : v === "staff" && S.me ? staffPage() : v === "site" && S.me ? sitePage(...route().slice(1)) : home();
      if (S.me) { const n = S.items.filter((x) => x.status === "new").length; nav = h("nav", { "aria-label": "التنقل" }, (isStaff() ? [["home", "الرئيسية", "home"], ["inbox", "الطلبات", "inbox"], ["book", "حجز جديد", "plus"], ...(role() === "admin" ? [["staff", "الموظفين", "staff"], ["site", "الموقع", "site"]] : [])] : [["home", "حجوزاتي", "home"], ["gallery", "المعرض", "site"], ["book", "احجز", "plus"]]).map(([k, l, i]) => h("button", { "aria-current": v === k || (v === "item" && k === (isStaff() ? "inbox" : "home")) ? "page" : null, onclick: () => go(k) }, icon(i), l, k === "inbox" && n > 0 && h("i", { "aria-label": n + " جديد" }, n > 99 ? "+99" : String(n))))); }
    }
    root.replaceChildren(h("main", null, body), ...(nav ? [nav] : []));
  }
  addEventListener("hashchange", () => { render(); scrollTo(0, 0); const t = root.querySelector("h1"); if (t) t.focus({ preventScroll: true }); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - S.at > 15000) load(true); });
  setInterval(() => { if (!document.hidden) load(true); }, 60000);
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  render(); load();
})();
