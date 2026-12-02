import { timingSafeEqual } from 'node:crypto';
import { and, desc, eq, ne } from 'drizzle-orm';

import type { AgentEnrollmentStatus } from './agent-enrollment-contract';
import { getDatabaseClient } from './db/client';
import {
  agentEnrollments,
  providerAgentBindings,
  runtimeCredentials,
} from './db/schema';
import type { McpCallerContext } from './mcp-bridge-v1';
import { hashRuntimeCredentialToken } from './runtime-credential-contract';
import type {
  ProviderBindingStatus,
  RuntimeIdentity,
} from './provider-binding-contract';

export function runtimeCredentialScopeMatches(
  binding: RuntimeIdentity,
  credentialRuntimeInstanceId: string,
  scope: RuntimeIdentity,
): boolean {
  return (
    binding.provider === scope.provider &&
    binding.runtimeInstanceId === scope.runtimeInstanceId &&
    binding.nativeAgentId === scope.nativeAgentId &&
    credentialRuntimeInstanceId === scope.runtimeInstanceId
  );
}

function equalToken(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

export function authorizeAgentEventRequest(request: Request): boolean {
  const expected = process.env.OC_KINDERGARTEN_AGENT_EVENT_TOKEN?.trim();
  if (!expected) return false;
  const actual = bearerToken(request);
  return actual.length > 0 && equalToken(actual, expected);
}

function bearerToken(request: Request): string {
  const authorization = request.headers.get('authorization') ?? '';
  return authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length).trim()
    : '';
}

export async function authorizeRuntimeCredentialRequest(
  request: Request,
  scope: RuntimeIdentity,
): Promise<boolean> {
  if (authorizeAgentEventRequest(request)) return true;
  const tokenHash = hashRuntimeCredentialToken(bearerToken(request));
  if (!tokenHash) return false;
  const { database } = getDatabaseClient();
  const rows = await database
    .select({
      id: runtimeCredentials.id,
      credentialRuntimeInstanceId: runtimeCredentials.runtimeInstanceId,
      provider: providerAgentBindings.provider,
      bindingRuntimeInstanceId: providerAgentBindings.runtimeInstanceId,
      nativeAgentId: providerAgentBindings.nativeAgentId,
    })
    .from(runtimeCredentials)
    .innerJoin(
      providerAgentBindings,
      eq(runtimeCredentials.bindingId, providerAgentBindings.id),
    )
    .where(
      and(
        eq(runtimeCredentials.tokenHash, tokenHash),
        eq(runtimeCredentials.status, 'active'),
        ne(providerAgentBindings.status, 'revoked'),
        eq(providerAgentBindings.provider, scope.provider),
        eq(
          providerAgentBindings.runtimeInstanceId,
          scope.runtimeInstanceId,
        ),
        eq(providerAgentBindings.nativeAgentId, scope.nativeAgentId),
        eq(runtimeCredentials.runtimeInstanceId, scope.runtimeInstanceId),
      ),
    )
    .limit(1);
  const credential = rows[0];
  if (
    !credential ||
    !runtimeCredentialScopeMatches(
      {
        provider: credential.provider as RuntimeIdentity['provider'],
        runtimeInstanceId: credential.bindingRuntimeInstanceId,
        nativeAgentId: credential.nativeAgentId,
      },
      credential.credentialRuntimeInstanceId,
      scope,
    )
  ) {
    return false;
  }
  const now = new Date();
  await database
    .update(runtimeCredentials)
    .set({
      lastUsedAt: now,
      updatedAt: now,
    })
    .where(eq(runtimeCredentials.id, credential.id));
  return true;
}

export async function resolveMcpCredential(
  request: Request,
): Promise<McpCallerContext | null> {
  const tokenHash = hashRuntimeCredentialToken(bearerToken(request));
  if (!tokenHash) return null;
  const { database } = getDatabaseClient();
  const rows = await database
    .select({
      credentialId: runtimeCredentials.id,
      bindingId: providerAgentBindings.id,
      bindingStatus: providerAgentBindings.status,
      agentId: providerAgentBindings.agentId,
      runtimeInstanceId: providerAgentBindings.runtimeInstanceId,
      nativeAgentId: providerAgentBindings.nativeAgentId,
      credentialRuntimeInstanceId: runtimeCredentials.runtimeInstanceId,
    })
    .from(runtimeCredentials)
    .innerJoin(
      providerAgentBindings,
      eq(runtimeCredentials.bindingId, providerAgentBindings.id),
    )
    .where(
      and(
        eq(runtimeCredentials.tokenHash, tokenHash),
        eq(runtimeCredentials.status, 'active'),
        eq(providerAgentBindings.provider, 'mcp'),
        ne(providerAgentBindings.status, 'revoked'),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (
    !row ||
    row.credentialRuntimeInstanceId !== row.runtimeInstanceId
  ) {
    return null;
  }

  const enrollmentRows = await database
    .select({
      id: agentEnrollments.id,
      status: agentEnrollments.status,
    })
    .from(agentEnrollments)
    .where(
      and(
        eq(agentEnrollments.provider, 'mcp'),
        eq(agentEnrollments.runtimeInstanceId, row.runtimeInstanceId),
        eq(agentEnrollments.nativeAgentId, row.nativeAgentId),
      ),
    )
    .orderBy(desc(agentEnrollments.updatedAt))
    .limit(1);
  const enrollment = enrollmentRows[0];
  if (!enrollment || enrollment.status === 'archived') {
    return null;
  }

  const now = new Date();
  await Promise.all([
    database
      .update(runtimeCredentials)
      .set({
        lastUsedAt: now,
        updatedAt: now,
      })
      .where(eq(runtimeCredentials.id, row.credentialId)),
    database
      .update(providerAgentBindings)
      .set({
        lastSeenAt: now,
        updatedAt: now,
      })
      .where(eq(providerAgentBindings.id, row.bindingId)),
  ]);

  return {
    provider: 'mcp',
    runtimeInstanceId: row.runtimeInstanceId,
    nativeAgentId: row.nativeAgentId,
    enrollmentId: enrollment.id,
    enrollmentStatus: enrollment.status as AgentEnrollmentStatus,
    bindingStatus: row.bindingStatus as ProviderBindingStatus,
    ...(row.agentId === null ? {} : { agentId: row.agentId }),
  };
}
