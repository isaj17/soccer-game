// Harbor Cup — shared constants: pitch, teams, match rules.
// Every number the other modules use lives here so tuning is one edit.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const HUD_H = 86;

// Pitch rectangle (inside the canvas, below the scoreboard bar).
export const PITCH = { x: 48, y: 112, w: 1184, h: 640 };
export const GOAL_MOUTH = 150; // goal mouth height in px
export const GOAL_DEPTH = 34; // how far the net sticks out past the line
export const MATCH_SECONDS = 120;

export const TEAM_HOME = {
  id: 'home',
  name: 'HARBOR GULLS',
  short: 'GUL',
  colour: '#2563eb',
  trim: '#bfdbfe',
  attackDir: 1, // attacks the right-hand goal
};

export const TEAM_AWAY = {
  id: 'away',
  name: 'MOUNTAIN FOXES',
  short: 'FOX',
  colour: '#dc2626',
  trim: '#fecaca',
  attackDir: -1, // attacks the left-hand goal
};

// 5v5: goalkeeper + 2 defenders + 2 forwards, as fractions of the pitch.
// x is measured from the team's own goal line towards the opponent's goal.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5, num: 1 },
  { role: 'DF', x: 0.26, y: 0.28, num: 2 },
  { role: 'DF', x: 0.26, y: 0.72, num: 3 },
  { role: 'FW', x: 0.52, y: 0.32, num: 9 },
  { role: 'FW', x: 0.52, y: 0.68, num: 10 },
];

export const PLAYER_RADIUS = 17;
export const BALL_RADIUS = 10;
export const PLAYER_SPEED = 265;
export const PLAYER_ACCEL = 2400;
export const BALL_FRICTION = 0.985;
export const PASS_SPEED = 560;
export const SHOT_MIN_SPEED = 480;
export const SHOT_MAX_SPEED = 940;
export const SHOT_CHARGE_MS = 900;

export function pitchCenterY() {
  return PITCH.y + PITCH.h / 2;
}
