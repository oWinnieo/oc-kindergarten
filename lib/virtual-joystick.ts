/** 虚拟摇杆的纯计算：手指相对底座中心的位移 → 归一化方向向量（屏幕坐标，y 向下为正）。 */
export const JOYSTICK_RADIUS_PX = 52;
export const JOYSTICK_DEADZONE = 0.12;

export interface JoystickVector {
  /** 摇杆头相对底座中心的像素位移（已限制在半径内） */
  knobX: number;
  knobY: number;
  /** 输出给移动逻辑的向量，长度 0..1，死区内为 0 */
  x: number;
  y: number;
}

export function joystickVector(
  dx: number,
  dy: number,
  radius = JOYSTICK_RADIUS_PX,
  deadzone = JOYSTICK_DEADZONE,
): JoystickVector {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || radius <= 0) {
    return { knobX: 0, knobY: 0, x: 0, y: 0 };
  }
  const distance = Math.hypot(dx, dy);
  const clamped = Math.min(distance, radius);
  const knobX = distance > 0 ? (dx / distance) * clamped : 0;
  const knobY = distance > 0 ? (dy / distance) * clamped : 0;
  const magnitude = clamped / radius;
  if (magnitude < deadzone || distance === 0) {
    return { knobX, knobY, x: 0, y: 0 };
  }
  const scaled = Math.min(1, (magnitude - deadzone) / (1 - deadzone));
  return {
    knobX,
    knobY,
    x: (dx / distance) * scaled,
    y: (dy / distance) * scaled,
  };
}

/** 底座中心不能贴边：限制在区域内留出半径和边距。 */
export function clampJoystickOrigin(
  value: number,
  min: number,
  max: number,
  radius = JOYSTICK_RADIUS_PX,
  margin = 8,
): number {
  const low = min + radius + margin;
  const high = max - radius - margin;
  if (low > high) return (min + max) / 2;
  return Math.min(high, Math.max(low, value));
}
