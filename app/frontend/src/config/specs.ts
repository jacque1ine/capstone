/**
 * Numbers that come from docs/specs.md and the Decisions log.
 *
 * Every one of these is a preliminary target, not a measured result: the
 * Google Doc's own warning. When a target is confirmed or changed by testing,
 * change it here and nowhere else, then record it in the Decisions log.
 *
 * Nothing in src/ may write one of these numbers inline.
 */

/** specs.md 6: iPad Drive control speeds.*/
export const SPEED_LIMITS = {
  slow: 0.2,
  fast: 1.0,
} as const;

/** specs.md 6: hard cap. Nothing may command more than this.
 *  Raised from the TurtleBot4 safe-mode 0.31 m/s with Fast (2026-11-30). */
export const MAX_SPEED_MS = 1.0;

/** specs.md 5: data older than this is visibly stale.
 *  OPEN QUESTION: a team comment on the Google Doc disagrees with 2 s.
 *  See docs/open-questions.md before treating this as settled. */
export const STALE_AFTER_MS = 2000;

/** specs.md 5: the robot is commanded to stop within 1 s of losing the link. */
export const SIGNAL_LOSS_STOP_MS = 1000;

/** specs.md 4: a lost link is on screen within 1 s. */
export const LINK_WARNING_MS = 1000;

/** specs.md 4: reconnect within 5 s of the network coming back. */
export const RECONNECT_TARGET_MS = 5000;

/** specs.md 4: command latency target, measured round trip. */
export const COMMAND_LATENCY_TARGET_MS = 200;

/** specs.md 4: end-to-end map display latency target. */
export const MAP_LATENCY_TARGET_MS = 500;

/** CLAUDE.md: drive commands go out about 10 times a second while held. */
export const DRIVE_HZ = 10;

/** specs.md 9: map and status update, and logging, at 5 Hz or better. */
export const MIN_UPDATE_HZ = 5;

/** specs.md 5: low-battery warning at 20%. Both batteries. */
export const LOW_BATTERY_PERCENT = 20;

/** specs.md 2: at least 4 floors, basement plus three. */
export const MAX_FLOORS = 4;

/** specs.md 2: occupancy grid resolution the robot publishes. */
export const GRID_RESOLUTION_M = 0.05;

/** Decisions log: END SCAN is a hold, so it cannot be hit by accident.
 *  The length is a guess until glove testing; 1.5 s is the design brief's. */
export const END_SCAN_HOLD_MS = 1500;

/** Tap budget (decisions log). Checked by the tests in src/__tests__. */
export const TAP_BUDGET = {
  startScan: 1,
  resumeScan: 1,
  seeRobotFloor: 0,
  lookAtAnotherFloor: 1,
  confirmFloor: 1,
  takeManualControl: 1,
  saveHome: 2,
  returnHome: 1,
  stop: 1,
} as const;
