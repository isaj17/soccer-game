// Harbor Cup — ball and player physics: movement, dribbling, passing,
// shooting, wall bounces and goal detection. No drawing lives here.

import {
  BALL_FRICTION,
  BALL_RADIUS,
  GOAL_DEPTH,
  GOAL_MOUTH,
  MATCH_SECONDS,
  PITCH,
  PLAYER_ACCEL,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SHOT_CHARGE_MS,
  SHOT_MAX_SPEED,
  SHOT_MIN_SPEED,
  PASS_SPEED,
  pitchCenterY,
} from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function makePlayer(team, slot, index) {
  return {
    team,
    role: slot.role,
    num: slot.num,
    index,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    stamina: 100,
    homeX: 0,
    homeY: 0,
    diveT: 0,
    diveX: 0,
    diveY: 0,
  };
}

// Place a player at its formation spot. `flip` mirrors the formation so the
// away team starts on the opposite half.
export function placeAtFormation(player, flip) {
  const slot = player.homeSlot;
  const fx = flip ? 1 - slot.x : slot.x;
  player.x = PITCH.x + fx * PITCH.w;
  player.y = PITCH.y + slot.y * PITCH.h;
  player.homeX = player.x;
  player.homeY = player.y;
  player.vx = 0;
  player.vy = 0;
  player.diveT = 0;
}

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: pitchCenterY(),
    vx: 0,
    vy: 0,
    z: 0, // visual "rise" of a struck ball; 0 = on the grass
    vz: 0,
    owner: null, // the player currently dribbling, or null when loose
    lastTouch: null,
    noTakeUntil: 0, // ms: the releaser may not instantly re-take their own pass/shot
    noTakePlayer: null,
  };
}

export function resetBall(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = pitchCenterY();
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.noTakeUntil = 0;
  ball.noTakePlayer = null;
}

// Steer a player toward (tx, ty) at up to `speed`, with acceleration and
// stamina: sprinting at full tilt drains stamina, standing still restores it.
export function steerPlayer(p, tx, ty, dt, speedScale) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let want = 0;
  let ax = 0;
  let ay = 0;
  if (d > 4) {
    want = PLAYER_SPEED * (speedScale || 1);
    ax = (dx / d) * PLAYER_ACCEL;
    ay = (dy / d) * PLAYER_ACCEL;
  }
  p.vx += ax * dt;
  p.vy += ay * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > want && want > 0) {
    p.vx = (p.vx / sp) * want;
    p.vy = (p.vy / sp) * want;
  } else if (want === 0) {
    p.vx *= Math.pow(0.0001, dt);
    p.vy *= Math.pow(0.0001, dt);
  }
  // Stamina: hard running costs it, easing off gives it back. Below 25 the
  // legs go heavy and the player tops out at 70% speed.
  const moving = Math.hypot(p.vx, p.vy) > PLAYER_SPEED * 0.55;
  if (moving) p.stamina = Math.max(0, p.stamina - 9 * dt);
  else p.stamina = Math.min(100, p.stamina + 14 * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  keepPlayerOnPitch(p);
}

export function staminaSpeedScale(p) {
  return p.stamina < 25 ? 0.7 : 1;
}

export function keepPlayerOnPitch(p) {
  const m = PLAYER_RADIUS + 2;
  p.x = clamp(p.x, PITCH.x - GOAL_DEPTH + m, PITCH.x + PITCH.w + GOAL_DEPTH - m);
  p.y = clamp(p.y, PITCH.y + m, PITCH.y + PITCH.h - m);
}

// Keep two players from standing inside each other.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// A loose ball rolls, slows, bounces off the touchlines and the goal frames,
// and reports a goal when it crosses a line inside the mouth.
export function updateBall(ball, dt, onGoal) {
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner's feet.
    const o = ball.owner;
    const sp = Math.hypot(o.vx, o.vy);
    const nx = sp > 20 ? o.vx / sp : o.team.attackDir;
    const ny = sp > 20 ? o.vy / sp : 0;
    ball.x = o.x + nx * (PLAYER_RADIUS + BALL_RADIUS + 2);
    ball.y = o.y + ny * (PLAYER_RADIUS + BALL_RADIUS + 2);
    ball.vx = 0;
    ball.vy = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= Math.pow(BALL_FRICTION, dt * 60);
  ball.vy *= Math.pow(BALL_FRICTION, dt * 60);
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;
  // Ball rise: a struck ball climbs then falls back to the grass.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const cy = pitchCenterY();
  const top = PITCH.y + BALL_RADIUS;
  const bot = PITCH.y + PITCH.h - BALL_RADIUS;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.55;
  } else if (ball.y > bot) {
    ball.y = bot;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.w;
  const inMouth = Math.abs(ball.y - cy) < GOAL_MOUTH / 2 - 2;
  // A goal is decided the moment the ball crosses the line inside the
  // mouth — not 34 px later, by which time a rising shot has drifted
  // out of the mouth and would wrongly bounce off the frame.
  if (ball.x < leftLine) {
    if (inMouth && ball.z < 30) {
      if (onGoal) onGoal('away');
      return 'away';
    }
    ball.x = leftLine;
    ball.vx = Math.abs(ball.vx) * 0.5;
  } else if (ball.x > rightLine) {
    if (inMouth && ball.z < 30) {
      if (onGoal) onGoal('home');
      return 'home';
    }
    ball.x = rightLine;
    ball.vx = -Math.abs(ball.vx) * 0.5;
  }
  return null;
}

// Whoever gets a foot to a loose ball first takes it. The player who just
// released it may not snatch it straight back mid-flight.
export function tryTakeBall(ball, players) {
  if (ball.owner) return;
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  let best = null;
  let bestD = PLAYER_RADIUS + BALL_RADIUS + 6;
  for (const p of players) {
    if (p === ball.noTakePlayer && now < ball.noTakeUntil) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    ball.lastTouch = best;
  }
}

// Pass to the teammate best placed ahead of the passer, leading them a touch.
export function doPass(ball, passer, mates) {
  let best = null;
  let bestScore = -Infinity;
  const fx = passer.team.attackDir;
  for (const m of mates) {
    if (m === passer) continue;
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 620) continue;
    const ahead = (dx * fx) / (d || 1);
    const score = ahead * 2 - d / 400 + (m.role === 'FW' ? 0.35 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;
  const lead = 26;
  const tx = best.x + best.vx * 0.12 + fx * lead;
  const ty = best.y + best.vy * 0.12;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * PASS_SPEED;
  ball.vy = (dy / d) * PASS_SPEED;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = passer;
  ball.noTakePlayer = passer;
  ball.noTakeUntil = performance.now() + 400;
  return true;
}

// Shoot at the opponent's goal. Charge 0..1 scales speed and rise;
// aiming picks the far corner from the keeper when charged, near post when not.
export function doShoot(ball, shooter, chargeMs) {
  const charge = clamp(chargeMs / SHOT_CHARGE_MS, 0, 1);
  const dir = shooter.team.attackDir;
  const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const cy = pitchCenterY();
  const farCorner = shooter.y < cy ? cy + GOAL_MOUTH / 2 - 16 : cy - GOAL_MOUTH / 2 + 16;
  const nearPost = shooter.y < cy ? cy - GOAL_MOUTH / 2 + 16 : cy + GOAL_MOUTH / 2 - 16;
  const targetY = charge > 0.45 ? farCorner : nearPost;
  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = SHOT_MIN_SPEED + (SHOT_MAX_SPEED - SHOT_MIN_SPEED) * charge;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 2;
  ball.vz = 60 + 140 * charge; // a struck ball lifts a little, then drops
  ball.lastTouch = shooter;
  ball.noTakePlayer = shooter;
  ball.noTakeUntil = performance.now() + 400;
  return charge;
}

export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export { MATCH_SECONDS };
