'use client';

import { type ReactNode, useState } from 'react';

// 课程页「想看看宝宝视角看到的是什么内容么？」：展开宝宝收到的课程正文（只读）。
export default function AgentViewToggle({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="learnAgentView" aria-label="宝宝视角">
      <button
        type="button"
        className="parentSecondaryAction"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? '收起宝宝视角' : '想看看宝宝视角看到的是什么内容么？'}
      </button>
      {open ? (
        <div className="learnAgentViewBody">
          <p className="learnAgentViewNote">
            下面是宝宝拿到的课程正文。真正发给宝宝的版本还会带上亮灯回报的方法和安全要求。
          </p>
          {children}
        </div>
      ) : null}
    </section>
  );
}
