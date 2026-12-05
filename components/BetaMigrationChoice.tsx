'use client';

import {
  BETA_MIGRATION_AGENT_ITEMS,
  BETA_MIGRATION_EXCLUDED_ITEMS,
  BETA_MIGRATION_PROFILE_ITEMS,
  type BetaMigrationScope,
} from '@/lib/beta-participation-contract';

export type BetaMigrationChoiceValue = 'none' | BetaMigrationScope;

export function betaMigrationChoiceValue(
  migrationEligible: boolean,
  migrationScope: BetaMigrationScope,
): BetaMigrationChoiceValue {
  return migrationEligible ? migrationScope : 'none';
}

export function betaMigrationChoiceInput(value: BetaMigrationChoiceValue) {
  return value === 'none'
    ? { migrationEligible: false, migrationScope: 'profile' as const }
    : { migrationEligible: true, migrationScope: value };
}

const OPTIONS: ReadonlyArray<{
  value: BetaMigrationChoiceValue;
  title: string;
  description: string;
}> = [
  {
    value: 'agents',
    title: '迁移主人资料和宝宝（推荐）',
    description: '正式上线后宝宝还在，名字、造型和成长瞬间都保留，用「回园消息」重新连接一次就能回到教室。',
  },
  {
    value: 'profile',
    title: '只迁移主人资料',
    description: '宝宝不迁移，正式上线后需要重新入园。',
  },
  {
    value: 'none',
    title: '不迁移',
    description: '仍可正常参加内测；正式上线后从零开始。',
  },
];

interface BetaMigrationChoiceProps {
  value: BetaMigrationChoiceValue;
  onChange: (value: BetaMigrationChoiceValue) => void;
  /** 之前按旧版说明同意过（只覆盖主人资料） */
  legacyConsent?: boolean;
  disabled?: boolean;
  name?: string;
}

/**
 * 内测资料迁移选择：入园页和「我的宝宝团」共用。
 * 选项下方逐条列出会迁移、不会迁移的内容，主人确认的就是这份清单。
 */
export default function BetaMigrationChoice({
  value,
  onChange,
  legacyConsent = false,
  disabled = false,
  name = 'beta-migration-choice',
}: BetaMigrationChoiceProps) {
  const migrated =
    value === 'agents'
      ? [...BETA_MIGRATION_PROFILE_ITEMS, ...BETA_MIGRATION_AGENT_ITEMS]
      : value === 'profile'
        ? [...BETA_MIGRATION_PROFILE_ITEMS]
        : [];
  const excluded =
    value === 'profile'
      ? [...BETA_MIGRATION_AGENT_ITEMS.map((item) => `${item}（选「迁移主人资料和宝宝」才会带上）`), ...BETA_MIGRATION_EXCLUDED_ITEMS]
      : [...BETA_MIGRATION_EXCLUDED_ITEMS];

  return (
    <div className="betaMigrationChoice">
      <p className="betaMigrationIntro">
        内测结束、正式环境上线时，老师会把同意迁移的主人资料带过去。登录仍用同一个账号；正式环境的数据库和内测环境是分开的，不选迁移的内容不会被带走。
      </p>
      {legacyConsent ? (
        <p className="betaMigrationLegacy" role="note">
          你之前同意的是旧版说明，只会迁移主人资料。想把宝宝也带走，请在下面选「迁移主人资料和宝宝」并保存。
        </p>
      ) : null}
      <div className="betaMigrationOptions" role="radiogroup" aria-label="内测资料迁移选择">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`betaMigrationOption${value === option.value ? ' isSelected' : ''}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
            />
            <span>
              <strong>{option.title}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </div>
      <div className="betaMigrationLists">
        {migrated.length ? (
          <div className="betaMigrationList isIncluded">
            <strong>✅ 会迁移</strong>
            <ul>
              {migrated.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="betaMigrationList isExcluded">
          <strong>🚫 不会迁移</strong>
          <ul>
            {value === 'none' ? <li>所有内测数据都留在内测环境</li> : null}
            {excluded.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
      <small className="betaMigrationFootnote">上线前随时可以回来修改选择。</small>
    </div>
  );
}
