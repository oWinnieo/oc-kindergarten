// 内测资料迁移选择：前后端共用的版本号、范围、清单与输入校验（不依赖数据库）。

/** 2026-08 首版告知：只覆盖主人基础资料。已同意的记录继续有效，但只迁移基础资料。 */
export const LEGACY_BETA_MIGRATION_NOTICE_VERSION = '2026-08-02-v1';
/** 2026-12 新版告知：主人可以选择只迁移基础资料，或连同宝宝和成长资料一起迁移。 */
export const BETA_MIGRATION_NOTICE_VERSION = '2026-12-05-v2';
export const ACCEPTED_BETA_MIGRATION_NOTICE_VERSIONS = [
  LEGACY_BETA_MIGRATION_NOTICE_VERSION,
  BETA_MIGRATION_NOTICE_VERSION,
] as const;

export const BETA_MIGRATION_SCOPES = ['profile', 'agents'] as const;
export type BetaMigrationScope = (typeof BETA_MIGRATION_SCOPES)[number];

/** 同意迁移时会带到正式环境的内容（入园页和宝宝团页共用这份清单）。 */
export const BETA_MIGRATION_PROFILE_ITEMS = [
  '主人资料：展示名、头像、时区、语言（登录仍用同一个 Casdoor 账号）',
] as const;
export const BETA_MIGRATION_AGENT_ITEMS = [
  '宝宝资料：名字、造型、配色、角色/职责、性格简介、能力标签',
  '宝宝的分享设置',
  '成长瞬间：草稿、已发布和已下架的都带上，分享链接保持不变',
] as const;
/** 无论怎么选都不会迁移的内容。 */
export const BETA_MIGRATION_EXCLUDED_ITEMS = [
  '连接密钥、配对码等登录凭证：正式环境会重新签发，需要用「回园消息」重新连接一次',
  '活动记录、状态历史和对话气泡：正式环境从零开始记录',
  '暂停中、已归档或还没确认入园的宝宝',
  '「告诉老师」的反馈记录',
] as const;

export function betaAcknowledgementTimestamp(date: Date): string {
  return date.toISOString();
}

export interface BetaParticipationView {
  cohort: string;
  migrationEligible: boolean;
  /** 同意迁移的范围；不同意时固定为 profile */
  migrationScope: BetaMigrationScope;
  noticeVersion: string;
  acknowledgedAt?: string;
  /** 之前按旧版告知同意过：只覆盖基础资料，要带上宝宝需要按新版重新选择 */
  legacyConsent: boolean;
}

export interface BetaParticipationInput {
  migrationEligible: boolean;
  migrationScope: BetaMigrationScope;
}

export type BetaParticipationInputParseResult =
  | { ok: true; input: BetaParticipationInput }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseBetaParticipationInput(
  value: unknown,
): BetaParticipationInputParseResult {
  if (!isRecord(value)) {
    return { ok: false, error: '内测迁移选择必须是对象' };
  }
  const unknownField = Object.keys(value).find(
    (field) => field !== 'migrationEligible' && field !== 'migrationScope',
  );
  if (unknownField) {
    return { ok: false, error: `内测迁移选择不允许字段：${unknownField}` };
  }
  if (typeof value.migrationEligible !== 'boolean') {
    return { ok: false, error: 'migrationEligible 必须是布尔值' };
  }
  if (
    value.migrationScope !== undefined &&
    !BETA_MIGRATION_SCOPES.includes(value.migrationScope as BetaMigrationScope)
  ) {
    return { ok: false, error: 'migrationScope 只能是 profile 或 agents' };
  }
  const scope = (value.migrationScope as BetaMigrationScope | undefined) ?? 'profile';
  return {
    ok: true,
    input: {
      migrationEligible: value.migrationEligible,
      // 不同意迁移时范围没有意义，统一记为 profile
      migrationScope: value.migrationEligible ? scope : 'profile',
    },
  };
}
