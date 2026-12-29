const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const startScreen = document.getElementById("start-screen");
const instructionsScreen = document.getElementById("instructions-screen");
const pauseScreen = document.getElementById("pause-screen");
const gameOverScreen = document.getElementById("game-over-screen");
const winScreen = document.getElementById("win-screen");
const hud = document.getElementById("hud");
const startBtn = document.getElementById("start-btn");
const instructionsBtn = document.getElementById("instructions-btn");
const backBtn = document.getElementById("back-btn");
const resumeBtn = document.getElementById("resume-btn");
const retryBtn = document.getElementById("retry-btn");
const playAgainBtn = document.getElementById("play-again-btn");
const gameOverL1Btn = document.getElementById("gameover-l1-btn");
const gameOverL2Btn = document.getElementById("gameover-l2-btn");
const gameOverMenuBtn = document.getElementById("gameover-menu-btn");
const winL1Btn = document.getElementById("win-l1-btn");
const winL2Btn = document.getElementById("win-l2-btn");
const winMenuBtn = document.getElementById("win-menu-btn");
const levelButtons = document.querySelectorAll(".level-btn");
const levelValue = document.getElementById("level-value");
const healthValue = document.getElementById("health-value");
const healthFill = document.getElementById("health-fill");
const staminaValue = document.getElementById("stamina-value");
const staminaFill = document.getElementById("stamina-fill");
const batteryValue = document.getElementById("battery-value");
const medicineValue = document.getElementById("medicine-value");
const scoreValue = document.getElementById("score-value");
const timerHud = document.getElementById("timer-hud");
const timerValue = document.getElementById("timer-value");
const muteBtn = document.getElementById("mute-btn");
const finalScoreEl = document.getElementById("final-score");
const gameOverReasonEl = document.getElementById("gameover-reason");
const winScoreEl = document.getElementById("win-score");
const winReasonEl = document.getElementById("win-reason");
const toastEl = document.getElementById("toast");
const trainingBanner = document.getElementById("training-banner");
const stepMoveEl = document.getElementById("step-move");
const stepSprintEl = document.getElementById("step-sprint");
const stepMedicineEl = document.getElementById("step-medicine");
const stepHazardEl = document.getElementById("step-hazard");

const LEVEL_CONFIG = {
  1: { name: "Training", darkness: 0.72, beamLength: 320, drainRate: 0.6, timeLimit: null },
  2: { name: "Old Chapel", darkness: 0.9, beamLength: 225, drainRate: 1.9, timeLimit: 65 },
  3: { name: "Blood Moon", darkness: 0.94, beamLength: 190, drainRate: 2.4, timeLimit: null },
};

let trainingProgress = { moved: false, sprinted: false, medicine: false, hazard: false };

let selectedLevel = 1;
let timeLeft = null;
let audioCtx = null;
let ambienceGain = null;
let isMuted = false;
let lastDamageSound = 0;

function initAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume();
    return;
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audioCtx = new AudioContext();

  // Gentle jungle night wind ambience using filtered white noise
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 320;

  ambienceGain = audioCtx.createGain();
  ambienceGain.gain.value = isMuted ? 0 : 0.04;

  noise.connect(filter);
  filter.connect(ambienceGain);
  ambienceGain.connect(audioCtx.destination);
  noise.start();
}

function playSound(type) {
  if (isMuted || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (type === "pickup") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.23);
  } else if (type === "damage") {
    if (worldTime - lastDamageSound < 0.45) return;
    lastDamageSound = worldTime;
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.16);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now);
    osc.stop(now + 0.19);
  } else if (type === "click") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (type === "win") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(392, now);
    osc.frequency.setValueAtTime(523, now + 0.12);
    osc.frequency.setValueAtTime(659, now + 0.24);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.start(now);
    osc.stop(now + 0.56);
  } else if (type === "lose") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.45);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.start(now);
    osc.stop(now + 0.52);
  }
}

const GAME_STATE = {
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  GAME_OVER: "gameover",
  WIN: "win",
};

let damageFlash = 0;

let currentState = GAME_STATE.MENU;
let lastTime = 0;

const keys = new Set();

const player = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  vx: 0,
  vy: 0,
  radius: 14,
  speed: 205,
  sprintSpeed: 290,
  accel: 12,
  health: 100,
  stamina: 100,
  maxStamina: 100,
  battery: 100,
  flashlightOn: true,
  angle: 0,
  isMoving: false,
  walkTime: 0,
};

// Village environment data (Phase 2)
const houses = [
  { x: 110, y: 80, w: 130, h: 90, roofColor: "#2b2024", wallColor: "#1d191c", boarded: true },
  { x: 690, y: 75, w: 150, h: 100, roofColor: "#241d22", wallColor: "#181519", boarded: true },
  { x: 105, y: 350, w: 120, h: 95, roofColor: "#261f21", wallColor: "#191618", boarded: false },
  { x: 710, y: 355, w: 135, h: 90, roofColor: "#291e22", wallColor: "#1b171a", boarded: true },
];

const trees = [
  { x: 52, y: 65, r: 28 },
  { x: 48, y: 230, r: 34 },
  { x: 58, y: 475, r: 30 },
  { x: 330, y: 58, r: 26 },
  { x: 580, y: 52, r: 30 },
  { x: 905, y: 70, r: 32 },
  { x: 912, y: 250, r: 36 },
  { x: 898, y: 470, r: 29 },
  { x: 340, y: 485, r: 27 },
  { x: 590, y: 490, r: 31 },
];

const fences = [
  { x1: 245, y1: 175, x2: 330, y2: 175, brokenIndex: 2 },
  { x1: 600, y1: 180, x2: 685, y2: 180, brokenIndex: 1 },
  { x1: 230, y1: 345, x2: 320, y2: 345, brokenIndex: 3 },
  { x1: 615, y1: 350, x2: 705, y2: 350, brokenIndex: 1 },
];

const fogParticles = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 73) % canvas.width,
  y: (i * 47) % canvas.height,
  r: 70 + (i % 4) * 28,
  speedX: 8 + (i % 5) * 3,
  speedY: (i % 2 === 0 ? 1 : -1) * (2 + (i % 3)),
  alpha: 0.04 + (i % 3) * 0.02,
}));

// Jungle environment terrain data (Phase 6)
const grassPatches = [
  { x: 180, y: 205, rx: 65, ry: 22 },
  { x: 375, y: 120, rx: 52, ry: 34 },
  { x: 585, y: 125, rx: 58, ry: 30 },
  { x: 820, y: 205, rx: 60, ry: 24 },
  { x: 165, y: 325, rx: 58, ry: 20 },
  { x: 365, y: 410, rx: 55, ry: 36 },
  { x: 600, y: 425, rx: 64, ry: 32 },
  { x: 825, y: 325, rx: 54, ry: 22 },
];

const mudPatches = [
  { x: 305, y: 215, rx: 34, ry: 16 },
  { x: 640, y: 318, rx: 42, ry: 18 },
  { x: 400, y: 350, rx: 28, ry: 14 },
  { x: 560, y: 200, rx: 30, ry: 13 },
];

// Dangerous terrain: slippery surfaces & swamp zones
const slipperyZones = [
  { x: 480, y: 155, rx: 42, ry: 22 },
  { x: 250, y: 270, rx: 46, ry: 22 },
];

const swampZones = [
  { x: 685, y: 270, rx: 52, ry: 26 },
  { x: 195, y: 455, rx: 48, ry: 22 },
];

// Additional dangerous terrain activated on Level 2+
const extraSwamps = [
  { x: 480, y: 390, rx: 46, ry: 22 },
  { x: 320, y: 270, rx: 38, ry: 20 },
];

const extraSlippery = [
  { x: 615, y: 215, rx: 40, ry: 18 },
];

// Moving shadow blockers (active on Level 2+)
const movingBlockers = [
  { x: 380, y: 200, baseX: 380, baseY: 200, r: 16, axis: "y", range: 85, speed: 1.8, phase: 0 },
  { x: 585, y: 330, baseX: 585, baseY: 330, r: 16, axis: "x", range: 110, speed: 1.6, phase: 1.5 },
  { x: 480, y: 120, baseX: 480, baseY: 120, r: 15, axis: "x", range: 95, speed: 2.1, phase: 3.1 },
];

// Moving jungle logs & animated thorny vine blockers
const movingLogs = [
  { x: 310, y: 270, baseX: 310, baseY: 270, w: 56, h: 18, axis: "y", range: 72, speed: 1.35, phase: 0.4 },
  { x: 650, y: 200, baseX: 650, baseY: 200, w: 52, h: 16, axis: "x", range: 78, speed: 1.55, phase: 2.0 },
];

const vineBlockers = [
  { x: 480, y: 215, w: 68, h: 14, speed: 1.4, phase: 0 },
  { x: 205, y: 325, w: 58, h: 14, speed: 1.7, phase: 1.8 },
];

let lastHazard = null;

const rocks = [
  { x: 275, y: 95, r: 12 },
  { x: 292, y: 103, r: 8 },
  { x: 635, y: 95, r: 14 },
  { x: 654, y: 106, r: 9 },
  { x: 265, y: 440, r: 13 },
  { x: 284, y: 448, r: 8 },
  { x: 660, y: 465, r: 11 },
  { x: 870, y: 165, r: 10 },
  { x: 85, y: 310, r: 9 },
];

const waterPond = { x: 370, y: 420, rx: 56, ry: 30 };

let worldTime = 0;
let toastTimer = 0;

// Medicine items placed across the jungle & village (Phase 7)
const baseMedicines = [
  { x: 295, y: 150, name: "Herb Vial", collected: false },
  { x: 645, y: 145, name: "Bandage Kit", collected: false },
  { x: 165, y: 295, name: "Antidote", collected: false },
  { x: 675, y: 405, name: "Healing Tonic", collected: false },
  { x: 480, y: 78, name: "First-Aid Pouch", collected: false },
];

const extraMedicinesLevel2 = [
  { x: 840, y: 215, name: "Chapel Relic", collected: false },
  { x: 275, y: 410, name: "Elder's Vial", collected: false },
];

let medicines = [...baseMedicines];

// Safe resting areas that rapidly restore stamina
const safeAreas = [
  { x: 480, y: 270, r: 58, name: "Crossroads Lantern" },
  { x: 370, y: 350, r: 46, name: "Pond Clearing" },
];

// Stamina recovery items placed across the jungle
const staminaItems = [
  { x: 140, y: 205, name: "Water Flask", amount: 45, collected: false },
  { x: 825, y: 290, name: "Energy Tonic", amount: 50, collected: false },
  { x: 560, y: 460, name: "Herbal Brew", amount: 45, collected: false },
];

let wasInSafeArea = false;
let score = 0;
const visitedSectors = new Set();
const EXPLORE_COLS = 6;
const EXPLORE_ROWS = 4;
let halfExploredBonus = false;
let fullExploredBonus = false;

function addScore(points) {
  score += points;
  scoreValue.textContent = score;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  toastTimer = 2.6;
}

function updateMedicineHUD() {
  const collected = medicines.filter((m) => m.collected).length;
  medicineValue.textContent = `${collected}/${medicines.length}`;
}

function updateTrainingUI() {
  const mark = (el, done, label) => {
    el.textContent = `${done ? "[✓]" : "[ ]"} ${label}`;
    el.classList.toggle("done", done);
  };
  mark(stepMoveEl, trainingProgress.moved, "Move with WASD / Arrow Keys");
  mark(stepSprintEl, trainingProgress.sprinted, "Sprint with Shift & watch Stamina");
  mark(stepMedicineEl, trainingProgress.medicine, "Collect a glowing Medicine Kit");
  mark(stepHazardEl, trainingProgress.hazard, "Spot & avoid Mud / Slippery / Swamp");
}

function completeTrainingStep(key, message) {
  if (selectedLevel !== 1 || trainingProgress[key]) return;
  trainingProgress[key] = true;
  updateTrainingUI();
  showToast(message);
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function startGame() {
  initAudio();
  playSound("click");
  currentState = GAME_STATE.PLAYING;
  startScreen.classList.add("hidden");
  instructionsScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
  winScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  player.x = canvas.width / 2;
  player.y = canvas.height / 2;
  player.vx = 0;
  player.vy = 0;
  player.battery = 100;
  player.health = 100;
  player.stamina = player.maxStamina;
  player.flashlightOn = true;
  damageFlash = 0;
  medicines = selectedLevel >= 2
    ? [...baseMedicines, ...extraMedicinesLevel2]
    : [...baseMedicines];
  medicines.forEach((m) => { m.collected = false; });
  staminaItems.forEach((s) => { s.collected = false; });
  wasInSafeArea = false;
  lastHazard = null;
  score = 0;
  scoreValue.textContent = "0";
  visitedSectors.clear();
  halfExploredBonus = false;
  fullExploredBonus = false;
  updateMedicineHUD();
  toastTimer = 0;
  toastEl.classList.add("hidden");
  const cfg = LEVEL_CONFIG[selectedLevel];
  levelValue.textContent = `${selectedLevel} - ${cfg.name}`;
  timeLeft = cfg.timeLimit;
  timerHud.classList.remove("hidden");
  timerHud.classList.remove("timer-low");
  timerValue.textContent = timeLeft !== null ? formatTime(timeLeft) : "∞";
  trainingProgress = { moved: false, sprinted: false, medicine: false, hazard: false };
  updateTrainingUI();
  trainingBanner.classList.toggle("hidden", selectedLevel !== 1);
  if (selectedLevel === 1) {
    showToast("Welcome to Training! No time limit — follow the guide.");
  }
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (currentState === GAME_STATE.PLAYING) {
    currentState = GAME_STATE.PAUSED;
    pauseScreen.classList.remove("hidden");
  } else if (currentState === GAME_STATE.PAUSED) {
    currentState = GAME_STATE.PLAYING;
    pauseScreen.classList.add("hidden");
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function returnToMenu() {
  currentState = GAME_STATE.MENU;
  pauseScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
  winScreen.classList.add("hidden");
  trainingBanner.classList.add("hidden");
  hud.classList.add("hidden");
  startScreen.classList.remove("hidden");
  render();
}

function startLevel(level) {
  selectedLevel = level;
  levelButtons.forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.level) === level);
  });
  startGame();
}

startBtn.addEventListener("click", startGame);
resumeBtn.addEventListener("click", togglePause);
retryBtn.addEventListener("click", startGame);
playAgainBtn.addEventListener("click", startGame);
gameOverL1Btn.addEventListener("click", () => startLevel(1));
gameOverL2Btn.addEventListener("click", () => startLevel(2));
gameOverMenuBtn.addEventListener("click", returnToMenu);
winL1Btn.addEventListener("click", () => startLevel(1));
winL2Btn.addEventListener("click", () => startLevel(2));
winMenuBtn.addEventListener("click", returnToMenu);
muteBtn.addEventListener("click", () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? "SFX: OFF" : "SFX: ON";
  if (ambienceGain) {
    ambienceGain.gain.value = isMuted ? 0 : 0.04;
  }
});

instructionsBtn.addEventListener("click", () => {
  startScreen.classList.add("hidden");
  instructionsScreen.classList.remove("hidden");
});

backBtn.addEventListener("click", () => {
  instructionsScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
});

levelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    levelButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedLevel = Number(btn.dataset.level) || 1;
  });
});

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }
  keys.add(key);

  if (key === "escape" && currentState !== GAME_STATE.MENU) {
    togglePause();
  }

  if (key === "f" && currentState === GAME_STATE.PLAYING) {
    if (player.battery > 0) {
      player.flashlightOn = !player.flashlightOn;
      playSound("click");
    }
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;
  player.angle = Math.atan2(mouseY - player.y, mouseX - player.x);
});

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function collidesWithVillage(nx, ny, radius) {
  // Collide with abandoned houses
  for (const h of houses) {
    const closestX = Math.max(h.x, Math.min(nx, h.x + h.w));
    const closestY = Math.max(h.y, Math.min(ny, h.y + h.h));
    if (Math.hypot(nx - closestX, ny - closestY) < radius) {
      return true;
    }
  }
  // Collide with tree trunks
  for (const t of trees) {
    if (Math.hypot(nx - t.x, ny - t.y) < radius + t.r * 0.55) {
      return true;
    }
  }
  // Collide with rocks & boulders
  for (const r of rocks) {
    if (Math.hypot(nx - r.x, ny - r.y) < radius + r.r * 0.85) {
      return true;
    }
  }
  // Collide with water pond boundary
  const wx = (nx - waterPond.x) / (waterPond.rx + radius * 0.6);
  const wy = (ny - waterPond.y) / (waterPond.ry + radius * 0.6);
  if (wx * wx + wy * wy < 1) {
    return true;
  }
  // Collide with intact fence rails
  for (const f of fences) {
    const posts = 5;
    const stepX = (f.x2 - f.x1) / (posts - 1);
    const stepY = (f.y2 - f.y1) / (posts - 1);
    for (let i = 0; i < posts - 1; i++) {
      if (i === f.brokenIndex) continue;
      const sx1 = f.x1 + stepX * i;
      const sy1 = f.y1 + stepY * i;
      const sx2 = f.x1 + stepX * (i + 1);
      const sy2 = f.y1 + stepY * (i + 1);
      if (distanceToSegment(nx, ny, sx1, sy1, sx2, sy2) < radius + 3) {
        return true;
      }
    }
  }
  return false;
}

function inEllipse(px, py, zone) {
  const dx = (px - zone.x) / zone.rx;
  const dy = (py - zone.y) / zone.ry;
  return dx * dx + dy * dy <= 1;
}

function getTerrainEffect(px, py) {
  for (const s of swampZones) {
    if (inEllipse(px, py, s)) return "swamp";
  }
  if (selectedLevel >= 2) {
    for (const s of extraSwamps) {
      if (inEllipse(px, py, s)) return "swamp";
    }
    for (const sl of extraSlippery) {
      if (inEllipse(px, py, sl)) return "slippery";
    }
  }
  for (const sl of slipperyZones) {
    if (inEllipse(px, py, sl)) return "slippery";
  }
  for (const m of mudPatches) {
    if (inEllipse(px, py, m)) return "mud";
  }
  return null;
}

function update(dt) {
  let dx = 0;
  let dy = 0;

  if (keys.has("w") || keys.has("arrowup")) dy -= 1;
  if (keys.has("s") || keys.has("arrowdown")) dy += 1;
  if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
  if (keys.has("d") || keys.has("arrowright")) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
  }

  const hazard = getTerrainEffect(player.x, player.y);
  if (hazard !== lastHazard) {
    lastHazard = hazard;
    if (hazard === "mud") showToast("Muddy path — movement slowed!");
    if (hazard === "slippery") showToast("Slippery surface — watch your footing!");
    if (hazard === "swamp") showToast("Swamp zone — sinking & losing health!");
    if (hazard) {
      completeTrainingStep("hazard", "Training tip: Avoid dangerous terrain to save health!");
    }
  }

  // Level 1 (Training) reduces hazard damage to keep learning low-pressure
  const dmgScale = selectedLevel === 1 ? 0.35 : 1;

  let speedMult = 1;
  let activeAccel = player.accel;
  if (hazard === "mud") {
    speedMult = 0.58;
    if (player.isMoving) {
      player.health = Math.max(0, player.health - 2.5 * dmgScale * dt);
      damageFlash = Math.min(0.28, damageFlash + dt * 0.8);
    }
  } else if (hazard === "slippery") {
    speedMult = 1.08;
    activeAccel = 2.6;
    if (Math.hypot(player.vx, player.vy) > player.speed * 0.9) {
      player.health = Math.max(0, player.health - 4 * dmgScale * dt);
      damageFlash = Math.min(0.32, damageFlash + dt);
    }
  } else if (hazard === "swamp") {
    speedMult = 0.45;
    player.health = Math.max(0, player.health - 9 * dmgScale * dt);
    damageFlash = Math.min(0.45, damageFlash + dt * 1.6);
    if (player.isMoving) {
      player.stamina = Math.max(0, player.stamina - 10 * dt);
    }
  } else {
    damageFlash = Math.max(0, damageFlash - dt * 1.4);
  }

  const wantsSprint = keys.has("shift") && (dx !== 0 || dy !== 0) && player.stamina > 1;
  const moveSpeed = (wantsSprint ? player.sprintSpeed : player.speed) * speedMult;

  // Smooth acceleration & deceleration (reduced traction on slippery surfaces)
  const targetVx = dx * moveSpeed;
  const targetVy = dy * moveSpeed;
  const blend = Math.min(1, activeAccel * dt);
  player.vx += (targetVx - player.vx) * blend;
  player.vy += (targetVy - player.vy) * blend;

  // Separate-axis movement with village obstacle collision
  const nextX = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x + player.vx * dt));
  if (!collidesWithVillage(nextX, player.y, player.radius)) {
    player.x = nextX;
  } else {
    player.vx = 0;
  }

  const nextY = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y + player.vy * dt));
  if (!collidesWithVillage(player.x, nextY, player.radius)) {
    player.y = nextY;
  } else {
    player.vy = 0;
  }

  const speedNow = Math.hypot(player.vx, player.vy);
  player.isMoving = speedNow > 12;

  // Check if player is inside a safe resting area
  let inSafeArea = false;
  for (const area of safeAreas) {
    if (Math.hypot(player.x - area.x, player.y - area.y) <= area.r) {
      inSafeArea = true;
      if (!wasInSafeArea) {
        showToast(`Resting at ${area.name} — Stamina recovering fast!`);
      }
      break;
    }
  }
  wasInSafeArea = inSafeArea;

  // Stamina drain when moving/sprinting, rapid recovery in safe areas
  if (wantsSprint && player.isMoving) {
    player.stamina = Math.max(0, player.stamina - 24 * dt);
    completeTrainingStep("sprint", "Great! Rest in a lantern ring to recover stamina fast.");
  } else if (inSafeArea) {
    const recovery = player.isMoving ? 22 : 42;
    player.stamina = Math.min(player.maxStamina, player.stamina + recovery * dt);
  } else if (player.isMoving) {
    player.stamina = Math.max(0, player.stamina - 4 * dt);
    completeTrainingStep("moved", "Good! Now try holding Shift to sprint.");
  } else {
    player.stamina = Math.min(player.maxStamina, player.stamina + 18 * dt);
  }

  if (player.isMoving) {
    player.walkTime += dt * (6 + (speedNow / player.speed) * 5);
  } else {
    player.walkTime += dt * 2.5;
  }

  // Drain flashlight battery slowly when on (scales with selected level)
  if (player.flashlightOn && player.battery > 0) {
    const drain = LEVEL_CONFIG[selectedLevel].drainRate;
    player.battery = Math.max(0, player.battery - drain * dt);
    if (player.battery === 0) {
      player.flashlightOn = false;
    }
  }

  worldTime += dt;

  // Update moving shadow blockers on Level 2+
  if (selectedLevel >= 2) {
    for (const b of movingBlockers) {
      const offset = Math.sin(worldTime * b.speed + b.phase) * b.range;
      b.x = b.axis === "x" ? b.baseX + offset : b.baseX;
      b.y = b.axis === "y" ? b.baseY + offset : b.baseY;
      if (Math.hypot(player.x - b.x, player.y - b.y) < player.radius + b.r) {
        player.health = Math.max(0, player.health - 22 * dt);
        damageFlash = Math.min(0.55, damageFlash + dt * 2.2);
      }
    }
  }

  // Update moving jungle logs & collision
  for (const log of movingLogs) {
    const offset = Math.sin(worldTime * log.speed + log.phase) * log.range;
    log.x = log.axis === "x" ? log.baseX + offset : log.baseX;
    log.y = log.axis === "y" ? log.baseY + offset : log.baseY;
    const lx = log.x - log.w / 2;
    const ly = log.y - log.h / 2;
    const closestX = Math.max(lx, Math.min(player.x, lx + log.w));
    const closestY = Math.max(ly, Math.min(player.y, ly + log.h));
    if (Math.hypot(player.x - closestX, player.y - closestY) < player.radius) {
      const pushX = player.x >= log.x ? 1 : -1;
      const pushY = player.y >= log.y ? 1 : -1;
      player.vx = pushX * 95;
      player.vy = pushY * 95;
      player.health = Math.max(0, player.health - 15 * dt);
      damageFlash = Math.min(0.45, damageFlash + dt * 1.8);
    }
  }

  // Update animated vine blockers & collision when extended
  for (const vine of vineBlockers) {
    vine.extend = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(worldTime * vine.speed + vine.phase));
    const activeW = vine.w * vine.extend;
    const vx = vine.x - activeW / 2;
    const vy = vine.y - vine.h / 2;
    const closestX = Math.max(vx, Math.min(player.x, vx + activeW));
    const closestY = Math.max(vy, Math.min(player.y, vy + vine.h));
    if (vine.extend > 0.45 && Math.hypot(player.x - closestX, player.y - closestY) < player.radius) {
      player.health = Math.max(0, player.health - 12 * dt);
      damageFlash = Math.min(0.4, damageFlash + dt * 1.5);
    }
  }

  // Exploration scoring: award points for entering new jungle sectors
  const col = Math.min(EXPLORE_COLS - 1, Math.max(0, Math.floor((player.x / canvas.width) * EXPLORE_COLS)));
  const row = Math.min(EXPLORE_ROWS - 1, Math.max(0, Math.floor((player.y / canvas.height) * EXPLORE_ROWS)));
  const sectorKey = `${col},${row}`;
  if (!visitedSectors.has(sectorKey)) {
    visitedSectors.add(sectorKey);
    addScore(25);
    const totalSectors = EXPLORE_COLS * EXPLORE_ROWS;
    if (!halfExploredBonus && visitedSectors.size >= Math.ceil(totalSectors / 2)) {
      halfExploredBonus = true;
      addScore(150);
      showToast("Objective: Explored 50% of the village! +150 Score");
    } else if (!fullExploredBonus && visitedSectors.size === totalSectors) {
      fullExploredBonus = true;
      addScore(300);
      showToast("Objective: Fully explored the village! +300 Score");
    }
  }

  // Check proximity medicine collection
  for (const med of medicines) {
    if (med.collected) continue;
    if (Math.hypot(player.x - med.x, player.y - med.y) < player.radius + 18) {
      med.collected = true;
      player.health = Math.min(100, player.health + 20);
      addScore(100);
      playSound("pickup");
      const count = medicines.filter((m) => m.collected).length;
      updateMedicineHUD();
      completeTrainingStep("medicine", "Nice! Medicine restores health & awards +100 Score.");
      if (count === medicines.length) {
        addScore(500);
        playSound("win");
        const timeBonus = timeLeft !== null ? Math.ceil(timeLeft) * 5 : 0;
        if (timeBonus > 0) addScore(timeBonus);
        winScoreEl.textContent = score;
        winReasonEl.textContent = timeLeft !== null
          ? `Escaped with ${formatTime(timeLeft)} left! (+${timeBonus} time bonus)`
          : "You collected all the medicine and survived the curse.";
        currentState = GAME_STATE.WIN;
        winScreen.classList.remove("hidden");
        return;
      } else {
        showToast(`Collected ${med.name}! +100 Score (${count}/${medicines.length})`);
      }
    }
  }

  // Check proximity stamina recovery item collection
  for (const item of staminaItems) {
    if (item.collected) continue;
    if (Math.hypot(player.x - item.x, player.y - item.y) < player.radius + 18) {
      item.collected = true;
      player.stamina = Math.min(player.maxStamina, player.stamina + item.amount);
      addScore(40);
      playSound("pickup");
      showToast(`Collected ${item.name}! +${item.amount} Stamina, +40 Score`);
    }
  }

  // Update toast timer
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) {
      toastEl.classList.add("hidden");
    }
  }

  // Drift fog particles across the village
  for (const fog of fogParticles) {
    fog.x += fog.speedX * dt;
    fog.y += fog.speedY * dt;
    if (fog.x - fog.r > canvas.width) fog.x = -fog.r;
    if (fog.y - fog.r > canvas.height) fog.y = -fog.r;
    if (fog.y + fog.r < 0) fog.y = canvas.height + fog.r;
  }

  const healthPct = Math.ceil(player.health);
  healthValue.textContent = healthPct;
  healthFill.style.width = `${healthPct}%`;
  healthFill.classList.toggle("low", healthPct < 30);
  const staminaPct = Math.ceil(player.stamina);
  staminaValue.textContent = staminaPct;
  staminaFill.style.width = `${staminaPct}%`;
  staminaFill.classList.toggle("low", staminaPct < 25);
  batteryValue.textContent = Math.ceil(player.battery);

  // Level 2 countdown timer
  if (timeLeft !== null) {
    timeLeft = Math.max(0, timeLeft - dt);
    timerValue.textContent = formatTime(timeLeft);
    timerHud.classList.toggle("timer-low", timeLeft <= 15);
    if (timeLeft <= 0 && currentState === GAME_STATE.PLAYING) {
      currentState = GAME_STATE.GAME_OVER;
      playSound("lose");
      gameOverReasonEl.textContent = "Time ran out before you could escape!";
      finalScoreEl.textContent = score;
      gameOverScreen.classList.remove("hidden");
      return;
    }
  }

  if (player.health <= 0 && currentState === GAME_STATE.PLAYING) {
    currentState = GAME_STATE.GAME_OVER;
    playSound("lose");
    gameOverReasonEl.textContent = "The cursed village claimed another soul.";
    finalScoreEl.textContent = score;
    gameOverScreen.classList.remove("hidden");
  }
}

function drawRoads() {
  // Main horizontal & vertical dirt crossroads
  ctx.fillStyle = "#1d1b1a";
  ctx.fillRect(0, 232, canvas.width, 76);
  ctx.fillRect(442, 0, 76, canvas.height);

  // Subtle road ruts and worn edges
  ctx.strokeStyle = "#292522";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 244);
  ctx.lineTo(canvas.width, 244);
  ctx.moveTo(0, 296);
  ctx.lineTo(canvas.width, 296);
  ctx.moveTo(454, 0);
  ctx.lineTo(454, canvas.height);
  ctx.moveTo(506, 0);
  ctx.lineTo(506, canvas.height);
  ctx.stroke();

  // Scattered stones along the road
  ctx.fillStyle = "#2e2a27";
  const stones = [
    [120, 260], [210, 285], [340, 252], [560, 275], [780, 258],
    [470, 90], [492, 170], [468, 360], [495, 445],
  ];
  for (const [sx, sy] of stones) {
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHouses() {
  for (const h of houses) {
    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(h.x + 8, h.y + 8, h.w, h.h);

    // Base walls
    ctx.fillStyle = h.wallColor;
    ctx.fillRect(h.x, h.y, h.w, h.h);

    // Weathered roof
    ctx.fillStyle = h.roofColor;
    ctx.fillRect(h.x - 4, h.y - 4, h.w + 8, h.h * 0.62);
    ctx.strokeStyle = "#3b2e33";
    ctx.lineWidth = 2;
    ctx.strokeRect(h.x - 4, h.y - 4, h.w + 8, h.h * 0.62);

    // Dark doorway
    ctx.fillStyle = "#09080a";
    ctx.fillRect(h.x + h.w / 2 - 11, h.y + h.h - 24, 22, 24);

    // Windows (boarded or broken)
    const winY = h.y + h.h - 26;
    ctx.fillStyle = "#0d0c10";
    ctx.fillRect(h.x + 16, winY, 18, 14);
    ctx.fillRect(h.x + h.w - 34, winY, 18, 14);

    if (h.boarded) {
      ctx.strokeStyle = "#4b3b2f";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x + 14, winY + 2);
      ctx.lineTo(h.x + 36, winY + 12);
      ctx.moveTo(h.x + h.w - 36, winY + 12);
      ctx.lineTo(h.x + h.w - 14, winY + 2);
      ctx.stroke();
    }
  }
}

function drawFences() {
  for (const f of fences) {
    const posts = 5;
    const dx = (f.x2 - f.x1) / (posts - 1);
    const dy = (f.y2 - f.y1) / (posts - 1);

    // Rails (skip broken segment)
    ctx.strokeStyle = "#3f332b";
    ctx.lineWidth = 3;
    for (let i = 0; i < posts - 1; i++) {
      if (i === f.brokenIndex) continue;
      ctx.beginPath();
      ctx.moveTo(f.x1 + dx * i, f.y1 + dy * i - 6);
      ctx.lineTo(f.x1 + dx * (i + 1), f.y1 + dy * (i + 1) - 6);
      ctx.stroke();
    }

    // Fence posts
    ctx.fillStyle = "#4d3e34";
    for (let i = 0; i < posts; i++) {
      const px = f.x1 + dx * i;
      const py = f.y1 + dy * i;
      const tilt = i === f.brokenIndex ? 3 : 0;
      ctx.fillRect(px - 2 + tilt, py - 12, 5, 14);
    }
  }
}

function drawTrees() {
  for (const t of trees) {
    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.beginPath();
    ctx.arc(t.x + 6, t.y + 6, t.r, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark canopy
    ctx.fillStyle = "#141d17";
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();

    // Inner canopy layer
    ctx.fillStyle = "#1b271f";
    ctx.beginPath();
    ctx.arc(t.x - 4, t.y - 4, t.r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFog() {
  for (const fog of fogParticles) {
    const grad = ctx.createRadialGradient(fog.x, fog.y, 4, fog.x, fog.y, fog.r);
    grad.addColorStop(0, `rgba(175, 185, 195, ${fog.alpha})`);
    grad.addColorStop(1, "rgba(175, 185, 195, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fog.x, fog.y, fog.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer() {
  const stride = player.isMoving ? Math.sin(player.walkTime) * 6 : 0;
  const bob = player.isMoving ? Math.abs(Math.sin(player.walkTime)) * 1.5 : Math.sin(player.walkTime) * 0.6;
  const armSwing = player.isMoving ? Math.sin(player.walkTime + Math.PI) * 3 : 0;

  ctx.save();
  ctx.translate(player.x, player.y);

  // Ground contact shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 6, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotate character toward aim direction
  ctx.rotate(player.angle);
  ctx.translate(0, -bob);

  // Animated boots/feet
  ctx.fillStyle = "#1f1916";
  ctx.beginPath();
  ctx.ellipse(stride, -7, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-stride, 7, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Backpack / satchel
  ctx.fillStyle = "#4f3a2b";
  ctx.fillRect(-15, -8, 7, 16);
  ctx.strokeStyle = "#2b1f16";
  ctx.lineWidth = 1;
  ctx.strokeRect(-15, -8, 7, 16);

  // Weathered trench coat shoulders & torso
  ctx.fillStyle = "#3a403a";
  ctx.beginPath();
  ctx.ellipse(-1, 0, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1f241f";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left swinging arm
  ctx.fillStyle = "#323732";
  ctx.beginPath();
  ctx.ellipse(2 + armSwing, -12, 6, 3.5, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Right arm holding flashlight
  ctx.fillStyle = "#323732";
  ctx.beginPath();
  ctx.ellipse(6, 10, 7, 3.5, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Flashlight prop
  ctx.fillStyle = "#5c5c63";
  ctx.fillRect(10, 8, 9, 4);
  if (player.flashlightOn) {
    ctx.fillStyle = "#fff1b8";
    ctx.fillRect(18, 8.5, 2, 3);
  }

  // Scarf / collar accent (muted crimson)
  ctx.fillStyle = "#7a1f28";
  ctx.beginPath();
  ctx.ellipse(1, 0, 8, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hooded head / hair
  ctx.fillStyle = "#d9b99b";
  ctx.beginPath();
  ctx.arc(2, 0, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#272220";
  ctx.beginPath();
  ctx.arc(-1, 0, 7.5, Math.PI * 0.55, Math.PI * 1.45);
  ctx.fill();

  ctx.restore();
}

function drawJungleTerrain() {
  // Lush dark jungle grass patches
  for (const g of grassPatches) {
    ctx.fillStyle = "#162419";
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.rx, g.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small grass blades inside patch
    ctx.strokeStyle = "#223b25";
    ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      const bx = g.x + i * (g.rx * 0.28);
      const by = g.y + ((i * 7) % 8);
      ctx.beginPath();
      ctx.moveTo(bx, by + 4);
      ctx.lineTo(bx - 2, by - 3);
      ctx.moveTo(bx, by + 4);
      ctx.lineTo(bx + 3, by - 4);
      ctx.stroke();
    }
  }

  // Winding forest paths branching off the main village crossroads
  ctx.strokeStyle = "#241d17";
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(480, 270);
  ctx.quadraticCurveTo(370, 210, 285, 160);
  ctx.moveTo(480, 270);
  ctx.quadraticCurveTo(590, 200, 665, 145);
  ctx.moveTo(480, 270);
  ctx.quadraticCurveTo(600, 355, 680, 415);
  ctx.stroke();

  // Lighter worn center of forest paths
  ctx.strokeStyle = "#2d241c";
  ctx.lineWidth = 12;
  ctx.stroke();

  // Mud patches
  for (const m of mudPatches) {
    ctx.fillStyle = "#251a14";
    ctx.beginPath();
    ctx.ellipse(m.x, m.y, m.rx, m.ry, 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1c130e";
    ctx.beginPath();
    ctx.ellipse(m.x - 4, m.y + 2, m.rx * 0.58, m.ry * 0.52, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slippery surfaces (slick wet stone sheen)
  const activeSlippery = selectedLevel >= 2 ? [...slipperyZones, ...extraSlippery] : slipperyZones;
  for (const sl of activeSlippery) {
    ctx.fillStyle = "rgba(110, 145, 165, 0.34)";
    ctx.beginPath();
    ctx.ellipse(sl.x, sl.y, sl.rx, sl.ry, -0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(180, 215, 235, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sl.x - sl.rx * 0.5, sl.y - 4);
    ctx.lineTo(sl.x + sl.rx * 0.3, sl.y - 8);
    ctx.moveTo(sl.x - sl.rx * 0.2, sl.y + 6);
    ctx.lineTo(sl.x + sl.rx * 0.45, sl.y + 2);
    ctx.stroke();
  }

  // Swamp zones (murky toxic bog with rising bubbles)
  const activeSwamps = selectedLevel >= 2 ? [...swampZones, ...extraSwamps] : swampZones;
  for (const sw of activeSwamps) {
    ctx.fillStyle = "#1c2b1a";
    ctx.beginPath();
    ctx.ellipse(sw.x, sw.y, sw.rx + 4, sw.ry + 4, 0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#263f22";
    ctx.beginPath();
    ctx.ellipse(sw.x, sw.y, sw.rx, sw.ry, 0.05, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 3; i++) {
      const t = (worldTime * 0.9 + i * 0.33) % 1;
      const bx = sw.x + (i - 1) * (sw.rx * 0.45);
      const by = sw.y + (i % 2 === 0 ? -5 : 6);
      ctx.strokeStyle = `rgba(120, 200, 100, ${(1 - t) * 0.55})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, 2 + t * 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Jungle water pond with shoreline and animated ripples
  ctx.fillStyle = "#26211c";
  ctx.beginPath();
  ctx.ellipse(waterPond.x, waterPond.y, waterPond.rx + 6, waterPond.ry + 5, -0.12, 0, Math.PI * 2);
  ctx.fill();

  const waterGrad = ctx.createRadialGradient(
    waterPond.x - 10,
    waterPond.y - 6,
    6,
    waterPond.x,
    waterPond.y,
    waterPond.rx
  );
  waterGrad.addColorStop(0, "#1f4752");
  waterGrad.addColorStop(1, "#10272e");
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(waterPond.x, waterPond.y, waterPond.rx, waterPond.ry, -0.12, 0, Math.PI * 2);
  ctx.fill();

  // Subtle animated water ripples
  ctx.strokeStyle = "rgba(130, 195, 205, 0.28)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 2; i++) {
    const phase = (worldTime * 0.6 + i * 0.5) % 1;
    const rx = 10 + phase * 34;
    const ry = 5 + phase * 18;
    ctx.globalAlpha = 1 - phase;
    ctx.beginPath();
    ctx.ellipse(waterPond.x + (i === 0 ? -8 : 10), waterPond.y + (i === 0 ? 2 : -4), rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Mossy rocks & boulders
  for (const r of rocks) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(r.x + 3, r.y + 4, r.r, r.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#3b3d3e";
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.78, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#525756";
    ctx.beginPath();
    ctx.ellipse(r.x - r.r * 0.25, r.y - r.r * 0.22, r.r * 0.45, r.r * 0.3, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMedicines() {
  const pulse = 0.5 + 0.5 * Math.sin(worldTime * 4.5);

  for (const med of medicines) {
    if (med.collected) continue;

    // Subtle pulsing green glow aura
    const aura = ctx.createRadialGradient(med.x, med.y, 2, med.x, med.y, 22 + pulse * 6);
    aura.addColorStop(0, "rgba(85, 220, 125, 0.35)");
    aura.addColorStop(1, "rgba(85, 220, 125, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(med.x, med.y, 22 + pulse * 6, 0, Math.PI * 2);
    ctx.fill();

    // Medicine box sprite
    ctx.fillStyle = "#e8e4dc";
    ctx.fillRect(med.x - 9, med.y - 7, 18, 14);
    ctx.strokeStyle = "#36453a";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(med.x - 9, med.y - 7, 18, 14);

    // Red cross icon
    ctx.fillStyle = "#b8222a";
    ctx.fillRect(med.x - 2, med.y - 5, 4, 10);
    ctx.fillRect(med.x - 5, med.y - 2, 10, 4);
  }
}

function drawSafeAreas() {
  const pulse = 0.5 + 0.5 * Math.sin(worldTime * 3);
  for (const area of safeAreas) {
    const glow = ctx.createRadialGradient(area.x, area.y, 6, area.x, area.y, area.r);
    glow.addColorStop(0, `rgba(235, 185, 85, ${0.18 + pulse * 0.08})`);
    glow.addColorStop(1, "rgba(235, 185, 85, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(area.x, area.y, area.r, 0, Math.PI * 2);
    ctx.fill();

    // Dashed safe-zone ring
    ctx.save();
    ctx.strokeStyle = "rgba(235, 185, 85, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(area.x, area.y, area.r - 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Small lantern post at center
    ctx.fillStyle = "#3a2e25";
    ctx.fillRect(area.x - 3, area.y - 3, 6, 6);
    ctx.fillStyle = "#ffd67a";
    ctx.beginPath();
    ctx.arc(area.x, area.y, 3 + pulse * 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStaminaItems() {
  const pulse = 0.5 + 0.5 * Math.sin(worldTime * 5);
  for (const item of staminaItems) {
    if (item.collected) continue;

    // Warm amber aura
    const aura = ctx.createRadialGradient(item.x, item.y, 2, item.x, item.y, 20 + pulse * 5);
    aura.addColorStop(0, "rgba(235, 185, 65, 0.35)");
    aura.addColorStop(1, "rgba(235, 185, 65, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(item.x, item.y, 20 + pulse * 5, 0, Math.PI * 2);
    ctx.fill();

    // Flask / tonic bottle sprite
    ctx.fillStyle = "#e6b43c";
    ctx.beginPath();
    ctx.arc(item.x, item.y + 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c9b392";
    ctx.fillRect(item.x - 2.5, item.y - 8, 5, 5);
    ctx.strokeStyle = "#4d3917";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(item.x, item.y + 2, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawMovingBlockers() {
  if (selectedLevel < 2) return;
  for (const b of movingBlockers) {
    const aura = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r + 12);
    aura.addColorStop(0, "rgba(185, 28, 38, 0.45)");
    aura.addColorStop(1, "rgba(185, 28, 38, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#180d12";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b82430";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = "#ff4a54";
    ctx.beginPath();
    ctx.arc(b.x - 5, b.y - 2, 2.5, 0, Math.PI * 2);
    ctx.arc(b.x + 5, b.y - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMovingJungleObstacles() {
  // Rolling wooden logs
  for (const log of movingLogs) {
    const lx = log.x - log.w / 2;
    const ly = log.y - log.h / 2;

    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(lx + 4, ly + 5, log.w, log.h);

    ctx.fillStyle = "#5a3d28";
    ctx.fillRect(lx, ly, log.w, log.h);
    ctx.strokeStyle = "#332014";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(lx, ly, log.w, log.h);

    // Bark texture lines
    ctx.strokeStyle = "#735036";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx + 8, ly + 5);
    ctx.lineTo(lx + log.w - 8, ly + 5);
    ctx.moveTo(lx + 12, ly + log.h - 5);
    ctx.lineTo(lx + log.w - 10, ly + log.h - 5);
    ctx.stroke();

    // End grain circles
    ctx.fillStyle = "#8a684a";
    ctx.beginPath();
    ctx.ellipse(lx + 2, log.y, 4, log.h / 2 - 1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated thorny vine blockers
  for (const vine of vineBlockers) {
    const activeW = vine.w * (vine.extend || 0.6);
    const vx = vine.x - activeW / 2;
    const vy = vine.y - vine.h / 2;

    ctx.fillStyle = "#264728";
    ctx.fillRect(vx, vy, activeW, vine.h);
    ctx.strokeStyle = "#162b17";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, activeW, vine.h);

    // Small crimson-tipped thorns
    ctx.fillStyle = "#a83232";
    const spikes = Math.max(2, Math.floor(activeW / 14));
    for (let i = 0; i < spikes; i++) {
      const sx = vx + 6 + i * ((activeW - 12) / Math.max(1, spikes - 1));
      ctx.beginPath();
      ctx.arc(sx, vine.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function render() {
  // Base jungle floor
  ctx.fillStyle = "#101812";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawJungleTerrain();
  drawRoads();
  drawSafeAreas();
  drawFences();
  drawHouses();
  drawMedicines();
  drawStaminaItems();
  drawMovingJungleObstacles();
  drawMovingBlockers();
  drawTrees();

  // Player character sprite with walking animation
  drawPlayer();

  // Drifting fog
  drawFog();

  // Darkness & flashlight overlay
  const cfg = LEVEL_CONFIG[selectedLevel];
  ctx.save();
  ctx.fillStyle = `rgba(4, 4, 7, ${cfg.darkness})`;
  ctx.beginPath();
  ctx.rect(0, 0, canvas.width, canvas.height);

  if (player.flashlightOn) {
    const beamLength = cfg.beamLength;
    const spread = 0.42;
    ctx.moveTo(player.x, player.y);
    ctx.arc(player.x, player.y, beamLength, player.angle - spread, player.angle + spread);
    ctx.closePath();
  }

  ctx.fill("evenodd");
  ctx.restore();

  // Subtle red damage vignette when taking hazard damage
  if (damageFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(170, 20, 28, ${damageFlash * 0.45})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}

function gameLoop(timestamp) {
  if (currentState !== GAME_STATE.PLAYING) return;

  const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

// Render the eerie village behind the main menu on initial load
render();
