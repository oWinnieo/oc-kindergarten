export const TEST_AGENT_PURGE_CONFIRMATION = '确认删除';
export const TEST_AGENT_PURGE_MAX_BATCH = 100;
export const TEST_AGENT_PURGE_ENV = 'OC_KINDERGARTEN_ENABLE_TEST_AGENT_PURGE';

/** 尚未完成的入园申请状态；清理时同一运行时身份下的这些申请一并删除。 */
export const UNFINISHED_ENROLLMENT_STATUSES = [
  'draft',
  'awaiting_pairing',
  'pending_parent_confirmation',
] as const;

export interface TestAgentPurgeInput {
  agentIds: string[];
}

export interface RuntimeIdentity {
  provider: string;
  runtimeInstanceId: string;
  nativeAgentId: string;
}

type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isTestAgentPurgeEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env[TEST_AGENT_PURGE_ENV] === '1';
}

export function parseTestAgentPurge(
  input: unknown,
): ParseResult<TestAgentPurgeInput> {
  if (!isRecord(input)) return { ok: false, error: '请求体必须是对象' };
  if (input.confirm !== TEST_AGENT_PURGE_CONFIRMATION) {
    return {
      ok: false,
      error: `需要输入「${TEST_AGENT_PURGE_CONFIRMATION}」进行二次确认`,
    };
  }
  if (!Array.isArray(input.agentIds) || input.agentIds.length === 0) {
    return { ok: false, error: 'agentIds 必须是非空数组' };
  }
  const agentIds: string[] = [];
  const seen = new Set<string>();
  for (const value of input.agentIds) {
    if (
      typeof value !== 'string' ||
      value.trim() !== value ||
      value.length === 0 ||
      value.length > 128
    ) {
      return { ok: false, error: 'agentIds 只能包含 1-128 位的 agentId 字符串' };
    }
    if (seen.has(value)) continue;
    seen.add(value);
    agentIds.push(value);
  }
  if (agentIds.length > TEST_AGENT_PURGE_MAX_BATCH) {
    return {
      ok: false,
      error: `单次最多删除 ${TEST_AGENT_PURGE_MAX_BATCH} 个 Agent`,
    };
  }
  return { ok: true, value: { agentIds } };
}

export function runtimeIdentityKey(identity: RuntimeIdentity): string {
  return JSON.stringify([
    identity.provider,
    identity.runtimeInstanceId,
    identity.nativeAgentId,
  ]);
}

/** 去重运行时身份，用于定位同一 provider+runtimeInstanceId+nativeAgentId 的未完成申请。 */
export function uniqueRuntimeIdentities(
  identities: readonly RuntimeIdentity[],
): RuntimeIdentity[] {
  const byKey = new Map<string, RuntimeIdentity>();
  for (const identity of identities) {
    byKey.set(runtimeIdentityKey(identity), identity);
  }
  return Array.from(byKey.values());
}
