const LANDING_URL = "./data/landing.json";
const TAKEOFF_URL = "./data/takeoff.json";
const OVERSEAS_TAKEOFF_URL = "./data/overseas_takeoff.json";
const OVERSEAS_LANDING_URL = "./data/overseas_landing.json";
let allFlights = [];
let activeAirport = "ALL";
let activeDirection = "ALL";
let overseasFlights = [];
let overseasAirports = [];
let activeOverseasAirport = "ALL";
let activeOverseasDirection = "ALL";
let overseasAirportNames = {};

const $ = (id) => document.getElementById(id);
const safeText = (value, fallback = "未知") =>
  value === null || value === undefined || value === "" ? fallback : String(value);

function airportName(code) {
  const tw = ({TPE:"桃園 TPE",TSA:"松山 TSA",KHH:"高雄 KHH",RMQ:"台中 RMQ"})[code];
  if (tw) return tw;
  const name = overseasAirportNames[code];
  return name ? `${name} ${code}` : code;
}

function formatEventTime(flight) {
  const raw = flight.event_time || flight.eta_time;
  if (raw && raw !== "未知") {
    const match = raw.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
    if (match) return `${match[2]}/${match[3]} ${match[4]}:${match[5]}`;
  }
  const ts = flight.event_ts || flight.arr_ts;
  if (ts) return new Intl.DateTimeFormat("zh-TW", {
    timeZone:"Asia/Taipei",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hour12:false
  }).format(new Date(ts * 1000));
  return "時間未知";
}

function flightStatus(flight) {
  const ts = flight.event_ts || flight.arr_ts;
  if (!ts) return {label:"時間未知",className:""};
  const hours = (ts * 1000 - Date.now()) / 3600000;
  if (flight.direction === "takeoff") {
    if (hours < 0) return {label:"起飛時間已過",className:""};
    if (hours <= 1) return {label:"即將起飛",className:"urgent"};
    return {label:"預計起飛",className:"soon"};
  }
  if (hours <= 3) return {label:"即將降落",className:"urgent"};
  if (hours <= 8) return {label:"稍後降落",className:"soon"};
  return {label:"預計降落",className:""};
}

// ===== 圖片燈箱 =====
function openLightbox(url, caption) {
  closeLightbox();
  const overlay = document.createElement("div");
  overlay.id = "lightbox";
  overlay.className = "lightbox";
  // 關鍵樣式內嵌：即使 style.css 尚未更新或被快取，燈箱仍會正確浮在最上層
  overlay.style.cssText = "position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(5,10,18,.92);padding:24px;cursor:zoom-out;box-sizing:border-box";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");

  const closeBtn = document.createElement("button");
  closeBtn.className = "lightbox-close";
  closeBtn.type = "button";
  closeBtn.style.cssText = "position:absolute;top:14px;right:14px;width:40px;height:40px;border:0;border-radius:50%;background:#26364b;color:#fff;font-size:18px;cursor:pointer";
  closeBtn.setAttribute("aria-label", "關閉");
  closeBtn.textContent = "✕";

  const fig = document.createElement("figure");
  fig.style.cssText = "margin:0;max-width:100%;max-height:100%;display:flex;flex-direction:column;align-items:center;gap:10px";
  const img = document.createElement("img");
  img.alt = caption;
  img.style.cssText = "width:min(92vw,820px);height:auto;max-height:78vh;border-radius:10px;object-fit:contain;background:#26364b";
  img.referrerPolicy = "no-referrer";
  // 直接顯示資料中的原始圖片網址（PlaneSpotters 只提供 _280 縮圖，沒有更大的尺寸），以 CSS 放大
  img.src = url;
  const cap = document.createElement("figcaption");
  cap.style.cssText = "color:#cfe0f5;font-size:14px;text-align:center";
  cap.textContent = caption;
  img.onerror = () => {
    cap.textContent = `${caption}（圖片無法載入）`;
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = " 在新分頁開啟原圖";
    link.style.cssText = "color:#7fb2ff";
    link.addEventListener("click", e => e.stopPropagation());
    cap.appendChild(link);
  };
  fig.append(img, cap);

  overlay.append(closeBtn, fig);
  overlay.addEventListener("click", e => { if (e.target !== img) closeLightbox(); });
  document.body.appendChild(overlay);
  document.body.classList.add("no-scroll");
  document.body.style.overflow = "hidden";
  closeBtn.focus();
}

function closeLightbox() {
  const el = document.getElementById("lightbox");
  if (el) el.remove();
  document.body.classList.remove("no-scroll");
  document.body.style.overflow = "";
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeLightbox(); });

function makeFlightCard(flight) {
  const card = document.createElement("article");
  card.className = "flight-card";

  if (flight.image_url) {
    const img = document.createElement("img");
    img.className = "flight-photo";
    img.src = flight.image_url;
    img.alt = `${safeText(flight.registration)} 飛機照片`;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => {
      const placeholder = document.createElement("div");
      placeholder.className = "flight-photo photo-placeholder";
      placeholder.textContent = "✈";
      img.replaceWith(placeholder);
    };
    img.classList.add("zoomable");
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.title = "點擊放大";
    const caption = `${safeText(flight.registration)} · ${safeText(flight.flight_number)} · ${safeText(flight.aircraft)}`;
    img.addEventListener("click", () => openLightbox(flight.image_url, caption));
    img.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(flight.image_url, caption); }
    });
    card.appendChild(img);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "flight-photo photo-placeholder";
    placeholder.textContent = "✈";
    card.appendChild(placeholder);
  }

  const main = document.createElement("div");
  main.className = "flight-main";
  const top = document.createElement("div");
  top.className = "flight-top";
  const route = document.createElement("span");
  route.className = "route";
  route.textContent = `${safeText(flight.origin)} → ${safeText(flight.destination)}`;
  const airport = document.createElement("span");
  airport.className = "airport-tag";
  airport.textContent = airportName(flight.direction === "takeoff" ? safeText(flight.origin) : safeText(flight.destination));
  top.append(route, airport);

  const number = document.createElement("div");
  number.className = "flight-number";
  number.textContent = safeText(flight.flight_number);
  const meta = document.createElement("div");
  meta.className = "meta";
  const reg = document.createElement("span");
  reg.innerHTML = "註冊號 <b></b>";
  reg.querySelector("b").textContent = safeText(flight.registration);
  const aircraft = document.createElement("span");
  aircraft.innerHTML = "機型 <b></b>";
  aircraft.querySelector("b").textContent = safeText(flight.aircraft);
  meta.append(reg, aircraft);
  main.append(top, number, meta);
  card.appendChild(main);

  const side = document.createElement("div");
  side.className = "flight-side";
  const eta = document.createElement("div");
  eta.className = "eta";
  eta.textContent = formatEventTime(flight);
  const status = flightStatus(flight);
  const badge = document.createElement("span");
  badge.className = `status ${status.className}`;
  badge.textContent = status.label;
  side.append(eta, badge);
  if (flight.fr24_url) {
    const link = document.createElement("a");
    link.className = "flight-link";
    link.href = flight.fr24_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "查看 FR24 ↗";
    side.appendChild(link);
  }
  card.appendChild(side);
  return card;
}

function renderFlights() {
  const query = $("search-input").value.trim().toLowerCase();
  const filtered = allFlights.filter(f => {
    const airport = f.direction === "takeoff" ? f.origin : f.destination;
    const matchesAirport = activeAirport === "ALL" || airport === activeAirport;
    const matchesDirection = activeDirection === "ALL" || f.direction === activeDirection;
    const haystack = [f.flight_number,f.registration,f.aircraft,f.route,f.origin,f.destination]
      .map(v => safeText(v,"")).join(" ").toLowerCase();
    return matchesAirport && matchesDirection && haystack.includes(query);
  });

  $("flight-list").replaceChildren();
  $("result-count").textContent = `${filtered.length} 架航班`;
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = allFlights.length ? "沒有符合條件的航班。" : "目前沒有符合條件的起飛或降落航班。下次掃描後會自動更新。";
    $("flight-list").appendChild(empty);
    return;
  }
  filtered.forEach(f => $("flight-list").appendChild(makeFlightCard(f)));
}

const overseasAirportOf = (f) => f.direction === "takeoff" ? f.origin : f.destination;

function renderOverseasFilters() {
  const box = $("overseas-filters");
  box.replaceChildren();
  const codes = ["ALL", ...Array.from(new Set([...overseasAirports, ...overseasFlights.map(overseasAirportOf)])).filter(Boolean)];
  if (!codes.includes(activeOverseasAirport)) activeOverseasAirport = "ALL";
  codes.forEach(code => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `filter${code === activeOverseasAirport ? " active" : ""}`;
    button.textContent = code === "ALL" ? "全部" : airportName(code);
    button.addEventListener("click", () => {
      activeOverseasAirport = code;
      renderOverseasFilters();
      renderOverseas();
    });
    box.appendChild(button);
  });
}

function renderOverseas() {
  const query = $("overseas-search").value.trim().toLowerCase();
  const filtered = overseasFlights.filter(f => {
    const matchesAirport = activeOverseasAirport === "ALL" || overseasAirportOf(f) === activeOverseasAirport;
    const matchesDirection = activeOverseasDirection === "ALL" || f.direction === activeOverseasDirection;
    const haystack = [f.flight_number,f.registration,f.aircraft,f.route,f.origin,f.destination]
      .map(v => safeText(v,"")).join(" ").toLowerCase();
    return matchesAirport && matchesDirection && haystack.includes(query);
  });
  $("overseas-list").replaceChildren();
  $("overseas-count").textContent = `${filtered.length} 架航班`;
  $("overseas-badge").textContent = overseasFlights.length;
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = overseasFlights.length
      ? "沒有符合條件的航班。"
      : (overseasAirports.length ? "追蹤的海外機場目前沒有符合條件的起降航班。" : "尚未設定海外追蹤機場（在 extra_airports.txt 新增機場代碼）。");
    $("overseas-list").appendChild(empty);
    return;
  }
  filtered.forEach(f => $("overseas-list").appendChild(makeFlightCard(f)));
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach(tab => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  $("panel-taiwan").hidden = name !== "taiwan";
  $("panel-overseas").hidden = name !== "overseas";
}

async function fetchJson(url) {
  const response = await fetch(`${url}?t=${Date.now()}`, {cache:"no-store"});
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

async function loadDashboard() {
  $("system-state").textContent = "更新中";
  $("refresh-button").disabled = true;
  try {
    const [landingResult, takeoffResult, osTakeoffResult, osLandingResult] = await Promise.allSettled([
      fetchJson(LANDING_URL), fetchJson(TAKEOFF_URL), fetchJson(OVERSEAS_TAKEOFF_URL), fetchJson(OVERSEAS_LANDING_URL)
    ]);
    const osTakeoff = osTakeoffResult.status === "fulfilled" ? osTakeoffResult.value : {flights:[],airports:[]};
    const osLanding = osLandingResult.status === "fulfilled" ? osLandingResult.value : {flights:[],airports:[]};
    overseasFlights = [
      ...(Array.isArray(osTakeoff.flights) ? osTakeoff.flights : []).map(f => ({...f,direction:"takeoff"})),
      ...(Array.isArray(osLanding.flights) ? osLanding.flights : []).map(f => ({...f,direction:"landing"}))
    ].sort((a,b) => ((a.event_ts || a.arr_ts || 0) - (b.event_ts || b.arr_ts || 0)));
    overseasAirports = Array.from(new Set([
      ...(Array.isArray(osTakeoff.airports) ? osTakeoff.airports : []),
      ...(Array.isArray(osLanding.airports) ? osLanding.airports : [])
    ]));
    overseasAirportNames = {...(osTakeoff.airport_names || {}), ...(osLanding.airport_names || {})};
    // 海外分頁摘要：監控目標、預計降落、預計起飛、資料更新時間
    $("os-monitor-count").textContent = Math.max(Number(osLanding.monitor_count || 0), Number(osTakeoff.monitor_count || 0)) || "—";
    $("os-arrival-count").textContent = overseasFlights.filter(f => f.direction === "landing").length;
    $("os-takeoff-count").textContent = overseasFlights.filter(f => f.direction === "takeoff").length;
    const osDates = [osTakeoff.generated_at, osLanding.generated_at].filter(Boolean).map(v => new Date(v));
    const osLatest = osDates.length ? new Date(Math.max(...osDates.map(d => d.getTime()))) : null;
    $("os-updated-at").textContent = osLatest ? new Intl.DateTimeFormat("zh-TW", {
      timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false
    }).format(osLatest) : "尚無資料";
    $("os-update-age").textContent = osLatest
      ? `${Math.max(0,Math.floor((Date.now()-osLatest.getTime())/60000))} 分鐘前更新`
      : "等待第一次監控";

    const landing = landingResult.status === "fulfilled" ? landingResult.value : {flights:[]};
    const takeoff = takeoffResult.status === "fulfilled" ? takeoffResult.value : {flights:[]};
    allFlights = [
      ...(Array.isArray(landing.flights) ? landing.flights : []).map(f => ({...f,direction:"landing"})),
      ...(Array.isArray(takeoff.flights) ? takeoff.flights : []).map(f => ({...f,direction:"takeoff"}))
    ].sort((a,b) => ((a.event_ts || a.dep_ts || a.arr_ts || 0) - (b.event_ts || b.dep_ts || b.arr_ts || 0)));

    $("monitor-count").textContent = Math.max(Number(landing.monitor_count || 0), Number(takeoff.monitor_count || 0)) || "—";
    $("arrival-count").textContent = allFlights.filter(f => f.direction === "landing").length;
    $("takeoff-count").textContent = allFlights.filter(f => f.direction === "takeoff").length;
    const dates = [landing.generated_at, takeoff.generated_at, osTakeoff.generated_at, osLanding.generated_at].filter(Boolean).map(v => new Date(v));
    const latest = dates.length ? new Date(Math.max(...dates.map(d => d.getTime()))) : null;
    $("updated-at").textContent = latest ? new Intl.DateTimeFormat("zh-TW", {
      timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false
    }).format(latest) : "尚無資料";
    $("system-state").textContent = (landingResult.status === "fulfilled" || takeoffResult.status === "fulfilled") ? "資料已載入" : "資料讀取失敗";
    $("update-age").textContent = latest
      ? `${Math.max(0,Math.floor((Date.now()-latest.getTime())/60000))} 分鐘前更新`
      : "等待第一次監控";
    renderFlights();
    renderOverseasFilters();
    renderOverseas();
  } catch (error) {
    $("system-state").textContent = "資料讀取失敗";
    $("flight-list").textContent = "目前無法讀取航班資料，請稍後重新整理。";
    console.error("Dashboard data load failed:", error);
  } finally {
    $("refresh-button").disabled = false;
  }
}

document.querySelectorAll(".filter[data-airport]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter[data-airport]").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    activeAirport = button.dataset.airport || "ALL";
    renderFlights();
  });
});
document.querySelectorAll(".direction-filter").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".direction-filter").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    activeDirection = button.dataset.direction;
    renderFlights();
  });
});
$("search-input").addEventListener("input", renderFlights);
$("overseas-search").addEventListener("input", renderOverseas);
document.querySelectorAll(".overseas-direction").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".overseas-direction").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    activeOverseasDirection = button.dataset.direction;
    renderOverseas();
  });
});
document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));
$("refresh-button").addEventListener("click", loadDashboard);
loadDashboard();
