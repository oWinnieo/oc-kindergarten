'use client';

import type { CheckpointLight } from '@/lib/learning-contract';

// 上课 / 卸载的亮灯进度，与入园进度灯同一套样式。
export default function LessonLights({ lights, label }: { lights: CheckpointLight[]; label: string }) {
  const notes = lights.filter((light) => light.note);
  return (
    <div className="agentReadinessTrack lessonLights" aria-label={label}>
      <ol
        className="agentReadinessLights"
        style={{ gridTemplateColumns: `repeat(${Math.min(lights.length, 5)}, minmax(0, 1fr))` }}
      >
        {lights.map((light) => (
          <li
            key={light.key}
            className={`agentReadinessStep${light.state === 'done' ? ' isDone' : ''}${light.state === 'failed' ? ' isFailed' : ''}`}
            title={light.note ?? undefined}
          >
            <span className="agentReadinessDot" aria-hidden="true" />
            <span>
              {light.label}
              {light.state === 'failed' ? '（没做到）' : ''}
              {light.by === 'owner' ? '（主人点亮）' : ''}
            </span>
          </li>
        ))}
      </ol>
      {notes.length > 0 ? (
        <ul className="lessonLightNotes">
          {notes.map((light) => (
            <li key={light.key}>
              <strong>{light.label}：</strong>
              {light.note}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
