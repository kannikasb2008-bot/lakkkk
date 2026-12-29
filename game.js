const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const startScreen = document.getElementById("start-screen");
const instructionsScreen = document.getElementById("instructions-screen");
const pauseScreen = document.getElementById("pause-screen");
const hud = document.getElementById("hud");
const startBtn = document.getElementById("start-btn");
const instructionsBtn = document.getElementById("instructions-btn");
const backBtn = document.getElementById("back-btn");
const resumeBtn = document.getElementById("resume-btn");
const levelButtons = document.querySelectorAll(".level-btn");
const levelValue = document.getElementById("level-value");
const healthValue = document.getElementById("health-value");
const batteryValue = document.getElementById("battery-value");

const LEVEL_CONFIG = {
  1: { name: "Crossroads", darkness: 0.84, beamLength: 270, drainRate: 1.2 },
  2: { name: "Old Chapel", darkness: 0.9, beamLength: 230, drainRate: 1.8 },
  3: { name: "Blood Moon", darkness: 0.94, beamLength: 190, drainRate: 2.4 },
};

let selectedLevel = 1;

const GAME_STATE = {
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
};

let currentState = GAME_STATE.MENU;
let lastTime = 0;

const keys = new Set();

const player = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  radius: 14,
  speed: 190,
  health: 100,
  battery: 100,
  flashlightOn: true,
  angle: 0,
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

function startGame() {
  currentState = GAME_STATE.PLAYING;
  startScreen.classList.add("hidden");
  instructionsScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  player.battery = 100;
  player.health = 100;
  player.flashlightOn = true;
  levelValue.textContent = `${selectedLevel} - ${LEVEL_CONFIG[selectedLevel].name}`;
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

startBtn.addEventListener("click", startGame);
resumeBtn.addEventListener("click", togglePause);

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
  keys.add(key);

  if (key === "escape" && currentState !== GAME_STATE.MENU) {
    togglePause();
  }

  if (key === "f" && currentState === GAME_STATE.PLAYING) {
    if (player.battery > 0) {
      player.flashlightOn = !player.flashlightOn;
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
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
  }

  // Keep player inside canvas bounds
  player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y));

  // Drain flashlight battery slowly when on (scales with selected level)
  if (player.flashlightOn && player.battery > 0) {
    const drain = LEVEL_CONFIG[selectedLevel].drainRate;
    player.battery = Math.max(0, player.battery - drain * dt);
    if (player.battery === 0) {
      player.flashlightOn = false;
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

  healthValue.textContent = Math.ceil(player.health);
  batteryValue.textContent = Math.ceil(player.battery);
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

function render() {
  // Ground
  ctx.fillStyle = "#101412";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawRoads();
  drawFences();
  drawHouses();
  drawTrees();

  // Player
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);
  ctx.fillStyle = "#c8c2bc";
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a1820";
  ctx.fillRect(6, -3, 10, 6);
  ctx.restore();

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
