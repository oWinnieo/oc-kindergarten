import type { CSSProperties } from 'react';

import type { AgentMessageVisibility } from '@/lib/agent-event-contract';
import {
  PRIVATE_BUBBLE_LABEL,
  PUBLIC_BUBBLE_LABEL,
} from '@/lib/agent-message-visibility';

interface AgentSpeechBubbleProps {
  agentName: string;
  content: string;
  accentColor: string;
  xPercent: number;
  yPercent: number;
  /** private：主人和自家 Agent 的对话（只有主人看得到）；public：Agent 之间的公开对话 */
  visibility?: AgentMessageVisibility;
}

export default function AgentSpeechBubble({
  agentName,
  content,
  accentColor,
  xPercent,
  yPercent,
  visibility = 'private',
}: AgentSpeechBubbleProps) {
  const isPrivate = visibility === 'private';
  const scopeLabel = isPrivate ? PRIVATE_BUBBLE_LABEL : PUBLIC_BUBBLE_LABEL;
  const style = {
    left: `clamp(96px, ${xPercent}%, calc(100% - 96px))`,
    top: `${Math.max(7, yPercent)}%`,
    '--agent-speech-accent': accentColor,
  } as CSSProperties;

  return (
    <div
      className={`agentSpeechBubble ${isPrivate ? 'isPrivate' : 'isPublic'}`}
      style={style}
      role="status"
      data-visibility={visibility}
      aria-label={`${agentName}（${scopeLabel}）：${content}`}
    >
      <span className="agentSpeechBubbleHeader">
        <span className="agentSpeechBubbleName">{agentName}</span>
        <span className="agentSpeechBubbleScope">
          {isPrivate ? '🔒 ' : '📣 '}
          {scopeLabel}
        </span>
      </span>
      <span>{content}</span>
    </div>
  );
}
