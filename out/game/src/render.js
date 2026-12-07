// Harbor Cup — every pixel is drawn here by hand on one canvas:
// striped pitch, marked areas, nets, kits, the ball, the crowd, the
// scoreboard, power and stamina bars, banners and goal confetti.

import {
  BALL_RADIUS,
  GOAL_DEPTH,
  GOAL_MOUTH,
  HUD_H,
  MATCH_SECONDS,
  PITCH,
  PLAYER_RADIUS,
  TEAM_AWAY,
  TEAM_HOME,
  VIEW_H,
  VIEW_W,
  pitchCenterY,
} from './config.js';
import { formatClock } from './physics.js';

const CROWDS = [];
for (let i = 0; i < 420; i++) {
  CROWDS.push({
    x: Math.random(),
    y: Math.random(),
    hue: Math.floor(Math.random() * 360),
    phase: Math.random() * Math.PI * 2,
    jump: 0,
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowdStrip(ctx, y, h, excitement, t) {
  ctx.fillStyle = '#123524';
  ctx.fillRect(0, y, VIEW_W, h);
  for (const c of CROWDS) {
    const bob = excitement > 0.4 ? Math.abs(Math.sin(t * 9 + c.phase)) * 7 * excitement : 0;
    const px = 8 + c.x * (VIEW_W - 16);
    const py = y + 5 + c.y * (h - 10) - bob;
    ctx.fillStyle = `hsl(${c.hue} 55% ${38 + (c.y * 22) | 0}%)`;
    ctx.fillRect(px, py, 5, 6);
  }
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b9e4b' : '#248a41';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / 12, PITCH.y, PITCH.w / 12 + 1, PITCH.h);
  }
  // Speckled grass texture.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 260; i++) {
    const x = PITCH.x + ((i * 137.5) % PITCH.w);
    const y = PITCH.y + ((i * 89.3) % PITCH.h);
    ctx.fillRect(x, y, 3, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, pitchCenterY(), 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, pitchCenterY(), 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty + six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 150), pitchCenterY() - 190, 150, 380);
    ctx.strokeRect(Math.min(bx, bx + dir * 62), pitchCenterY() - 110, 62, 220);
    ctx.beginPath();
    ctx.arc(bx + dir * 108, pitchCenterY(), 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(bx + dir * 108, pitchCenterY(), 78, dir > 0 ? -0.93 : Math.PI - 0.93, dir > 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(bx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  const cy = pitchCenterY();
  const top = cy - GOAL_MOUTH / 2;
  const x0 = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
  const x1 = side === 0 ? PITCH.x : PITCH.x + PITCH.w + GOAL_DEPTH;
  // Net: pale mesh inside the frame.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, top, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let gx = x0; gx <= x1; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, top + GOAL_MOUTH);
    ctx.stroke();
  }
  for (let gy = top; gy <= top + GOAL_MOUTH; gy += 8) {
    ctx.beginPath();
    ctx.moveTo(x0, gy);
    ctx.lineTo(x1, gy);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(side === 0 ? PITCH.x : PITCH.x + PITCH.w, top);
  ctx.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.w, top + GOAL_MOUTH);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.w, top, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.w, top + GOAL_MOUTH, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, p, isControlled, t) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.95, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring + arrow.
  if (isControlled) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(t * 5) * 3;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 20 + bob);
    ctx.lineTo(p.x - 8, p.y - PLAYER_RADIUS - 32 + bob);
    ctx.lineTo(p.x + 8, p.y - PLAYER_RADIUS - 32 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Diving keeper stretches sideways.
  if (p.diveT > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.diveY, p.diveX));
    ctx.fillStyle = p.team.colour;
    roundRect(ctx, -PLAYER_RADIUS - 8, -11, (PLAYER_RADIUS + 8) * 2, 22, 10);
    ctx.fill();
    ctx.restore();
  } else {
    // Kit: body circle, trim ring, number.
    ctx.fillStyle = p.team.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.team.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS - 1.5, 0, Math.PI * 2);
    ctx.stroke();
    // Head dot to read facing at a glance.
    ctx.fillStyle = '#f5d0a9';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 6);
  // Stamina bar under the controlled player only.
  if (isControlled) {
    const w = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 8, w, 6);
    ctx.fillStyle = p.stamina < 25 ? '#ef4444' : '#4ade80';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 8, w * (p.stamina / 100), 6);
  }
}

function drawBall(ctx, ball, trail) {
  // Trail so the ball reads at speed.
  for (let i = 0; i < trail.length; i++) {
    const pt = trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.16 * (i / trail.length)})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, BALL_RADIUS * (0.5 + 0.4 * (i / trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
  const bx = ball.x;
  const by = ball.y - ball.z;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + BALL_RADIUS - 2, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS - 1, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon + seams, hand-drawn.
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const sx = bx + Math.cos(a) * 6.5;
    const sy = by + Math.sin(a) * 6.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, HUD_H - 4, VIEW_W, 4);
  ctx.textBaseline = 'middle';
  // Home (left).
  ctx.fillStyle = TEAM_HOME.colour;
  roundRect(ctx, 28, 14, 300, 58, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(TEAM_HOME.name, 44, 44);
  // Away (right).
  ctx.fillStyle = TEAM_AWAY.colour;
  roundRect(ctx, VIEW_W - 328, 14, 300, 58, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'right';
  ctx.fillText(TEAM_AWAY.name, VIEW_W - 44, 44);
  // Score + clock, dead centre and huge so a shrunken screenshot still reads.
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, VIEW_W / 2 - 130, 44);
  ctx.fillStyle = state.clock <= 10 && state.phase === 'play' ? '#f87171' : '#facc15';
  ctx.font = 'bold 44px "Courier New", monospace';
  ctx.fillText(formatClock(state.clock), VIEW_W / 2 + 150, 44);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('HARBOR CUP  •  2:00 MATCH', VIEW_W / 2, 74);
  // Shot power bar (only while charging).
  if (state.charging) {
    const w = 260;
    const x = VIEW_W / 2 - w / 2;
    const y = HUD_H - 16;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 4, y - 4, w + 8, 18, 8);
    ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#4ade80');
    grad.addColorStop(0.6, '#facc15');
    grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * state.charge, 10);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText('SHOT POWER', VIEW_W / 2, y - 12);
  }
}

function drawBanner(ctx, title, sub, colour) {
  ctx.fillStyle = 'rgba(2,6,23,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 760;
  const h = 210;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2 - 40;
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 5;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, y + 78);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '24px Arial, sans-serif';
  ctx.fillText(sub, VIEW_W / 2, y + 148);
}

export function drawTitleScreen(ctx, state, t) {
  ctx.fillStyle = 'rgba(2,6,23,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 860;
  const h = 470;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText('HARBOR CUP', VIEW_W / 2, y + 66);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('Harbor Gulls  vs  Mountain Foxes', VIEW_W / 2, y + 128);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(VIEW_W / 2 - 190, y + 158, 170, 8);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(VIEW_W / 2 + 20, y + 158, 170, 8);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '22px Arial, sans-serif';
  const lines = [
    'Move: WASD or Arrow Keys  —  you control the nearest Gull (yellow ring)',
    'Pass: J or Space     •     Shoot: K or hold Shift (power bar)',
    'Hard running drains stamina — ease off to recover.  M: mute sound.',
    'First to lead when the 2:00 clock hits zero wins the Harbor Cup.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 205 + i * 36));
  const pulse = 0.65 + Math.sin(t * 4) * 0.35;
  ctx.fillStyle = `rgba(250,204,21,${pulse})`;
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', VIEW_W / 2, y + 408);
}

export function drawFullTime(ctx, state) {
  const homeWon = state.score.home > state.score.away;
  const draw = state.score.home === state.score.away;
  const winner = draw ? 'IT\'S A DRAW' : homeWon ? 'HARBOR GULLS WIN THE CUP!' : 'MOUNTAIN FOXES WIN THE CUP!';
  const colour = draw ? '#facc15' : homeWon ? TEAM_HOME.colour : TEAM_AWAY.colour;
  ctx.fillStyle = 'rgba(2,6,23,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 820;
  const h = 380;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 5;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, y + 52);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, VIEW_W / 2, y + 140);
  ctx.fillStyle = colour;
  ctx.font = 'bold 36px Arial, sans-serif';
  ctx.fillText(winner, VIEW_W / 2, y + 216);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '22px Arial, sans-serif';
  ctx.fillText('Press R or click Play Again for a rematch', VIEW_W / 2, y + 272);
  ctx.fillStyle = '#facc15';
  roundRect(ctx, VIEW_W / 2 - 110, y + 300, 220, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('PLAY AGAIN', VIEW_W / 2, y + 327);
}

export function drawParticles(ctx, particles) {
  for (const pt of particles) {
    ctx.fillStyle = pt.colour;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
    ctx.restore();
  }
}

export function spawnConfetti(particles, x, y, n) {
  const colours = ['#facc15', '#2563eb', '#dc2626', '#4ade80', '#f472b6', '#ffffff'];
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 120,
      y: y + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 260,
      vy: -80 - Math.random() * 260,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 10,
      size: 6 + Math.random() * 8,
      colour: colours[i % colours.length],
      life: 1.6 + Math.random() * 0.8,
    });
  }
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.vy += 420 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.rot += pt.vr * dt;
    pt.life -= dt;
    if (pt.life <= 0 || pt.y > VIEW_H) particles.splice(i, 1);
  }
}

export function render(ctx, state, t) {
  const excitement = state.phase === 'goal' ? 1 : state.phase === 'play' ? 0.25 : 0;
  // Stands above and below the pitch.
  drawCrowdStrip(ctx, HUD_H, 26, excitement, t);
  drawCrowdStrip(ctx, VIEW_H - 26, 26, excitement, t);
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  // Players: away first so the home team draws on top.
  for (const p of state.players) {
    if (p.team.id === 'away') drawPlayer(ctx, p, false, t);
  }
  for (const p of state.players) {
    if (p.team.id === 'home') drawPlayer(ctx, p, p === state.controlled, t);
  }
  drawBall(ctx, state.ball, state.trail);
  drawParticles(ctx, state.particles);
  drawScoreboard(ctx, state);
  if (state.phase === 'goal') {
    drawBanner(ctx, 'GOAL!', state.goalText, state.goalTeam === 'home' ? TEAM_HOME.colour : TEAM_AWAY.colour);
  } else if (state.phase === 'title') {
    drawTitleScreen(ctx, state, t);
  } else if (state.phase === 'fulltime') {
    drawFullTime(ctx, state);
  }
  // Kickoff hint during the first seconds of play.
  if (state.phase === 'play' && state.clock > MATCH_SECONDS - 3) {
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    roundRect(ctx, VIEW_W / 2 - 210, VIEW_H - 64, 420, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Kick off!  WASD move  •  J pass  •  K shoot', VIEW_W / 2, VIEW_H - 47);
  }
}
