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
  enrollmentIds: string[];
}

/** 仍在使用运行时身份的申请状态：清理孤儿绑定前需确认没有其他这些状态的申请。 */
export const IDENTITY_IN_USE_ENROLLMENT_STATUSES = [
  'pending_parent_confirmation',
  'active',
  'suspended',
] as const;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const rawAgentIds = input.agentIds ?? [];
  const rawEnrollmentIds = input.enrollmentIds ?? [];
  if (!Array.isArray(rawAgentIds) || !Array.isArray(rawEnrollmentIds)) {
    return { ok: false, error: 'agentIds 与 enrollmentIds 必须是数组' };
  }
  if (rawAgentIds.length === 0 && rawEnrollmentIds.length === 0) {
    return { ok: false, error: '请至少选择一个 Agent 或入园申请' };
  }
  const agentIds: string[] = [];
  const seen = new Set<string>();
  for (const value of rawAgentIds) {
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
  const enrollmentIds: string[] = [];
  const seenEnrollments = new Set<string>();
  for (const value of rawEnrollmentIds) {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      return { ok: false, error: 'enrollmentIds 只能包含 UUID 字符串' };
    }
    const normalized = value.toLowerCase();
    if (seenEnrollments.has(normalized)) continue;
    seenEnrollments.add(normalized);
    enrollmentIds.push(normalized);
  }
  if (agentIds.length + enrollmentIds.length > TEST_AGENT_PURGE_MAX_BATCH) {
    return {
      ok: false,
      error: `单次最多删除 ${TEST_AGENT_PURGE_MAX_BATCH} 条记录`,
    };
  }
  return { ok: true, value: { agentIds, enrollmentIds } };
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
