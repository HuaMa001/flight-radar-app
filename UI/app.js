const DATA_URL = "./data/dashboard.json";
let allFlights = [];
let activeAirport = "ALL";

const $ = (id) => document.getElementById(id);
const safeText = (value, fallback = "未知") =>
  value === null || value === undefined || value === "" ? fallback : String(value);

function airportName(code) {
  return ({TPE:"桃園 TPE",TSA:"松山 TSA",KHH:"高雄 KHH",RMQ:"台中 RMQ"})[code] || code;
}

function formatEta(flight) {
  if (flight.eta_time && flight.eta_time !== "未知") {
    const match = flight.eta_time.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
    if (match) return `${match[2]}/${match[3]} ${match[4]}:${match[5]}`;
  }
  if (flight.arr_ts) {
    return new Intl.DateTimeFormat("zh-TW", {
      timeZone:"Asia/Taipei",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",hour12:false
    }).format(new Date(flight.arr_ts * 1000));
  }
  return "時間未知";
}

function landingStatus(flight) {
  if (!flight.arr_ts) return {label:"時間未知",className:""};
  const hours = (flight.arr_ts * 1000 - Date.now()) / 3600000;
  if (hours <= 3) return {label:"即將降落",className:"urgent"};
  if (hours <= 8) return {label:"稍後降落",className:"soon"};
  return {label:"預計降落",className:""};
}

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
  airport.textContent = airportName(safeText(flight.destination));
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
  eta.textContent = formatEta(flight);
  const status = landingStatus(flight);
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
    const matchesAirport = activeAirport === "ALL" || f.destination === activeAirport;
    const haystack = [f.flight_number,f.registration,f.aircraft,f.route,f.origin,f.destination]
      .map(v => safeText(v,"")).join(" ").toLowerCase();
    return matchesAirport && haystack.includes(query);
  });

  $("flight-list").replaceChildren();
  $("result-count").textContent = `${filtered.length} 架航班`;

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = allFlights.length ? "沒有符合條件的航班。" : "目前沒有監控目標預計降落台灣。下次掃描後會自動更新。";
    $("flight-list").appendChild(empty);
    return;
  }
  filtered.forEach(f => $("flight-list").appendChild(makeFlightCard(f)));
}

async function loadDashboard() {
  $("system-state").textContent = "更新中";
  $("refresh-button").disabled = true;
  try {
    const response = await fetch(`${DATA_URL}?t=${Date.now()}`, {cache:"no-store"});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    allFlights = Array.isArray(data.flights) ? data.flights : [];
    $("monitor-count").textContent = safeText(data.monitor_count, "—");
    $("arrival-count").textContent = safeText(data.arrival_count, allFlights.length);
    $("updated-at").textContent = safeText(data.generated_at_text, "未知");
    $("system-state").textContent = "資料已載入";

    if (data.generated_at) {
      const ageMinutes = Math.max(0, Math.floor((Date.now() - new Date(data.generated_at).getTime()) / 60000));
      $("update-age").textContent = ageMinutes < 2 ? "剛剛更新" : `${ageMinutes} 分鐘前更新`;
    } else {
      $("update-age").textContent = "以台灣時間顯示";
    }
    renderFlights();
  } catch (error) {
    $("system-state").textContent = "資料讀取失敗";
    $("flight-list").innerHTML = '<div class="empty-state">目前無法讀取航班資料，請稍後重新整理。</div>';
    console.error("Dashboard data load failed:", error);
  } finally {
    $("refresh-button").disabled = false;
  }
}

document.querySelectorAll(".filter").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    activeAirport = button.dataset.airport;
    renderFlights();
  });
});
$("search-input").addEventListener("input", renderFlights);
$("refresh-button").addEventListener("click", loadDashboard);
loadDashboard();
