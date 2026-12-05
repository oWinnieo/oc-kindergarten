import { eq, sql } from 'drizzle-orm';

import { getDatabaseClient } from './db/client';
import { betaParticipants } from './db/schema';

import {
  ACCEPTED_BETA_MIGRATION_NOTICE_VERSIONS,
  BETA_MIGRATION_NOTICE_VERSION,
  betaAcknowledgementTimestamp,
  LEGACY_BETA_MIGRATION_NOTICE_VERSION,
  type BetaParticipationInput,
  type BetaParticipationView,
} from './beta-participation-contract';

export * from './beta-participation-contract';

export function currentBetaCohort(
  environment: Record<string, string | undefined> = process.env,
): string {
  const cohort = environment.BETA_COHORT?.trim() ?? '';
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(cohort)) {
    throw new Error('BETA_COHORT 未配置或格式无效');
  }
  return cohort;
}

type BetaParticipationRow = typeof betaParticipants.$inferSelect;

export function betaParticipationRowToView(
  row: BetaParticipationRow,
): BetaParticipationView {
  const legacyConsent = row.noticeVersion === LEGACY_BETA_MIGRATION_NOTICE_VERSION;
  return {
    cohort: row.cohort,
    migrationEligible: row.migrationEligible,
    migrationScope:
      !legacyConsent && row.migrationEligible && row.migrationScope === 'agents'
        ? 'agents'
        : 'profile',
    noticeVersion: row.noticeVersion,
    ...(row.acknowledgedAt
      ? { acknowledgedAt: row.acknowledgedAt.toISOString() }
      : {}),
    legacyConsent: legacyConsent && row.migrationEligible,
  };
}

export async function getBetaParticipation(
  parentUserId: string,
): Promise<BetaParticipationView> {
  const cohort = currentBetaCohort();
  const { database } = getDatabaseClient();
  const rows = await database
    .select()
    .from(betaParticipants)
    .where(eq(betaParticipants.parentUserId, parentUserId))
    .limit(1);
  const row = rows[0];
  if (
    row &&
    (ACCEPTED_BETA_MIGRATION_NOTICE_VERSIONS as readonly string[]).includes(row.noticeVersion)
  ) {
    return betaParticipationRowToView(row);
  }
  return {
    cohort,
    migrationEligible: false,
    migrationScope: 'profile',
    noticeVersion: BETA_MIGRATION_NOTICE_VERSION,
    legacyConsent: false,
  };
}

/**
 * 写入内测迁移选择的 insert 值与 upsert 更新值（入园页和宝宝团页共用）。
 * 确认时间：同一版本、同一范围下保留首次确认时间；换了版本或范围（例如从只迁资料改为连宝宝一起）
 * 视为一次新的同意，记录本次时间。
 */
export function betaParticipationUpsert(
  parentUserId: string,
  input: BetaParticipationInput,
  now: Date,
) {
  const cohort = currentBetaCohort();
  const acknowledgementTimestamp = betaAcknowledgementTimestamp(now);
  return {
    values: {
      parentUserId,
      cohort,
      migrationEligible: input.migrationEligible,
      migrationScope: input.migrationScope,
      noticeVersion: BETA_MIGRATION_NOTICE_VERSION,
      acknowledgedAt: input.migrationEligible ? now : null,
      updatedAt: now,
    },
    set: {
      cohort,
      migrationEligible: input.migrationEligible,
      migrationScope: input.migrationScope,
      noticeVersion: BETA_MIGRATION_NOTICE_VERSION,
      acknowledgedAt: input.migrationEligible
        ? sql`CASE
            WHEN ${betaParticipants.noticeVersion} = ${BETA_MIGRATION_NOTICE_VERSION}
              AND ${betaParticipants.migrationEligible}
              AND ${betaParticipants.migrationScope} = ${input.migrationScope}
              THEN COALESCE(${betaParticipants.acknowledgedAt}, ${acknowledgementTimestamp})
            ELSE ${acknowledgementTimestamp}
          END`
        : sql`NULL`,
      updatedAt: now,
    },
  };
}

export async function updateBetaParticipation(
  parentUserId: string,
  input: BetaParticipationInput,
): Promise<BetaParticipationView> {
  const upsert = betaParticipationUpsert(parentUserId, input, new Date());
  const { database } = getDatabaseClient();
  const rows = await database
    .insert(betaParticipants)
    .values(upsert.values)
    .onConflictDoUpdate({ target: betaParticipants.parentUserId, set: upsert.set })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('内测迁移选择写入后未返回记录');
  return betaParticipationRowToView(row);
}
