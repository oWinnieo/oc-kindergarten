import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  TEST_AGENT_PURGE_CONFIRMATION,
  TEST_AGENT_PURGE_MAX_BATCH,
  UNFINISHED_ENROLLMENT_STATUSES,
  isTestAgentPurgeEnabled,
  parseTestAgentPurge,
  uniqueRuntimeIdentities,
} from '../lib/test-agent-purge-contract';

// 开关：只有显式 =1 才启用。
assert.equal(isTestAgentPurgeEnabled({}), false);
assert.equal(
  isTestAgentPurgeEnabled({ OC_KINDERGARTEN_ENABLE_TEST_AGENT_PURGE: '0' }),
  false,
);
assert.equal(
  isTestAgentPurgeEnabled({ OC_KINDERGARTEN_ENABLE_TEST_AGENT_PURGE: 'true' }),
  false,
);
assert.equal(
  isTestAgentPurgeEnabled({ OC_KINDERGARTEN_ENABLE_TEST_AGENT_PURGE: '1' }),
  true,
);

// 二次确认必须精确匹配。
assert.equal(parseTestAgentPurge({ agentIds: ['a'] }).ok, false);
assert.equal(
  parseTestAgentPurge({ agentIds: ['a'], confirm: '确认' }).ok,
  false,
);
assert.equal(parseTestAgentPurge(null).ok, false);
assert.equal(parseTestAgentPurge([]).ok, false);

const confirm = TEST_AGENT_PURGE_CONFIRMATION;
assert.equal(parseTestAgentPurge({ agentIds: [], confirm }).ok, false);
assert.equal(parseTestAgentPurge({ agentIds: 'a', confirm }).ok, false);
assert.equal(parseTestAgentPurge({ agentIds: [1], confirm }).ok, false);
assert.equal(parseTestAgentPurge({ agentIds: [''], confirm }).ok, false);
assert.equal(parseTestAgentPurge({ agentIds: [' a'], confirm }).ok, false);
assert.equal(
  parseTestAgentPurge({ agentIds: ['x'.repeat(129)], confirm }).ok,
  false,
);

const deduped = parseTestAgentPurge({
  agentIds: ['agent-a', 'agent-b', 'agent-a'],
  confirm,
});
assert.ok(deduped.ok);
assert.deepEqual(deduped.value.agentIds, ['agent-a', 'agent-b']);

const maxBatch = Array.from(
  { length: TEST_AGENT_PURGE_MAX_BATCH },
  (_, index) => `agent-${index}`,
);
assert.equal(parseTestAgentPurge({ agentIds: maxBatch, confirm }).ok, true);
assert.equal(
  parseTestAgentPurge({ agentIds: [...maxBatch, 'agent-extra'], confirm }).ok,
  false,
);

// 只清理未完成申请；已完成/归档的申请仅通过 profile.enrollmentId 精确删除。
assert.deepEqual(
  [...UNFINISHED_ENROLLMENT_STATUSES],
  ['draft', 'awaiting_pairing', 'pending_parent_confirmation'],
);

assert.deepEqual(
  uniqueRuntimeIdentities([
    { provider: 'openclaw', runtimeInstanceId: 'rt-1', nativeAgentId: 'main' },
    { provider: 'openclaw', runtimeInstanceId: 'rt-1', nativeAgentId: 'main' },
    { provider: 'hermes', runtimeInstanceId: 'rt-1', nativeAgentId: 'main' },
  ]),
  [
    { provider: 'openclaw', runtimeInstanceId: 'rt-1', nativeAgentId: 'main' },
    { provider: 'hermes', runtimeInstanceId: 'rt-1', nativeAgentId: 'main' },
  ],
);

// 删除顺序需满足外键依赖，且不得删除 parent_users。
const purgeSource = readFileSync(
  join(process.cwd(), 'lib/test-agent-purge.ts'),
  'utf8',
);
const deleteOrder = Array.from(purgeSource.matchAll(/\.delete\((\w+)\)/g)).map(
  (match) => match[1],
);
assert.deepEqual(deleteOrder, [
  'agentActionCommands',
  'agentEventCursors',
  'agentLatestStates',
  'agentEventLog',
  'runtimeCredentials',
  'providerAgentBindings',
  'eventOutbox',
  'agentProfiles',
  'agentEnrollments',
  'eventOutbox',
]);
assert.equal(purgeSource.includes('.delete(parentUsers)'), false);
assert.match(purgeSource, /type: 'agent\.profile\.removed'/);
assert.match(purgeSource, /dispatchPendingOutbox\(\)/);

const routeSource = readFileSync(
  join(process.cwd(), 'app/api/admin/test-agents/route.ts'),
  'utf8',
);
assert.match(routeSource, /authorizeAdminRequest\(request\)/);
assert.match(routeSource, /isTestAgentPurgeEnabled\(\)/);
assert.match(routeSource, /hasSameOrigin\(request\)/);

console.log('verify-test-agent-purge: ok');
