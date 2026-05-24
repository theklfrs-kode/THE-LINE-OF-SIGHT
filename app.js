// LINE OF SIGHT
// Uses GPS and device orientation when available.
// iPhone Safari requires HTTPS plus explicit motion permission.

const STOCKWELL = { lat: 51.4725, lon: -0.1222, name: "STOCKWELL" };
const MATHEW = { lat: 53.4061, lon: -2.9876, name: "MATHEW STREET" };

const $ = id => document.getElementById(id);

let here = null;
let heading = 0;
let hasHeading = false;
let manualMode = false;

$("startBtn").addEventListener("click", () => {
  requestLocation();
  startOrientation();
});

$("permissionBtn").addEventListener("click", async () => {
  await requestOrientationPermission();
  startOrientation();
});

$("manualBtn").addEventListener("click", () => {
  const lat = parseFloat($("latInput").value);
  const lon = parseFloat($("lonInput").value);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    here = { lat, lon };
    $("status").textContent = "MANUAL POSITION SET";
    updateAll();
  } else {
    $("status").textContent = "ENTER VALID COORDINATES";
  }
});

$("manualHeading").addEventListener("input", e => {
  manualMode = true;
  heading = parseInt(e.target.value, 10);
  hasHeading = true;
  $("manualHeadingLabel").textContent = `${heading}°`;
  updateAll();
});

function requestLocation() {
  if (!navigator.geolocation) {
    $("status").textContent = "GPS NOT AVAILABLE";
    return;
  }
  $("status").textContent = "ACQUIRING POSITION";
  navigator.geolocation.watchPosition(
    pos => {
      here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      $("status").textContent = "POSITION LOCKED";
      updateAll();
    },
    err => {
      $("status").textContent = "GPS REFUSED";
      $("interpretation").textContent = "GPS needs HTTPS on iPhone. Publish with GitHub Pages and open the live link.";
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 3000 }
  );
}

async function requestOrientationPermission() {
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      const response = await DeviceOrientationEvent.requestPermission();
      $("status").textContent = response === "granted" ? "COMPASS PERMISSION GRANTED" : "COMPASS PERMISSION DENIED";
      return response === "granted";
    }
    $("status").textContent = "COMPASS PERMISSION NOT REQUIRED";
    return true;
  } catch(e) {
    $("status").textContent = "COMPASS PERMISSION ERROR";
    return false;
  }
}

function startOrientation() {
  window.addEventListener("deviceorientationabsolute", handleOrientation, true);
  window.addEventListener("deviceorientation", handleOrientation, true);
}

function handleOrientation(event) {
  if (manualMode) return;
  let h = null;

  // iOS Safari often provides webkitCompassHeading.
  if (typeof event.webkitCompassHeading === "number") {
    h = event.webkitCompassHeading;
  } else if (event.absolute && typeof event.alpha === "number") {
    h = 360 - event.alpha;
  } else if (typeof event.alpha === "number") {
    h = 360 - event.alpha;
  }

  if (h !== null && Number.isFinite(h)) {
    heading = normalize(h);
    hasHeading = true;
    updateAll();
  }
}

function updateAll() {
  if (!here) {
    $("interpretation").textContent = "Awaiting position. Allow GPS or enter coordinates manually.";
    return;
  }

  const nearestLine = nearestPointOnSegment(here, STOCKWELL, MATHEW);
  const lineBearing = bearingTo(here, nearestLine);
  const lineMiles = haversine(here, nearestLine) * 0.621371;
  const stockwellBearing = bearingTo(here, STOCKWELL);
  const stockwellMiles = haversine(here, STOCKWELL) * 0.621371;
  const mathewBearing = bearingTo(here, MATHEW);
  const mathewMiles = haversine(here, MATHEW) * 0.621371;

  $("lineDistance").textContent = formatDistanceMiles(lineMiles);
  $("lineBearing").textContent = `${Math.round(lineBearing)}°`;
  $("stockwellBearing").textContent = `${Math.round(stockwellBearing)}°`;
  $("mathewBearing").textContent = `${Math.round(mathewBearing)}°`;

  $("lineTargetMeta").textContent = `${formatDistanceMiles(lineMiles)} · ${Math.round(lineBearing)}°`;
  $("stockwellMeta").textContent = `${formatDistanceMiles(stockwellMiles)} · ${Math.round(stockwellBearing)}°`;
  $("mathewMeta").textContent = `${formatDistanceMiles(mathewMiles)} · ${Math.round(mathewBearing)}°`;

  if (!hasHeading) {
    $("heading").textContent = "--°";
    $("interpretation").textContent = "Position locked. Compass still asleep. Tap the iPhone compass permission button or use manual compass mode.";
    positionTargetsWithoutHeading(lineBearing, stockwellBearing, mathewBearing);
    return;
  }

  $("heading").textContent = `${Math.round(heading)}°`;
  $("dial").style.transform = `rotate(${-heading}deg)`;

  positionTarget("targetLine", lineBearing, 0);
  positionTarget("targetStockwell", stockwellBearing, 52);
  positionTarget("targetMathew", mathewBearing, 104);

  const delta = smallestAngle(lineBearing - heading);
  $("interpretation").textContent = interpretation(delta, lineMiles, stockwellBearing, mathewBearing);
}

function positionTargetsWithoutHeading(lineBearing, stockwellBearing, mathewBearing) {
  // Place targets in approximate compass order until heading arrives.
  positionTargetByOffset("targetLine", 0);
  positionTargetByOffset("targetStockwell", -110);
  positionTargetByOffset("targetMathew", 110);
}

function positionTarget(id, targetBearing, verticalOffset) {
  const delta = smallestAngle(targetBearing - heading);
  const maxAngle = 90; // Visible field ±90 degrees.
  const clamped = Math.max(-maxAngle, Math.min(maxAngle, delta));
  const x = (clamped / maxAngle) * 44; // vw-ish percent from center.
  const opacity = Math.abs(delta) > 120 ? 0.22 : Math.abs(delta) > 90 ? 0.45 : 1;
  const scale = Math.abs(delta) < 8 ? 1.18 : 1;
  const el = $(id);
  el.style.transform = `translateX(${x}vw) translateY(${verticalOffset}px) scale(${scale})`;
  el.style.opacity = opacity;
}

function positionTargetByOffset(id, offset) {
  const el = $(id);
  el.style.transform = `translateX(${offset}px)`;
  el.style.opacity = 0.72;
}

function interpretation(delta, lineMiles) {
  const abs = Math.abs(delta);
  if (lineMiles <= 0.023 && abs < 8) return "Direct alignment. You are looking along the hidden weather of THE K-LINE.";
  if (abs < 5) return "THE K-LINE is dead ahead. Hold the horizon. Do not blink for 2.3 seconds.";
  if (abs < 15) return `THE K-LINE is almost ahead. Adjust ${delta > 0 ? "right" : "left"} by ${Math.round(abs)}°.`;
  if (lineMiles <= 2.3) return "You are inside the 2.3 mile corridor. The line is close, even when your gaze wanders.";
  return `Turn ${delta > 0 ? "right" : "left"} ${Math.round(abs)}° to face the nearest point on THE K-LINE.`;
}

function nearestPointOnSegment(p, a, b) {
  const lat0 = (a.lat + b.lat + p.lat) / 3 * Math.PI/180;
  const ax = a.lon * Math.cos(lat0), ay = a.lat;
  const bx = b.lon * Math.cos(lat0), by = b.lat;
  const px = p.lon * Math.cos(lat0), py = p.lat;
  const abx = bx - ax, aby = by - ay;
  const apx = px - ax, apy = py - ay;
  let t = (apx*abx + apy*aby) / (abx*abx + aby*aby);
  t = Math.max(0, Math.min(1, t));
  const x = ax + t*abx;
  const y = ay + t*aby;
  return { lat: y, lon: x / Math.cos(lat0), t };
}

function haversine(a, b) {
  const R = 6371;
  const dLat = deg(b.lat - a.lat);
  const dLon = deg(b.lon - a.lon);
  const lat1 = deg(a.lat), lat2 = deg(b.lat);
  const h = Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function bearingTo(a, b) {
  const lat1 = deg(a.lat), lat2 = deg(b.lat), dLon = deg(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1)*Math.sin(lat2) - Math.sin(lat1)*Math.cos(lat2)*Math.cos(dLon);
  return normalize(Math.atan2(y, x) * 180/Math.PI);
}

function smallestAngle(a) {
  return ((a + 540) % 360) - 180;
}

function normalize(a) {
  return (a % 360 + 360) % 360;
}

function deg(n){ return n * Math.PI / 180; }

function formatDistanceMiles(miles) {
  if (miles < 0.001) return "0 ft";
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  if (miles < 10) return `${miles.toFixed(2)} mi`;
  return `${Math.round(miles)} mi`;
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
