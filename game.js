const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const startScreen = document.getElementById("start-screen");
const pauseScreen = document.getElementById("pause-screen");
const hud = document.getElementById("hud");
const startBtn = document.getElementById("start-btn");
const resumeBtn = document.getElementById("resume-btn");
const healthValue = document.getElementById("health-value");
const batteryValue = document.getElementById("battery-value");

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

// Placeholder village landmarks for Phase 1
const props = [
  { x: 180, y: 140, w: 90, h: 70, label: "Abandoned Hut" },
  { x: 680, y: 120, w: 110, h: 80, label: "Old Chapel" },
  { x: 220, y: 380, w: 46, h: 46, label: "Well" },
  { x: 720, y: 370, w: 80, h: 65, label: "Barn" },
];

function startGame() {
  currentState = GAME_STATE.PLAYING;
  startScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  hud.classList.remove("hidden");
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

  // Drain flashlight battery slowly when on
  if (player.flashlightOn && player.battery > 0) {
    player.battery = Math.max(0, player.battery - 1.5 * dt);
    if (player.battery === 0) {
      player.flashlightOn = false;
    }
  }

  healthValue.textContent = Math.ceil(player.health);
  batteryValue.textContent = Math.ceil(player.battery);
}

function render() {
  // Ground
  ctx.fillStyle = "#121318";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle ground grid
  ctx.strokeStyle = "#191b22";
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Placeholder village structures
  for (const prop of props) {
    ctx.fillStyle = "#221f24";
    ctx.fillRect(prop.x, prop.y, prop.w, prop.h);
    ctx.strokeStyle = "#3a3238";
    ctx.strokeRect(prop.x, prop.y, prop.w, prop.h);
  }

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

  // Darkness & flashlight overlay
  ctx.save();
  ctx.fillStyle = "rgba(4, 4, 7, 0.86)";
  ctx.beginPath();
  ctx.rect(0, 0, canvas.width, canvas.height);

  if (player.flashlightOn) {
    const beamLength = 260;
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
