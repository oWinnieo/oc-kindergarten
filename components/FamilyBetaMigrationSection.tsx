'use client';

import { useEffect, useState } from 'react';

import { notifyError, notifySuccess } from '@/components/ActionToast';
import BetaMigrationChoice, {
  betaMigrationChoiceInput,
  betaMigrationChoiceValue,
  type BetaMigrationChoiceValue,
} from '@/components/BetaMigrationChoice';
import type { BetaParticipationView } from '@/lib/beta-participation-contract';

type Loaded = Pick<BetaParticipationView, 'migrationEligible' | 'migrationScope' | 'legacyConsent'>;

/** 「我的宝宝团」里的内测资料迁移选择：自己读取、自己保存，不影响页面其他状态。 */
export default function FamilyBetaMigrationSection() {
  const [saved, setSaved] = useState<BetaMigrationChoiceValue | null>(null);
  const [choice, setChoice] = useState<BetaMigrationChoiceValue>('none');
  const [legacyConsent, setLegacyConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  const apply = (beta: Loaded) => {
    const value = betaMigrationChoiceValue(beta.migrationEligible, beta.migrationScope);
    setSaved(value);
    setChoice(value);
    setLegacyConsent(beta.legacyConsent);
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/me', { cache: 'no-store' })
      .then(async (response) => {
        const body = (await response.json()) as { betaParticipation?: Loaded; error?: string };
        if (!response.ok || !body.betaParticipation) {
          throw new Error(body.error || '无法读取内测迁移选择');
        }
        if (!cancelled) apply(body.betaParticipation);
      })
      .catch((error) => {
        if (!cancelled) notifyError(error, '无法读取内测迁移选择');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const response = await fetch('/api/me/beta-participation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(betaMigrationChoiceInput(choice)),
      });
      const body = (await response.json()) as { betaParticipation?: Loaded; error?: string };
      if (!response.ok || !body.betaParticipation) {
        throw new Error(body.error || '保存失败');
      }
      apply(body.betaParticipation);
      notifySuccess(
        choice === 'agents'
          ? '已保存：正式上线时会迁移你的主人资料和宝宝。'
          : choice === 'profile'
            ? '已保存：正式上线时只迁移你的主人资料。'
            : '已保存：不迁移到正式环境。',
      );
    } catch (error) {
      notifyError(error, '保存内测迁移选择失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="familySection familyBetaMigrationSection"
      id="beta-migration"
      aria-labelledby="beta-migration-title"
    >
      <div className="familySectionHeading">
        <div>
          <p className="eyebrow">Beta migration</p>
          <h2 id="beta-migration-title">内测资料迁移</h2>
        </div>
      </div>
      {saved === null ? (
        <p>正在读取你的选择…</p>
      ) : (
        <>
          <BetaMigrationChoice
            value={choice}
            onChange={setChoice}
            legacyConsent={legacyConsent}
            disabled={saving}
            name="family-beta-migration"
          />
          <div className="familyParentEditActions">
            <button
              className="parentPrimaryAction"
              type="button"
              disabled={saving || (choice === saved && !legacyConsent)}
              onClick={() => void save()}
            >
              {saving ? '保存中…' : '保存迁移选择'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
