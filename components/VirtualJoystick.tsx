'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

import {
  clampJoystickOrigin,
  joystickVector,
} from '@/lib/virtual-joystick';

interface VirtualJoystickProps {
  /** x 向右为正，y 向下为正，长度 0..1 */
  onMove: (x: number, y: number) => void;
  /** 提供时在右下角显示「跳」按钮 */
  onJump?: () => void;
}

/**
 * 手机用的浮动虚拟摇杆（类似 MOBA 手游）：左下区域任意位置按下即出现底座，
 * 拖动控制方向与速度，松手归零。只在窄屏或触屏设备上显示（见 CSS）。
 */
export default function VirtualJoystick({ onMove, onJump }: VirtualJoystickProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef({ x: 0, y: 0 });
  const onMoveRef = useRef(onMove);
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [jumpPressed, setJumpPressed] = useState(false);

  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  useEffect(() => () => onMoveRef.current(0, 0), []);

  const update = useCallback((clientX: number, clientY: number) => {
    const vector = joystickVector(
      clientX - originRef.current.x,
      clientY - originRef.current.y,
    );
    setKnob({ x: vector.knobX, y: vector.knobY });
    onMoveRef.current(vector.x, vector.y);
  }, []);

  const reset = useCallback(() => {
    pointerIdRef.current = null;
    setBase(null);
    setKnob({ x: 0, y: 0 });
    onMoveRef.current(0, 0);
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    const zone = zoneRef.current;
    if (!zone) return;
    event.preventDefault();
    event.stopPropagation();
    zone.setPointerCapture(event.pointerId);
    pointerIdRef.current = event.pointerId;
    const rect = zone.getBoundingClientRect();
    const originX = clampJoystickOrigin(event.clientX, rect.left, rect.right);
    const originY = clampJoystickOrigin(event.clientY, rect.top, rect.bottom);
    originRef.current = { x: originX, y: originY };
    setBase({ x: originX - rect.left, y: originY - rect.top });
    update(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointerIdRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    update(event.clientX, event.clientY);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointerIdRef.current) return;
    event.stopPropagation();
    reset();
  };

  return (
    <div className="virtualJoystickLayer">
      <div
        ref={zoneRef}
        className="virtualJoystickZone"
        role="application"
        aria-label="虚拟摇杆：按住拖动来移动"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div
          className={`virtualJoystickBase${base ? ' isActive' : ''}`}
          style={base ? { left: base.x, top: base.y } : undefined}
        >
          <div
            className="virtualJoystickKnob"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      </div>
      {onJump ? (
        <button
          type="button"
          className={`virtualJoystickJump${jumpPressed ? ' isPressed' : ''}`}
          aria-label="跳"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setJumpPressed(true);
            onJump();
          }}
          onPointerUp={() => setJumpPressed(false)}
          onPointerCancel={() => setJumpPressed(false)}
          onPointerLeave={() => setJumpPressed(false)}
          onContextMenu={(event) => event.preventDefault()}
        >
          跳
        </button>
      ) : null}
    </div>
  );
}
