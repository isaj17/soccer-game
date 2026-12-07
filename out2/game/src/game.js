// Harbor Cup — match state machine: title, kickoff, play, goal, full time.
// Owns the score, the clock, who the human controls, input and the AI tick.

import {
  FORMATION,
  GOAL_DEPTH,
  GOAL_MOUTH,
  MATCH_SECONDS,
  PITCH,
  TEAM_AWAY,
  TEAM_HOME,
  pitchCenterY,
} from './config.js';
import {
  doPass,
  doShoot,
  makeBall,
  makePlayer,
  placeAtFormation,
  resetBall,
  separatePlayers,
  steerPlayer,
  staminaSpeedScale,
  tryTakeBall,
  updateBall,
} from './physics.js';
import { updateAiPlayer } from './ai.js';
import { playCheer, playKick, playWhistle, playClick, toggleMute, unlockAudio } from './audio.js';
import { spawnConfetti, updateParticles } from './render.js';

export function createMatch() {
  const players = [];
  for (const team of [TEAM_HOME, TEAM_AWAY]) {
    FORMATION.forEach((slot, i) => {
      const p = makePlayer(team, slot, i);
      p.homeSlot = slot;
      players.push(p);
    });
  }
  const state = {
    phase: 'title', // title | play | goal | fulltime
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    players,
    ball: makeBall(),
    controlled: null,
    goalText: '',
    goalTeam: null,
    goalTimer: 0,
    charging: false,
    charge: 0,
    chargeStart: 0,
    particles: [],
    trail: [],
    keys: {},
    excitement: 0,
  };
  resetPositions(state, 'home');
  state.controlled = nearestHomeToBall(state);
  return state;
}

function resetPositions(state, kickoffTeam) {
  for (const p of state.players) {
    placeAtFormation(p, p.team.id === 'away');
  }
  // Kickoff: the kicking team's forwards step up to the centre spot.
  const kickers = state.players.filter((p) => p.team.id === kickoffTeam && p.role === 'FW');
  if (kickers[0]) {
    kickers[0].x = PITCH.x + PITCH.w / 2 - 26;
    kickers[0].y = pitchCenterY();
    kickers[0].homeX = kickers[0].x;
  }
  if (kickers[1]) {
    kickers[1].x = PITCH.x + PITCH.w / 2 + 40;
    kickers[1].y = pitchCenterY() + 44;
  }
  resetBall(state.ball);
  if (kickers[0]) {
    state.ball.owner = kickers[0];
    state.ball.lastTouch = kickers[0];
  }
}

export function nearestHomeToBall(state) {
  // While a Gull has the ball you control the dribbler — control never
  // flickers to a supporting teammate mid-dribble or mid-shot-charge.
  // Otherwise you control the nearest Gull to the ball (never the keeper).
  if (state.ball.owner && state.ball.owner.team.id === 'home' && state.ball.owner.role !== 'GK') {
    return state.ball.owner;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team.id !== 'home' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || state.players[0];
}

export function startMatch(state) {
  state.score = { home: 0, away: 0 };
  state.clock = MATCH_SECONDS;
  state.phase = 'play';
  state.particles = [];
  resetPositions(state, 'home');
  state.controlled = nearestHomeToBall(state);
  playWhistle(1);
}

function onGoalScored(state, scoringTeamId) {
  const scoring = scoringTeamId === 'home' ? TEAM_HOME : TEAM_AWAY;
  state.score[scoringTeamId === 'home' ? 'home' : 'away'] += 1;
  state.goalTeam = scoringTeamId;
  state.goalText = `${scoring.name} score!  ${state.score.home} - ${state.score.away}`;
  state.phase = 'goal';
  state.goalTimer = 2.4;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  const gx = scoringTeamId === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  spawnConfetti(state.particles, gx, pitchCenterY(), 90);
  spawnConfetti(state.particles, PITCH.x + PITCH.w / 2, pitchCenterY(), 60);
  playCheer();
  playWhistle(2);
}

function endMatch(state) {
  state.phase = 'fulltime';
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  playWhistle(3);
}

export function handleKeyDown(state, code) {
  unlockAudio();
  if (code === 'KeyM') {
    toggleMute();
    return;
  }
  if (state.phase === 'title' && (code === 'Enter' || code === 'Space')) {
    playClick();
    startMatch(state);
    return;
  }
  if (state.phase === 'fulltime' && (code === 'KeyR' || code === 'Enter' || code === 'Space')) {
    playClick();
    startMatch(state);
    return;
  }
  if (state.phase !== 'play') return;
  if (code === 'KeyJ' || code === 'Space') {
    const c = state.controlled;
    if (c && state.ball.owner === c) {
      const mates = state.players.filter((p) => p.team.id === 'home');
      if (doPass(state.ball, c, mates)) playKick(0.5);
    }
  }
  if (code === 'KeyK' || code === 'ShiftLeft' || code === 'ShiftRight') {
    const c = state.controlled;
    if (c && state.ball.owner === c && !state.charging) {
      state.charging = true;
      state.chargeStart = performance.now();
      state.charge = 0;
    }
  }
}

export function handleKeyUp(state, code) {
  if (state.phase !== 'play') {
    state.charging = false;
    return;
  }
  if (code === 'KeyK' || code === 'ShiftLeft' || code === 'ShiftRight') {
    const c = state.controlled;
    if (state.charging && c && state.ball.owner === c) {
      const chargeMs = performance.now() - state.chargeStart;
      const power = doShoot(state.ball, c, chargeMs);
      playKick(0.5 + power * 0.5);
    }
    state.charging = false;
    state.charge = 0;
  }
}

export function handleClick(state, x, y) {
  unlockAudio();
  if (state.phase === 'title') {
    playClick();
    startMatch(state);
    return;
  }
  if (state.phase === 'fulltime') {
    // Only the Play Again button area restarts; anywhere else is ignored.
    if (Math.abs(x - 640) < 130 && Math.abs(y - 537) < 40) {
      playClick();
      startMatch(state);
    }
    return;
  }
}

export function updateMatch(state, dt) {
  updateParticles(state.particles, dt);
  // Ball trail for the speed read.
  state.trail.push({ x: state.ball.x, y: state.ball.y - state.ball.z });
  if (state.trail.length > 10) state.trail.shift();
  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    updateBall(state.ball, dt, null);
    if (state.goalTimer <= 0) {
      const conceded = state.goalTeam === 'home' ? 'away' : 'home';
      resetPositions(state, conceded);
      state.controlled = nearestHomeToBall(state);
      state.phase = state.clock <= 0 ? 'fulltime' : 'play';
      if (state.phase === 'fulltime') playWhistle(3);
    }
    return;
  }
  if (state.phase !== 'play') return;
  // Clock.
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    endMatch(state);
    return;
  }
  if (state.charging) {
    state.charge = Math.min(1, (performance.now() - state.chargeStart) / 900);
  }
  // The human always controls the nearest Gull to the ball (not the keeper).
  state.controlled = nearestHomeToBall(state);
  const c = state.controlled;
  // Human movement from held keys.
  if (c) {
    const k = state.keys;
    let dx = 0;
    let dy = 0;
    if (k.KeyA || k.ArrowLeft) dx -= 1;
    if (k.KeyD || k.ArrowRight) dx += 1;
    if (k.KeyW || k.ArrowUp) dy -= 1;
    if (k.KeyS || k.ArrowDown) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      steerPlayer(c, c.x + (dx / len) * 120, c.y + (dy / len) * 120, dt, staminaSpeedScale(c));
    } else {
      steerPlayer(c, c.x, c.y, dt, 1);
    }
  }
  // AI for everyone else.
  const home = state.players.filter((p) => p.team.id === 'home');
  const away = state.players.filter((p) => p.team.id === 'away');
  for (const p of state.players) {
    if (p === c) continue;
    const mates = p.team.id === 'home' ? home : away;
    const foes = p.team.id === 'home' ? away : home;
    updateAiPlayer(p, state.ball, mates, foes, c, dt);
  }
  separatePlayers(state.players);
  // AI shooting: a Fox with the ball in range takes a shot.
  const foxBall = state.ball.owner && state.ball.owner.team.id === 'away' ? state.ball.owner : null;
  if (foxBall) {
    const goalDist = Math.hypot(foxBall.x - PITCH.x, foxBall.y - pitchCenterY());
    if (goalDist < 300 && Math.random() < dt * 1.4) {
      doShoot(state.ball, foxBall, 350 + Math.random() * 450);
      playKick(0.8);
    } else if (Math.random() < dt * 0.5) {
      const mates = away;
      if (doPass(state.ball, foxBall, mates)) playKick(0.4);
    }
  }
  // AI passing for the Gulls' off-ball carrier (when the human is not the owner).
  const gullBall = state.ball.owner && state.ball.owner.team.id === 'home' ? state.ball.owner : null;
  if (gullBall && gullBall !== c && Math.random() < dt * 0.25) {
    if (doPass(state.ball, gullBall, home)) playKick(0.4);
  }
  tryTakeBall(state.ball, state.players);
  const scorer = updateBall(state.ball, dt, (teamId) => onGoalScored(state, teamId));
  if (scorer) {
    // Ball already handled by the callback; keep it inside the net briefly.
    state.ball.x = scorer === 'home' ? PITCH.x + PITCH.w + GOAL_DEPTH - 8 : PITCH.x - GOAL_DEPTH + 8;
    state.ball.y = Math.max(pitchCenterY() - GOAL_MOUTH / 2 + 12, Math.min(pitchCenterY() + GOAL_MOUTH / 2 - 12, state.ball.y));
  }
}
