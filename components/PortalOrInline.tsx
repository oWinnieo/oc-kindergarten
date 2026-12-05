'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** 有目标节点时把内容挂到目标节点里（例如手机抽屉菜单），否则原地渲染。 */
export default function PortalOrInline({
  target,
  children,
}: {
  target: HTMLElement | null;
  children: ReactNode;
}) {
  return target ? createPortal(children, target) : <>{children}</>;
}
