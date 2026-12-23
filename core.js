// Pure rules: no DOM, no network. Shared by the app and its tests.
(function (root) {
  const SERVICES = [
    { v: "Aerial Photography & Videography", l: "تصوير جوي وفيديو", place: true, drone: true },
    { v: "Mapping & Surveying", l: "مسح وخرائط", place: true, drone: true },
    { v: "Agricultural Inspection", l: "فحص زراعي", place: true, drone: true },
    { v: "Infrastructure Inspection", l: "فحص البنية التحتية", place: true, drone: true },
    { v: "Drone Light Show", l: "عرض درون ضوئي", place: true },
    { v: "Academy Course Enrollment", l: "التسجيل بدورة أكاديمية", course: true },
    { v: "LOME Film Production", l: "إنتاج أفلام LOME" },
    { v: "General Consultation", l: "استشارة عامة" },
  ];
  const REQUEST_TYPES = {
    "Aerial Surveying & Mapping": "مسح جوي وخرائط", "Infrastructure Inspection": "فحص البنية التحتية",
    "Agricultural UAV": "درون زراعي", "Security & Surveillance": "أمن ومراقبة",
    "Cinematography & Media": "تصوير سينمائي وإعلامي", "Emergency Response": "استجابة للطوارئ", "Other / Not Sure": "غير محدد",
  };
  const DRONES = { mavic3pro: "DJI Mavic 3 Pro", inspire3: "DJI Inspire 3", phantom4rtk: "DJI Phantom 4 RTK", "agras-t40": "DJI Agras T40", matrice350: "DJI Matrice 350 RTK", any: "بدون تفضيل" };
  const COURSES = ["A1/A3", "A2", "STS-01", "STS-02", "SMS", "QMS"];
  const EXPERIENCE = { none: "بدون خبرة", hobbyist: "هاوي", commercial: "خبرة تجارية بسيطة", professional: "طيار محترف" };
  const KINDS = { booking: "حجز", service: "طلب خدمة", message: "رسالة", academy: "تسجيل أكاديمية" };
  const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const TIMES = [];
  for (let t = 360; t <= 1320; t += 30) { const h = Math.floor(t / 60); TIMES.push((h % 12 || 12) + ":" + (t % 60 ? "30" : "00") + " " + (h < 12 ? "AM" : "PM")); }

  const str = (v) => (v === null || v === undefined || typeof v === "object" ? "" : String(v).trim());
  /** ٠٧٩ and ۰۷۹ become 079, without the invisible marks that come with pasted numbers. */
  const latin = (v) => str(v).replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, "").replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 15));
  const digits = (v) => latin(v).replace(/\D/g, "");
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  function parseDate(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v)); if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]); return iso(d) === m[0] ? d : null;
  }
  function dateText(v, now) {
    const d = parseDate(v); if (!d) return str(v);
    const y = d.getFullYear() === (now || new Date()).getFullYear() ? "" : " " + d.getFullYear();
    return DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + y;
  }
  function minutes(v) { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(str(v)); return m ? ((+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + +m[2] : null; }
  function overlaps(a, b) {
    const ad = str(a.date), bd = str(b.date);
    if (!ad || !bd || ad > (str(b.dateTo) || bd) || bd > (str(a.dateTo) || ad)) return false;
    const a1 = minutes(a.time), b1 = minutes(b.time);
    if (a1 === null || b1 === null) return false;
    const a2 = minutes(a.timeTo) ?? a1 + 30, b2 = minutes(b.timeTo) ?? b1 + 30;
    return a1 < b2 && b1 < a2;
  }
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(str(v));
  const validPhone = (v) => /^\+?[\d\s().-]+$/.test(latin(v)) && digits(v).length >= 9 && digits(v).length <= 15;
  /** International digits for wa.me; local Jordanian numbers get 962. */
  function waNumber(v) {
    let d = digits(v); if (!d) return "";
    if (d.startsWith("00")) d = d.slice(2); else if (/^0\d{8,9}$/.test(d) && !latin(v).startsWith("+")) d = "962" + d.slice(1); else if (/^7\d{8}$/.test(d)) d = "962" + d;
    return d.length >= 10 ? d : "";
  }
  function ago(ms, now) {
    if (!ms) return "";
    const m = Math.floor(((now || Date.now()) - ms) / 60000);
    if (m < 1) return "الآن"; if (m < 60) return "قبل " + m + " د"; if (m < 1440) return "قبل " + Math.floor(m / 60) + " س";
    const d = new Date(ms); return d.getDate() + " " + MONTHS[d.getMonth()] + (d.getFullYear() === new Date(now || Date.now()).getFullYear() ? "" : " " + d.getFullYear());
  }
  const serviceLabel = (v) => (SERVICES.find((s) => s.v === v) || {}).l || REQUEST_TYPES[v] || str(v);

  function title(kind, r) {
    if (kind === "booking") return (serviceLabel(r.service) || "حجز") + (str(r.course) ? " (" + str(r.course) + ")" : "");
    if (kind === "service") return serviceLabel(r.serviceType) || "طلب خدمة";
    if (kind === "academy") return "دورة " + (str(r.courseCode) || str(r.courseTitle));
    return str(r.subject) || "رسالة";
  }
  /** Server rows -> one list, newest first. Malformed rows are skipped, never fatal. */
  function normalize(bookings, data) {
    const out = [];
    const add = (kind, id, raw, created, read) => out.push({ kind, id: kind + ":" + id, raw, created, read, name: str(raw.name) || "بدون اسم", title: title(kind, raw) });
    for (const row of Array.isArray(bookings) ? bookings : []) {
      if (!row || typeof row.key !== "string" || !row.value || typeof row.value !== "object") continue;
      const ts = /^jd_booking_(\d{13})/.exec(row.key);
      add("booking", row.key, row.value, ts ? +ts[1] : 0, false);
    }
    for (const [key, kind] of [["messages", "message"], ["serviceRequests", "service"], ["enrollments", "academy"]]) {
      const rows = data && Array.isArray(data[key]) ? data[key] : [];
      rows.forEach((r, i) => { if (r && typeof r === "object") { const t = Date.parse(str(r.createdAt)) || 0; add(kind, str(r.id) || t + "-" + i, r, t, r.read === true); } });
    }
    return out.sort((a, b) => b.created - a.created);
  }
  const svcOf = (v) => SERVICES.find((s) => s.v === v);
  /** Does this booking keep its time from others? One nobody confirmed does not, or a stranger could close the whole calendar. */
  function holds(x) {
    if (x.kind !== "booking" || x.status === "cancelled") return false;
    if (x.status === "confirmed" || x.raw.source === "jd-app-staff") return true;
    const a = parseDate(x.raw.date), b = parseDate(x.raw.dateTo) || a;
    return x.raw.verified === true && !!a && (b - a) / 864e5 <= 90;
  }
  function bookingError(b, existing, todayIso, customer) {
    const s = svcOf(b.service);
    if (!s) return ["service", "اختار الخدمة."];
    if (s.course && !str(b.course)) return ["course", "اختار الدورة."];
    if (s.place && !str(b.location)) return ["location", "اكتب الموقع."];
    if (!parseDate(b.date)) return ["date", "اختار التاريخ."];
    if (b.date < todayIso) return ["date", "التاريخ قديم. اختار اليوم أو يوم بعده."];
    if (str(b.dateTo) && b.dateTo < b.date) return ["dateTo", "تاريخ النهاية قبل تاريخ البداية."];
    if (minutes(b.time) === null) return ["time", "اختار الساعة."];
    if (str(b.timeTo) && minutes(b.timeTo) <= minutes(b.time)) return ["timeTo", "ساعة النهاية لازم تكون بعد ساعة البداية."];
    if (!str(b.name)) return ["name", customer ? "اكتب اسمك." : "اكتب اسم الزبون."];
    if (!validPhone(b.phone)) return ["phone", "اكتب رقم هاتف صحيح."];
    if (str(b.email) && !validEmail(b.email)) return ["email", "الإيميل مش صحيح."];
    const hit = (existing || []).find((x) => holds(x) && overlaps(x.raw, b));
    if (hit) return ["time", customer ? "هالموعد مش متاح. اختار وقت تاني." : "هالموعد متداخل مع حجز " + hit.name + ". اختار وقت تاني."];
    return null;
  }
  /** Only fields the website's own form sends, plus note and source. */
  function bookingPayload(b) {
    const s = svcOf(b.service), p = {};
    for (const k of ["service", "date", "dateTo", "time", "timeTo", "name", "phone", "email", "note"]) if (str(b[k])) p[k] = k === "phone" ? latin(b[k]) : str(b[k]);
    if (s.course) p.course = str(b.course);
    if (s.place) p.location = str(b.location);
    if (s.drone) p.droneType = str(b.droneType) || "any";
    return p;
  }
  function details(item) {
    const r = item.raw, rows = [], add = (k, v, ltr) => { if (str(v)) rows.push([k, str(v), !!ltr]); };
    const range = (a, b, f) => (str(a) ? f(a) + (str(b) && b !== a ? " ← " + f(b) : "") : "");
    if (item.kind === "booking") {
      add("الخدمة", serviceLabel(r.service)); add("الدورة", r.course, true); add("الموقع", r.location); add("الدرون", DRONES[r.droneType] || r.droneType);
      add("التاريخ", range(r.date, r.dateTo, (x) => dateText(x))); add("الساعة", str(r.time) + (str(r.timeTo) ? " – " + str(r.timeTo) : ""), true);
    } else if (item.kind === "service") {
      add("الخدمة", serviceLabel(r.serviceType)); add("الموقع", r.location); add("التاريخ المطلوب", dateText(r.date)); add("الوصف", r.description);
    } else if (item.kind === "academy") {
      add("الدورة", [str(r.courseCode), str(r.courseTitle)].filter(Boolean).join(" — "), true); add("الخبرة", EXPERIENCE[r.experience] || r.experience); add("الرسالة", r.message);
    } else { add("الموضوع", r.subject); add("الرسالة", r.message); }
    add("الهاتف", r.phone, true); add("الإيميل", r.email, true); add("ملاحظات", r.note);
    if (item.kind === "booking") add("التحقق", r.verified === true ? "الزبون أكّد " + (r.verifiedVia === "whatsapp" ? "رقمه بالواتساب" : "إيميله") : r.source === "jd-app-staff" ? "انضاف من موظف" : "الزبون ما أكّد رقمه أو إيميله");
    return rows;
  }
  const ACADEMY = "Academy Course Enrollment";
  const ROLES = { admin: "مدير", bookings: "موظف حجوزات ورسائل", academy: "موظف أكاديمية" };
  const STATUS = { new: "جديد", contacted: "تم التواصل", confirmed: "مؤكد", cancelled: "ملغي", replied: "تم الرد", archived: "مؤرشف" };
  const statuses = (kind) => (kind === "message" ? ["new", "replied", "archived"] : ["new", "contacted", "confirmed", "cancelled"]);
  const isAcademy = (x) => x.kind === "academy" || (x.kind === "booking" && x.raw.service === ACADEMY);
  /** The one place that says who sees what. The server enforces it; the app only mirrors it. */
  const canSee = (role, x) => role === "admin" || (role === "academy" && isAcademy(x)) || (role === "bookings" && !isAcademy(x));
  const canManage = (role, x) => canSee(role, x) && (role === "admin" || x.kind !== "message");
  const canBook = (role, service) => role === "admin" || (role === "academy" && service === ACADEMY) || (role === "bookings" && !!svcOf(service) && service !== ACADEMY);
  const ALBUMS = ["Landscapes", "Urban", "Industrial", "Academy", "Advertising", "Events", "Film Production"];
  const ALBUM_AR = { Landscapes: "طبيعة", Urban: "مدن", Industrial: "صناعي", Academy: "الأكاديمية", Advertising: "إعلانات", Events: "فعاليات", "Film Production": "إنتاج أفلام" };
  const SHAPES = { "": "تلقائي", true: "ريل (طولي)", false: "فيديو (عرضي)" };
  const PUB = { published: "ظاهر", hidden: "مخفي", draft: "مسودة" };
  const social = { fields: { platform: ["الاسم", "text", 40, true], url: ["الرابط", "link", 500, true] }, list: true, add: true, remove: true, name: "platform" };
  /** Everything the app may change on the website: only fields the public pages really read. */
  const SITE = {
    gallery: { label: "المعرض", key: "gallery", list: true, remove: true, name: "title", fields: { title: ["العنوان بالإنجليزي", "text", 120, true], titleAr: ["العنوان بالعربي", "text", 120], location: ["المكان بالإنجليزي", "text", 80], locationAr: ["المكان بالعربي", "text", 80], caption: ["الوصف بالإنجليزي", "long", 500], captionAr: ["الوصف بالعربي", "long", 500], category: ["التصنيف", "album"], album: ["اسم الألبوم بالإنجليزي", "text", 80], albumAr: ["اسم الألبوم بالعربي", "text", 80], vertical: ["شكل الفيديو", "shape"], status: ["الظهور", "status"] } },
    services: { label: "الخدمات", key: "services", list: true, add: true, name: "title", blank: { icon: "Camera", category: "Media", status: "published" }, fields: { title: ["الاسم", "text", 120, true], description: ["الوصف", "long", 1500], tags: ["كلمات مفتاحية", "text", 200], image: ["الصورة", "image"], status: ["الظهور", "status"] } },
    courses: { label: "الدورات", key: "courses", list: true, add: true, name: "title", blank: { status: "published" }, fields: { code: ["الرمز", "text", 20, true], title: ["الاسم", "text", 150, true], duration: ["المدة", "text", 60], price: ["السعر على الموقع", "text", 60], description: ["الوصف", "long", 1500], requirements: ["المتطلبات", "long", 500], topics: ["المواضيع", "long", 1000], cert: ["الشهادة", "text", 150], status: ["الظهور", "status"] } },
    pilots: { label: "الطيارين", key: "pilots", list: true, name: "name", fields: { name: ["الاسم بالإنجليزي", "text", 120, true], nameAr: ["الاسم بالعربي", "text", 120], nationality: ["الجنسية", "text", 60], bio: ["نبذة", "long", 1000], photo: ["الصورة", "image"], easaLicenseNumber: ["رقم رخصة EASA", "text", 80], easaExpiry: ["انتهاء EASA", "date"], carcLicenseNumber: ["رقم رخصة CARC", "text", 80], carcExpiry: ["انتهاء CARC", "date"], status: ["الظهور", "status"] } },
    homeHero: { label: "صور الصفحة الرئيسية", key: "home", fields: { heroImages: ["الصور", "images"] } },
    servicesHero: { label: "صور صفحة الخدمات", key: "settings", fields: { servicesHeroImages: ["الصور", "images"] } },
    servicesText: { label: "نصوص صفحة الخدمات", key: "servicesContent", fields: { heroEyebrow: ["السطر الصغير", "text", 80], heroLine1: ["العنوان 1", "text", 60, true], heroLine2: ["العنوان 2", "text", 60], heroDescription: ["الوصف", "long", 800] } },
    academyHero: { label: "صور صفحة الأكاديمية", key: "academy", fields: { heroImages: ["الصور", "images"] } },
    lome: { label: "صفحة LOME Films", key: "lome", fields: { heroImages: ["الصور", "images"], showreelUrl: ["رابط الشوريل", "link", 500] } },
    contact: { label: "رقم الواتساب", key: "settings", fields: { whatsapp: ["الواتساب", "phone", 30, true] } },
    social: { label: "روابط الموقع", key: "socialLinks", ...social }, academySocial: { label: "روابط الأكاديمية", key: "academySocialLinks", ...social }, lomeSocial: { label: "روابط LOME", key: "lomeSocialLinks", ...social },
  };
  const https = (v) => { try { const u = new URL(str(v)); return u.protocol === "https:" && u.hostname.includes(".") && !u.username ? u.href : ""; } catch { return ""; } };
  /** Returns [clean value, error]. */
  function siteField(def, v) {
    const [label, type, max = 500, must] = def;
    if (type === "images") { if (!Array.isArray(v) || v.length > 20) return [null, label + ": لحد 20 صورة."]; const out = v.map(https); return out.every(Boolean) ? [out] : [null, "رابط صورة مش صحيح."]; }
    if (type === "shape") return ["", "true", "false"].includes(String(v ?? "")) ? [v === "" || v === null || v === void 0 ? null : String(v) === "true"] : [null, "اختار شكل الفيديو."];
    const s = str(v); if (must && !s) return [null, "عبّي خانة " + label + "."]; if (s.length > max) return [null, label + " أطول من اللازم."];
    if (type === "status") return s in PUB ? [s] : [null, "اختار الظهور."]; if (type === "album") return ALBUMS.includes(s) ? [s] : [null, "اختار التصنيف."];
    if (type === "date") return !s || parseDate(s) ? [s] : [null, label + ": التاريخ مش صحيح."]; if (type === "phone") return validPhone(s) ? [s] : [null, "اكتب رقم صحيح مع رمز الدولة."];
    if ((type === "link" || type === "image") && s) { const u = https(s); return u ? [u] : [null, label + ": الرابط لازم يبدأ بـ https://"]; }
    return [s];
  }
  /** The file id inside a Google Drive link, or "". Folder links have none. */
  function driveId(v) {
    const u = https(v) && new URL(str(v)); if (!u) return "";
    const id = u.hostname === "drive.google.com" ? (/^\/(?:a\/[^/]+\/)?file\/(?:u\/\d+\/)?d\/([^/]+)/.exec(u.pathname) || [])[1] || (/^\/(open|uc|thumbnail)$/.test(u.pathname) ? u.searchParams.get("id") : "") : u.hostname === "lh3.googleusercontent.com" ? (/^\/d\/([^/=]+)/.exec(u.pathname) || [])[1] : "";
    return id && /^[\w-]{20,100}$/.test(id) ? id : "";
  }
  const driveKey = (v) => { const k = (/[?&]resourcekey=([\w-]{5,60})(?:[&#]|$)/.exec(str(v)) || [])[1]; return k ? "?resourcekey=" + k : ""; };
  const drivePhoto = (id, w) => "https://lh3.googleusercontent.com/d/" + id + "=w" + (w || 2000);
  /** YouTube, Vimeo or Google Drive address -> the one safe form we store. */
  function videoLink(v) {
    const u = https(v) && new URL(str(v)); if (!u) return null; const h = u.hostname.replace(/^(www|m)\./, ""); let m;
    if (h === "youtu.be") m = /^\/([\w-]{11})(?:\/|$)/.exec(u.pathname); else if (h === "youtube.com") m = u.pathname === "/watch" ? /^([\w-]{11})$/.exec(u.searchParams.get("v") || "") : /^\/(?:shorts|embed|live)\/([\w-]{11})(?:\/|$)/.exec(u.pathname);
    if (m) return { kind: "youtube", short: /^\/shorts\//.test(u.pathname), id: m[1], url: "https://www.youtube.com/watch?v=" + m[1], thumb: "https://i.ytimg.com/vi/" + m[1] + "/hqdefault.jpg" };
    const gd = driveId(v); if (gd && u.hostname === "drive.google.com") return { kind: "drive", id: gd, url: "https://drive.google.com/file/d/" + gd + "/view" + driveKey(v), thumb: drivePhoto(gd, 1200) };
    if (h === "vimeo.com" || h === "player.vimeo.com") { m = /^\/(?:video\/|channels\/[\w-]+\/)?(\d{6,12})(?:\/([0-9a-f]{6,20}))?(?:\/|$)/.exec(u.pathname); if (m) return { kind: "vimeo", id: m[1], url: "https://vimeo.com/" + m[1] + (m[2] ? "/" + m[2] : ""), thumb: "" }; }
    return null;
  }
  /** Player address, so a video plays inside our own page. Only for links videoLink accepts. */
  function embedUrl(v) {
    const x = videoLink(v); if (!x) return "";
    if (x.kind === "youtube") return "https://www.youtube-nocookie.com/embed/" + x.id + "?rel=0&playsinline=1";
    if (x.kind === "drive") return "https://drive.google.com/file/d/" + x.id + "/preview" + driveKey(v);
    const hash = x.url.split("/")[4]; return "https://player.vimeo.com/video/" + x.id + "?dnt=1&title=0&byline=0&portrait=0" + (hash ? "&h=" + hash : "");
  }
  root.JD = { latin, digits, holds, embedUrl, driveId, drivePhoto, ALBUMS, ALBUM_AR, SHAPES, PUB, SITE, siteField, videoLink, ACADEMY, ROLES, STATUS, statuses, canSee, canManage, canBook, EXPERIENCE, SERVICES, DRONES, COURSES, KINDS, TIMES, str, iso, dateText, minutes, overlaps, serviceLabel, validEmail, validPhone, waNumber, ago, normalize, bookingError, bookingPayload, details, svcOf };
})(typeof window === "undefined" ? globalThis : window);
