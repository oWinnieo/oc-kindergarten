import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';

import { getDatabaseClient } from './db/client';
import {
  agentActionCommands,
  agentEnrollments,
  agentEventCursors,
  agentEventLog,
  agentLatestStates,
  agentProfiles,
  eventOutbox,
  parentUsers,
  providerAgentBindings,
  runtimeCredentials,
} from './db/schema';
import { dispatchPendingOutbox } from './durable-agent-store';
import {
  UNFINISHED_ENROLLMENT_STATUSES,
  uniqueRuntimeIdentities,
  type RuntimeIdentity,
} from './test-agent-purge-contract';

const OUTBOX_AGENT_REGISTRY = 'agent.registry';

export interface PurgeableAgentSummary {
  agentId: string;
  displayName: string;
  source: string;
  providers: string[];
  parentUserId: string | null;
  parentDisplayName: string | null;
  enrollmentStatus: string | null;
  bindingStatuses: string[];
  presence: string | null;
  state: string | null;
  archived: boolean;
  createdAt: string;
}

export interface TestAgentPurgeResult {
  removedAgentIds: string[];
  missingAgentIds: string[];
  removedBindings: number;
  removedCredentials: number;
  removedEnrollments: number;
}

/** 列出所有已入园（存在 agent_profiles）的 Agent，供管理员勾选清理。 */
export async function listPurgeableAgents(): Promise<PurgeableAgentSummary[]> {
  const { database } = getDatabaseClient();
  const profiles = await database
    .select({
      agentId: agentProfiles.agentId,
      displayName: agentProfiles.displayName,
      source: agentProfiles.source,
      ownerId: agentProfiles.ownerId,
      archivedAt: agentProfiles.archivedAt,
      createdAt: agentProfiles.createdAt,
      parentDisplayName: parentUsers.displayName,
      enrollmentStatus: agentEnrollments.status,
      enrollmentProvider: agentEnrollments.provider,
      presence: agentLatestStates.presenceAction,
      state: agentLatestStates.state,
    })
    .from(agentProfiles)
    .leftJoin(parentUsers, eq(parentUsers.id, agentProfiles.ownerId))
    .leftJoin(
      agentEnrollments,
      eq(agentEnrollments.id, agentProfiles.enrollmentId),
    )
    .leftJoin(
      agentLatestStates,
      eq(agentLatestStates.agentId, agentProfiles.agentId),
    )
    .orderBy(agentProfiles.createdAt, agentProfiles.agentId);
  if (profiles.length === 0) return [];

  const bindings = await database
    .select({
      agentId: providerAgentBindings.agentId,
      provider: providerAgentBindings.provider,
      status: providerAgentBindings.status,
    })
    .from(providerAgentBindings)
    .where(
      inArray(
        providerAgentBindings.agentId,
        profiles.map((profile) => profile.agentId),
      ),
    );
  const bindingsByAgent = new Map<string, { provider: string; status: string }[]>();
  for (const binding of bindings) {
    if (!binding.agentId) continue;
    const list = bindingsByAgent.get(binding.agentId) ?? [];
    list.push({ provider: binding.provider, status: binding.status });
    bindingsByAgent.set(binding.agentId, list);
  }

  return profiles.map((profile) => {
    const agentBindings = bindingsByAgent.get(profile.agentId) ?? [];
    const providers = new Set(agentBindings.map((binding) => binding.provider));
    if (profile.enrollmentProvider) providers.add(profile.enrollmentProvider);
    return {
      agentId: profile.agentId,
      displayName: profile.displayName,
      source: profile.source,
      providers: Array.from(providers).sort(),
      parentUserId: profile.ownerId,
      parentDisplayName: profile.parentDisplayName ?? null,
      enrollmentStatus: profile.enrollmentStatus ?? null,
      bindingStatuses: agentBindings.map((binding) => binding.status),
      presence: profile.presence ?? null,
      state: profile.state ?? null,
      archived: profile.archivedAt !== null,
      createdAt: profile.createdAt.toISOString(),
    };
  });
}

/**
 * 按 agentId 彻底删除测试 Agent（参照 cleanupStressRun）。
 * 单事务内依次删除命令、游标、最新状态、事件日志、运行时凭证、绑定、outbox、
 * 档案（share_settings / moments 经外键级联）与入园申请；不删除 parent_users。
 * 提交后写入 agent.profile.removed 并分发，教室实时移除对应形象。
 */
export async function purgeTestAgents(
  requestedAgentIds: readonly string[],
): Promise<TestAgentPurgeResult> {
  const { database } = getDatabaseClient();
  const empty: TestAgentPurgeResult = {
    removedAgentIds: [],
    missingAgentIds: [...requestedAgentIds],
    removedBindings: 0,
    removedCredentials: 0,
    removedEnrollments: 0,
  };
  if (requestedAgentIds.length === 0) return empty;

  const now = new Date();
  const result = await database.transaction(async (transaction) => {
    const profiles = await transaction
      .select({
        agentId: agentProfiles.agentId,
        revision: agentProfiles.revision,
        enrollmentId: agentProfiles.enrollmentId,
      })
      .from(agentProfiles)
      .where(inArray(agentProfiles.agentId, [...requestedAgentIds]))
      .for('update');
    if (profiles.length === 0) return { ...empty, profiles };
    const agentIds = profiles.map((profile) => profile.agentId);
    const found = new Set(agentIds);

    const agentBindings = await transaction
      .select({
        id: providerAgentBindings.id,
        provider: providerAgentBindings.provider,
        runtimeInstanceId: providerAgentBindings.runtimeInstanceId,
        nativeAgentId: providerAgentBindings.nativeAgentId,
      })
      .from(providerAgentBindings)
      .where(inArray(providerAgentBindings.agentId, agentIds));

    const linkedEnrollmentIds = profiles
      .map((profile) => profile.enrollmentId)
      .filter((id): id is string => id !== null);
    const linkedEnrollments =
      linkedEnrollmentIds.length === 0
        ? []
        : await transaction
            .select({
              provider: agentEnrollments.provider,
              runtimeInstanceId: agentEnrollments.runtimeInstanceId,
              nativeAgentId: agentEnrollments.nativeAgentId,
            })
            .from(agentEnrollments)
            .where(inArray(agentEnrollments.id, linkedEnrollmentIds));

    const identities = uniqueRuntimeIdentities([
      ...agentBindings,
      ...linkedEnrollments.filter(
        (row): row is RuntimeIdentity =>
          row.provider !== null &&
          row.runtimeInstanceId !== null &&
          row.nativeAgentId !== null,
      ),
    ]);
    const identityMatch = (
      table: typeof providerAgentBindings | typeof agentEnrollments,
    ) =>
      or(
        ...identities.map((identity) =>
          and(
            eq(table.provider, identity.provider),
            eq(table.runtimeInstanceId, identity.runtimeInstanceId),
            eq(table.nativeAgentId, identity.nativeAgentId),
          ),
        ),
      );

    // 同一运行时身份下尚未认领（agent_id 为空）的残留绑定，一并清掉以便重新配对。
    const orphanBindings =
      identities.length === 0
        ? []
        : await transaction
            .select({ id: providerAgentBindings.id })
            .from(providerAgentBindings)
            .where(
              and(isNull(providerAgentBindings.agentId), identityMatch(providerAgentBindings)),
            );
    const bindingIds = [
      ...agentBindings.map((binding) => binding.id),
      ...orphanBindings.map((binding) => binding.id),
    ];

    await transaction
      .delete(agentActionCommands)
      .where(inArray(agentActionCommands.agentId, agentIds));
    await transaction
      .delete(agentEventCursors)
      .where(inArray(agentEventCursors.agentId, agentIds));
    await transaction
      .delete(agentLatestStates)
      .where(inArray(agentLatestStates.agentId, agentIds));
    await transaction
      .delete(agentEventLog)
      .where(inArray(agentEventLog.agentId, agentIds));
    const removedCredentials =
      bindingIds.length === 0
        ? []
        : await transaction
            .delete(runtimeCredentials)
            .where(inArray(runtimeCredentials.bindingId, bindingIds))
            .returning({ id: runtimeCredentials.id });
    const removedBindings =
      bindingIds.length === 0
        ? []
        : await transaction
            .delete(providerAgentBindings)
            .where(inArray(providerAgentBindings.id, bindingIds))
            .returning({ id: providerAgentBindings.id });
    await transaction
      .delete(eventOutbox)
      .where(inArray(eventOutbox.aggregateId, agentIds));
    await transaction
      .delete(agentProfiles)
      .where(inArray(agentProfiles.agentId, agentIds));

    const enrollmentConditions = [
      ...(linkedEnrollmentIds.length > 0
        ? [inArray(agentEnrollments.id, linkedEnrollmentIds)]
        : []),
      ...(identities.length > 0
        ? [
            and(
              inArray(agentEnrollments.status, [...UNFINISHED_ENROLLMENT_STATUSES]),
              identityMatch(agentEnrollments),
            ),
          ]
        : []),
    ];
    const removedEnrollments =
      enrollmentConditions.length === 0
        ? []
        : await transaction
            .delete(agentEnrollments)
            .where(or(...enrollmentConditions))
            .returning({ id: agentEnrollments.id });

    await transaction.insert(eventOutbox).values(
      profiles.map((profile) => ({
        topic: OUTBOX_AGENT_REGISTRY,
        aggregateId: profile.agentId,
        payload: {
          type: 'agent.profile.removed',
          agentId: profile.agentId,
          revision: profile.revision + 1,
          observedAt: now.toISOString(),
        },
      })),
    );

    return {
      profiles,
      removedAgentIds: agentIds,
      missingAgentIds: requestedAgentIds.filter((id) => !found.has(id)),
      removedBindings: removedBindings.length,
      removedCredentials: removedCredentials.length,
      removedEnrollments: removedEnrollments.length,
    };
  });

  if (result.removedAgentIds.length > 0) {
    await dispatchPendingOutbox();
    await database
      .delete(eventOutbox)
      .where(
        and(
          inArray(eventOutbox.aggregateId, result.removedAgentIds),
          isNotNull(eventOutbox.publishedAt),
        ),
      );
  }
  const { profiles: _profiles, ...summary } = result;
  return summary;
}
