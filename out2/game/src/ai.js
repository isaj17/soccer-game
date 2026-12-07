// Harbor Cup — team AI: pressing, support runs, marking and goalkeeping.
// The human controls one blue shirt; every other player is driven here.

import { GOAL_MOUTH, PITCH, pitchCenterY } from './config.js';
import { clamp, dist, staminaSpeedScale, steerPlayer } from './physics.js';

// Where a player stands when play is calm: formation spot, shifted toward
// the ball so the team shape breathes with the game.
export function supportSpot(p, ball, teamAttacking) {
  const shift = teamAttacking ? 0.16 : -0.1;
  const sx = clamp(p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.22 + shift * PITCH.w * p.team.attackDir * 0.3, PITCH.x + 30, PITCH.x + PITCH.w - 30);
  const sy = clamp(p.homeY + (ball.y - pitchCenterY()) * 0.3, PITCH.y + 30, PITCH.y + PITCH.h - 30);
  return { x: sx, y: sy };
}

function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Goalkeeper: hug the line, track the ball, and dive at a fast shot.
export function updateGoalkeeper(gk, ball, dt) {
  const dir = gk.team.attackDir;
  const lineX = dir > 0 ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
  const cy = pitchCenterY();
  if (gk.diveT > 0) {
    gk.diveT -= dt;
    gk.x += gk.diveX * dt;
    gk.y += gk.diveY * dt;
    return;
  }
  const targetY = clamp(cy + (ball.y - cy) * 0.45, cy - GOAL_MOUTH / 2 + 6, cy + GOAL_MOUTH / 2 - 6);
  const targetX = lineX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.02 * dir;
  steerPlayer(gk, targetX, targetY, dt, 0.9);
  // Dive: a loose ball flying at our goal gets a lunge.
  if (!ball.owner && ball.vx * dir < -260) {
    const approaching = dir > 0 ? ball.x < PITCH.x + 320 : ball.x > PITCH.x + PITCH.w - 320;
    if (approaching && Math.abs(ball.y - cy) < GOAL_MOUTH) {
      gk.diveT = 0.45;
      gk.diveX = (ball.x - gk.x) * 2.2;
      gk.diveY = (ball.y - gk.y) * 2.2;
    }
  }
}

// One AI outfield player per tick.
export function updateAiPlayer(p, ball, mates, foes, controlled, dt) {
  if (p === controlled) return;
  const myTeamHasBall = ball.owner && ball.owner.team === p.team;
  const ballLoose = !ball.owner;
  const scale = staminaSpeedScale(p);
  if (p.role === 'GK') {
    updateGoalkeeper(p, ball, dt);
    return;
  }
  if (myTeamHasBall) {
    if (ball.owner === p) {
      // The AI dribbler: carry it toward goal, veering away from the nearest foe.
      const dir = p.team.attackDir;
      const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
      const foe = nearestToBall(foes, p);
      let tx = goalX;
      let ty = pitchCenterY() + (p.y < pitchCenterY() ? -40 : 40);
      if (foe && dist(foe.x, foe.y, p.x, p.y) < 90) {
        ty = p.y + (foe.y > p.y ? -120 : 120);
        tx = p.x + dir * 160;
      }
      steerPlayer(p, tx, ty, dt, 0.92 * scale);
    } else {
      // Support run: push upfield into space ahead of the ball.
      const spot = supportSpot(p, ball, true);
      steerPlayer(p, spot.x, spot.y, dt, 0.75 * scale);
    }
    return;
  }
  // Defending: the nearest outfield player presses the ball, the rest mark
  // space and goal-side positions.
  const presser = nearestToBall(mates.filter((m) => m.role !== 'GK'), ball);
  if (p === presser || ballLoose) {
    const tx = ball.x + (ball.owner ? -ball.owner.team.attackDir * 6 : 0);
    steerPlayer(p, tx, ball.y, dt, 0.98 * scale);
  } else {
    const spot = supportSpot(p, ball, false);
    const gx = p.team.attackDir > 0 ? PITCH.x + PITCH.w * 0.35 : PITCH.x + PITCH.w * 0.65;
    steerPlayer(p, (spot.x + gx) / 2, spot.y, dt, 0.7 * scale);
  }
}
