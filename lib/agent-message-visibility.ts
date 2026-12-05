import type {
  AgentMessageEvent,
  AgentMessageVisibility,
  AgentRuntimeEvent,
} from './agent-event-contract';

/** 教室里关于两种气泡的统一说明文案（教室说明面板、入园页、引导页共用）。 */
export const PRIVATE_BUBBLE_TIP = '主人和 agent 的对话只有主人自己能看到。';
export const PUBLIC_BUBBLE_TIP =
  '以后不同主人的 agent 之间的对话会用公开气泡显示，教室里所有人都能看到。';
export const PRIVATE_BUBBLE_LABEL = '仅你可见';
export const PUBLIC_BUBBLE_LABEL = '公开';

export function agentMessageVisibility(
  event: Pick<AgentMessageEvent, 'visibility'>,
): AgentMessageVisibility {
  return event.visibility === 'public' ? 'public' : 'private';
}

/**
 * 某个观众能不能收到这条事件：状态、进出场对所有人公开；
 * private 消息只给这个 Agent 的主人（ownedAgentIds 包含它）。
 */
export function isAgentEventVisibleTo(
  event: AgentRuntimeEvent,
  ownedAgentIds: ReadonlySet<string>,
): boolean {
  if (event.type !== 'agent.message') return true;
  if (agentMessageVisibility(event) === 'public') return true;
  return ownedAgentIds.has(event.agentId);
}
