'use strict';

// ===================== GAME DATA =====================
const ROUNDS_DATA = [
  {
    filename: 'image_from_ios_720.jpg',
    lat: 35.3496,
    lng: -106.5453,
    year: 2025,
    description: 'Making guacamole with the UX team at All Seesaw 2025'
  },
  {
    filename: 'IMG_2085.jpg',
    lat: 32.19439,
    lng: -110.61618,
    year: 2023,
    description: 'Having fun with the Student Learning Team at Saguaro National Park all Seesaw 2023'
  },
  {
    filename: 'IMG_2770.jpg',
    lat: 38.93874,
    lng: -120.04133,
    year: 2024,
    description: 'Cold plunge with Bryan and Steven at Lake Tahoe'
  },
  {
    filename: 'PXL_20250513_010010096.jpg',
    lat: 37.7708,
    lng: -122.3924,
    year: 2025,
    description: 'Hanging out in San Francisco with lots of Seesawers for team offsites'
  },
  {
    filename: 'untitled-249.jpg',
    lat: 32.7741,
    lng: -117.2399,
    year: 2024,
    description: 'Nate and Matt hanging with their company at All Seesaw 2024 in San Diego'
  },
];

// ===================== GAME STATE =====================
const state = {
  shuffledRounds: [],
  currentRound: 0,
  totalScore: 0,
  roundResults: [],

  // Per-round guess state
  pinPlaced: false,
  sliderMoved: false,
  guessLat: null,
  guessLng: null,
  guessYear: 2010,

  // Leaflet instances
  guessMap: null,
  guessMarker: null,
  resultMap: null,
};

// ===================== UTILITIES =====================
function toRad(deg) {
  return deg * Math.PI / 180;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatNum(n) {
  return n.toLocaleString();
}

// ===================== SCORING =====================
function calcLocationScore(guessLat, guessLng, actualLat, actualLng) {
  const distKm = haversineKm(guessLat, guessLng, actualLat, actualLng);
  const score = Math.max(0, Math.round(5000 * Math.pow(0.99866, distKm)));
  return { score, distKm };
}

function calcYearScore(guessYear, actualYear) {
  const diff = Math.abs(actualYear - guessYear);
  return Math.max(0, Math.round(5000 * Math.pow(0.8, diff)));
}

// ===================== SCREEN MANAGEMENT =====================
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ===================== GAME FLOW =====================
function startGame() {
  state.shuffledRounds = shuffleArray(ROUNDS_DATA);
  state.currentRound = 0;
  state.totalScore = 0;
  state.roundResults = [];
  preloadImages();
  startRound(0);
}

function preloadImages() {
  state.shuffledRounds.forEach(r => {
    const img = new Image();
    img.src = `images/${r.filename}`;
  });
}

function startRound(index) {
  const round = state.shuffledRounds[index];

  // Reset per-round state
  state.pinPlaced = false;
  state.sliderMoved = false;
  state.guessLat = null;
  state.guessLng = null;
  state.guessYear = 2010;

  // Update HUD
  document.getElementById('round-label').textContent =
    `Round ${index + 1} of ${state.shuffledRounds.length}`;
  document.getElementById('hud-score').textContent =
    `${formatNum(state.totalScore)} pts`;

  // Load photo (fade)
  const photo = document.getElementById('round-photo');
  photo.style.opacity = '0';
  photo.onload = () => { photo.style.opacity = '1'; };
  photo.src = `images/${round.filename}`;

  // Reset slider
  const slider = document.getElementById('year-slider');
  slider.value = 2010;
  document.getElementById('year-value').textContent = '2010';

  // Reset submit
  updateSubmitButton();

  // Reset map card
  const mapCard = document.getElementById('map-card');
  mapCard.classList.remove('map-expanded');
  mapCard.classList.add('map-collapsed');

  // Initialize guess map
  initGuessMap();

  showScreen('screen-game');
}

// ===================== GUESS MAP =====================
function initGuessMap() {
  // Destroy existing map to avoid "container already initialized" error
  if (state.guessMap) {
    state.guessMap.remove();
    state.guessMap = null;
    state.guessMarker = null;
  }

  state.guessMap = L.map('map-container', {
    center: [39.5, -98.35],
    zoom: 3,
    zoomControl: true,
    attributionControl: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(state.guessMap);

  state.guessMap.on('click', function (e) {
    placeGuessPin(e.latlng.lat, e.latlng.lng);
  });
}

function expandMapCard() {
  const card = document.getElementById('map-card');
  if (card.classList.contains('map-expanded')) return;
  card.classList.remove('map-collapsed');
  card.classList.add('map-expanded');
  // Must call invalidateSize after CSS transition completes (320ms)
  setTimeout(() => {
    if (state.guessMap) state.guessMap.invalidateSize();
  }, 340);
}

function makeGuessMarkerIcon() {
  return L.divIcon({
    className: '',
    html: '<div class="marker-pin guess"></div>',
    iconSize: [18, 18],
    iconAnchor: [9, 18],
  });
}

function placeGuessPin(lat, lng) {
  state.guessLat = lat;
  state.guessLng = lng;
  state.pinPlaced = true;

  if (state.guessMarker) {
    state.guessMarker.setLatLng([lat, lng]);
  } else {
    state.guessMarker = L.marker([lat, lng], {
      icon: makeGuessMarkerIcon(),
      draggable: true,
    }).addTo(state.guessMap);

    state.guessMarker.on('dragend', function (e) {
      const pos = e.target.getLatLng();
      state.guessLat = pos.lat;
      state.guessLng = pos.lng;
    });
  }

  updateSubmitButton();
}

// ===================== SUBMIT GATING =====================
function updateSubmitButton() {
  const btn = document.getElementById('btn-submit');
  const hint = document.getElementById('submit-hint');
  const ready = state.pinPlaced && state.sliderMoved;
  btn.disabled = !ready;

  if (!state.pinPlaced && !state.sliderMoved) {
    hint.textContent = 'Drop a pin & move the year slider';
  } else if (!state.pinPlaced) {
    hint.textContent = 'Click the map to drop a pin';
  } else if (!state.sliderMoved) {
    hint.textContent = 'Move the slider to pick a year';
  } else {
    hint.textContent = '';
  }
}

// ===================== SUBMIT GUESS =====================
function submitGuess() {
  const round = state.shuffledRounds[state.currentRound];
  const { score: locationScore, distKm } = calcLocationScore(
    state.guessLat, state.guessLng, round.lat, round.lng
  );
  const yearScore = calcYearScore(state.guessYear, round.year);
  const roundTotal = locationScore + yearScore;

  state.totalScore += roundTotal;

  const result = {
    round: state.currentRound + 1,
    locationScore,
    yearScore,
    roundTotal,
    distKm,
    guessLat: state.guessLat,
    guessLng: state.guessLng,
    guessYear: state.guessYear,
    actualLat: round.lat,
    actualLng: round.lng,
    actualYear: round.year,
    description: round.description,
  };

  state.roundResults.push(result);
  showResultScreen(result);
}

// ===================== RESULT SCREEN =====================
function showResultScreen(result) {
  const isLast = state.currentRound === state.shuffledRounds.length - 1;

  document.getElementById('result-round-label').textContent =
    `Round ${result.round} of ${state.shuffledRounds.length}`;
  document.getElementById('result-description').textContent = result.description;
  document.getElementById('result-location-score').textContent = formatNum(result.locationScore);
  document.getElementById('result-year-score').textContent = formatNum(result.yearScore);
  document.getElementById('result-round-total').textContent = formatNum(result.roundTotal);
  document.getElementById('result-cumulative').textContent =
    `${formatNum(state.totalScore)} / ${formatNum(state.shuffledRounds.length * 10000)}`;

  const distLabel = result.distKm < 1
    ? 'Exact location!'
    : `${Math.round(result.distKm).toLocaleString()} km away`;
  document.getElementById('result-distance').textContent = distLabel;

  const yearDiff = result.guessYear - result.actualYear;
  let yearLabel;
  if (yearDiff === 0) {
    yearLabel = 'Exact year!';
  } else if (yearDiff > 0) {
    yearLabel = `Guessed ${result.guessYear} · ${yearDiff} year${yearDiff > 1 ? 's' : ''} too late`;
  } else {
    yearLabel = `Guessed ${result.guessYear} · ${Math.abs(yearDiff)} year${Math.abs(yearDiff) > 1 ? 's' : ''} too early`;
  }
  document.getElementById('result-year-detail').textContent = yearLabel;

  document.getElementById('btn-next').textContent = isLast ? 'See Final Score' : 'Next Round';

  showScreen('screen-result');
  initResultMap(result);
}

function makeActualMarkerIcon() {
  return L.divIcon({
    className: '',
    html: '<div class="marker-pin actual"></div>',
    iconSize: [18, 18],
    iconAnchor: [9, 18],
  });
}

function initResultMap(result) {
  if (state.resultMap) {
    state.resultMap.remove();
    state.resultMap = null;
  }

  state.resultMap = L.map('result-map-container', {
    zoomControl: true,
    attributionControl: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(state.resultMap);

  // Actual location marker (green)
  L.marker([result.actualLat, result.actualLng], { icon: makeActualMarkerIcon() })
    .addTo(state.resultMap)
    .bindPopup('<strong>Actual location</strong>')
    .openPopup();

  // Guess marker (red)
  L.marker([result.guessLat, result.guessLng], { icon: makeGuessMarkerIcon() })
    .addTo(state.resultMap)
    .bindPopup(`Your guess`);

  // Dashed line between points
  L.polyline(
    [[result.actualLat, result.actualLng], [result.guessLat, result.guessLng]],
    { color: '#f5c518', weight: 2, dashArray: '8, 6', opacity: 0.8 }
  ).addTo(state.resultMap);

  // Fit both markers in view
  const bounds = L.latLngBounds(
    [result.actualLat, result.actualLng],
    [result.guessLat, result.guessLng]
  );

  // Expand bounds slightly if points are very close (prevents extreme zoom)
  state.resultMap.fitBounds(bounds, { padding: [60, 60], maxZoom: 10 });

  // invalidateSize after screen is visible
  setTimeout(() => {
    if (state.resultMap) state.resultMap.invalidateSize();
  }, 120);
}

// ===================== NEXT ROUND / FINAL =====================
function nextRound() {
  const isLast = state.currentRound === state.shuffledRounds.length - 1;
  if (isLast) {
    showFinalScreen();
  } else {
    state.currentRound++;
    startRound(state.currentRound);
  }
}

function showFinalScreen() {
  document.getElementById('final-score-number').textContent = formatNum(state.totalScore);
  document.getElementById('final-score-number').parentElement
    .querySelector('.final-score-denom').textContent =
    `/ ${formatNum(state.shuffledRounds.length * 10000)}`;

  // Grade
  const pct = state.totalScore / (state.shuffledRounds.length * 10000);
  let grade;
  if (pct >= 0.90) grade = 'Seesaw Legend';
  else if (pct >= 0.75) grade = 'Expert Explorer';
  else if (pct >= 0.55) grade = 'Seasoned Traveler';
  else if (pct >= 0.35) grade = 'Weekend Wanderer';
  else grade = 'Armchair Adventurer';
  document.getElementById('final-grade').textContent = grade;

  // Table
  const tbody = document.getElementById('final-breakdown-body');
  tbody.innerHTML = '';
  let totalLoc = 0, totalYr = 0;

  state.roundResults.forEach(r => {
    totalLoc += r.locationScore;
    totalYr += r.yearScore;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${r.round}</td>
      <td>${formatNum(r.locationScore)}</td>
      <td>${formatNum(r.yearScore)}</td>
      <td>${formatNum(r.roundTotal)}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('ft-location').textContent = formatNum(totalLoc);
  document.getElementById('ft-year').textContent = formatNum(totalYr);
  document.getElementById('ft-total').textContent = formatNum(state.totalScore);

  showScreen('screen-final');
}

// ===================== RESET =====================
function resetGame() {
  if (state.guessMap) { state.guessMap.remove(); state.guessMap = null; }
  if (state.resultMap) { state.resultMap.remove(); state.resultMap = null; }
  state.guessMarker = null;
  showScreen('screen-start');
}

// ===================== EVENT WIRING =====================
document.addEventListener('DOMContentLoaded', () => {
  // Start button
  document.getElementById('btn-start').addEventListener('click', startGame);

  // Map card expand on click (collapsed state only)
  document.getElementById('map-card').addEventListener('click', function (e) {
    if (this.classList.contains('map-collapsed')) {
      expandMapCard();
    }
  });

  // Year slider
  const slider = document.getElementById('year-slider');
  slider.addEventListener('input', () => {
    const val = parseInt(slider.value, 10);
    state.guessYear = val;
    state.sliderMoved = true;
    document.getElementById('year-value').textContent = val;
    updateSubmitButton();
  });

  // Submit
  document.getElementById('btn-submit').addEventListener('click', submitGuess);

  // Next round
  document.getElementById('btn-next').addEventListener('click', nextRound);

  // Play again
  document.getElementById('btn-play-again').addEventListener('click', resetGame);
});
