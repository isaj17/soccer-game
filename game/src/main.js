// Harbor Cup — bootstrap: canvas loop, keyboard/mouse input and the
// ?shot= states used for screenshots (start | play | goal | end).

import { MATCH_SECONDS, PITCH, VIEW_H, VIEW_W, pitchCenterY } from './config.js';
import { createMatch, handleClick, handleKeyDown, handleKeyUp, startMatch, updateMatch } from './game.js';
import { render, spawnConfetti } from './render.js';
import { unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createMatch();

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) {
    state.keys[e.code] = true;
    handleKeyDown(state, e.code);
  }
});
window.addEventListener('keyup', (e) => {
  state.keys[e.code] = false;
  handleKeyUp(state, e.code);
});
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
  handleClick(state, x, y);
});
canvas.addEventListener('pointerdown', unlockAudio, { once: true });

// Fixed staged scenes for screenshots. Each one is the real game rendered
// in a real state — no composited or edited images.
function applyShot(shot) {
  if (shot === 'start') {
    // Title screen over the kickoff formation.
    state.phase = 'title';
    return;
  }
  if (shot === 'play') {
    startMatch(state);
    state.score = { home: 1, away: 0 };
    state.clock = 72;
    // Gulls on the attack: ball with the home forward near the Foxes' box.
    const fwd = state.players.find((p) => p.team.id === 'home' && p.num === 9);
    const mate = state.players.find((p) => p.team.id === 'home' && p.num === 10);
    if (fwd) {
      fwd.x = PITCH.x + PITCH.w - 260;
      fwd.y = pitchCenterY() - 40;
      state.ball.owner = fwd;
    }
    if (mate) {
      mate.x = PITCH.x + PITCH.w - 330;
      mate.y = pitchCenterY() + 90;
    }
    const fox = state.players.find((p) => p.team.id === 'away' && p.num === 2);
    if (fox) {
      fox.x = PITCH.x + PITCH.w - 200;
      fox.y = pitchCenterY() - 10;
    }
    return;
  }
  if (shot === 'goal') {
    startMatch(state);
    state.score = { home: 2, away: 1 };
    state.clock = 45;
    state.phase = 'goal';
    state.goalTeam = 'home';
    state.goalText = 'HARBOR GULLS score!  2 - 1';
    state.goalTimer = 99; // hold the celebration for the screenshot
    state.ball.x = PITCH.x + PITCH.w + 18;
    state.ball.y = pitchCenterY() - 20;
    state.ball.owner = null;
    spawnConfetti(state.particles, PITCH.x + PITCH.w, pitchCenterY(), 90);
    spawnConfetti(state.particles, PITCH.x + PITCH.w / 2, pitchCenterY(), 60);
    return;
  }
  if (shot === 'end') {
    startMatch(state);
    state.score = { home: 3, away: 2 };
    state.clock = 0;
    state.phase = 'fulltime';
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w / 2;
    state.ball.y = pitchCenterY();
    return;
  }
}

const params = new URLSearchParams(window.location.search);
applyShot(params.get('shot') || '');

// Expose the live state for automated play-testing (read-only use).
window.__harborCup = state;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    // During the staged goal celebration the match clock is frozen on purpose.
    if (!(state.phase === 'goal' && state.goalTimer > 60)) {
      updateMatch(state, dt);
    }
    render(ctx, state, now / 1000);
  } catch (err) {
    // Never let one bad frame kill the match loop.
    console.error('Harbor Cup frame error:', err);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
