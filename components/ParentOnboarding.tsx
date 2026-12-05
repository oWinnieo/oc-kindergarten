'use client';

import { FormEvent, useEffect, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import AgentEnrollmentPanel from './AgentEnrollmentPanel';
import CasdoorSignInButton from './CasdoorSignInButton';
import styles from './ParentOnboarding.module.css';
import {
  PARENT_LANGUAGE_OPTIONS,
  PARENT_TIMEZONE_OPTIONS,
  parentLanguageValue,
  parentTimezoneValue,
} from '@/lib/parent-profile-options';
import { notifyError, notifySuccess } from '@/components/ActionToast';
import BetaMigrationChoice, {
  betaMigrationChoiceInput,
  betaMigrationChoiceValue,
  type BetaMigrationChoiceValue,
} from '@/components/BetaMigrationChoice';
import type { BetaParticipationView } from '@/lib/beta-participation-contract';

interface ParentProfile {
  id: string;
  email?: string;
  displayName: string;
  avatarUrl?: string;
  timezone?: string;
  language?: string;
}

type BetaParticipation = Pick<
  BetaParticipationView,
  'migrationEligible' | 'migrationScope' | 'legacyConsent'
>;

type PageState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'ready'; parent: ParentProfile }
  | { kind: 'error'; message: string };

function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

const GUIDE_NAMES = { beginner: '新手指南', original: '原版指南' } as const;
type Guide = keyof typeof GUIDE_NAMES;

export default function ParentOnboarding({ initialGuide }: { initialGuide: Guide }) {
  const [guide, setGuide] = useState(initialGuide);
  const beginner = guide === 'beginner';

  const focusGuide = (next: Guide) => {
    setGuide(next);
    document.getElementById('parent-guide-' + next)?.focus();
  };

  const handleGuideKey = (event: KeyboardEvent, current: Guide) => {
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      focusGuide(event.key === 'Home' ? 'beginner' : 'original');
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      focusGuide(current === 'beginner' ? 'original' : 'beginner');
    }
  };
  const [pageState, setPageState] = useState<PageState>({ kind: 'loading' });
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [timezone, setTimezone] = useState('');
  const [language, setLanguage] = useState('');
  const [migrationChoice, setMigrationChoice] =
    useState<BetaMigrationChoiceValue>('none');
  const [legacyConsent, setLegacyConsent] = useState(false);
  const applyBetaParticipation = (beta?: BetaParticipation) => {
    setMigrationChoice(
      beta
        ? betaMigrationChoiceValue(beta.migrationEligible, beta.migrationScope)
        : 'none',
    );
    setLegacyConsent(beta?.legacyConsent ?? false);
  };
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const loadProfile = async () => {
    setPageState({ kind: 'loading' });
    try {
      const response = await fetch('/api/me', { cache: 'no-store' });
      if (response.status === 401) {
        setPageState({ kind: 'signed-out' });
        return;
      }
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        parent?: ParentProfile;
        betaParticipation?: BetaParticipation;
      };
      if (!response.ok || !body.parent) {
        throw new Error(body.error || '无法读取主人资料');
      }
      setPageState({ kind: 'ready', parent: body.parent });
      setDisplayName(body.parent.displayName);
      setAvatarUrl(body.parent.avatarUrl ?? '');
      setTimezone(
        parentTimezoneValue(body.parent.timezone ?? browserTimezone()),
      );
      setLanguage(
        parentLanguageValue(body.parent.language ?? navigator.language) || 'zh-CN',
      );
      applyBetaParticipation(body.betaParticipation);
    } catch (error) {
      setPageState({
        kind: 'error',
        message: notifyError(error, '无法读取主人资料'),
      });
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      const response = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: {
            displayName,
            avatarUrl: avatarUrl || null,
            timezone: timezone || null,
            language: language || null,
          },
          betaParticipation: betaMigrationChoiceInput(migrationChoice),
        }),
      });
      const body = (await response.json()) as {
        error?: string;
        parent?: ParentProfile;
        betaParticipation?: BetaParticipation;
      };
      if (!response.ok || !body.parent) {
        throw new Error(body.error || '保存失败');
      }
      setPageState({ kind: 'ready', parent: body.parent });
      applyBetaParticipation(body.betaParticipation);
      const savedMessage =
        migrationChoice === 'agents'
          ? '主人资料已保存。正式上线时会迁移你的主人资料和宝宝。'
          : migrationChoice === 'profile'
            ? '主人资料已保存。正式上线时只迁移你的主人资料。'
            : '主人资料已保存。当前不会迁移到正式环境。';
      setNotice(savedMessage);
      notifySuccess(savedMessage);
    } catch (error) {
      setNotice(notifyError(error, '保存失败'));
    } finally {
      setSaving(false);
    }
  };

  const layout = (content: ReactNode) => (
    <>
      <header className="parentOnboardingHeader">
        {beginner ? (
          <>
            <h1>带你的 AI 入园</h1>
            <p>跟着三个步骤，把你平时用的 AI 带进教室。</p>
          </>
        ) : (
          <>
            <p className="eyebrow">Community onboarding</p>
            <h1>主人先报到，Agent 再入园</h1>
            <p>
              这一页只建立主人身份和最小社区资料。AI Agent 的名称、能力、外观建议会在
              下一步单独读取，并且必须由你确认后才能公开。
            </p>
          </>
        )}
      </header>
      <div className={styles.chooser}>
        <div className={styles.tabs} role="tablist" aria-label="选择入园指南" aria-describedby="parent-guide-choice">
          {(Object.keys(GUIDE_NAMES) as Guide[]).map((option) => (
            <button
              key={option}
              id={"parent-guide-" + option}
              type="button"
              role="tab"
              aria-selected={guide === option}
              aria-controls="parent-guide-content"
              tabIndex={guide === option ? 0 : -1}
              onClick={() => setGuide(option)}
              onKeyDown={(event) => handleGuideKey(event, option)}
            >
              {GUIDE_NAMES[option]}
            </button>
          ))}
        </div>
        <p id="parent-guide-choice">任选一个指南完成接入即可。切换指南会保留本次入园进度。</p>
      </div>
      <div id="parent-guide-content" role="tabpanel" aria-labelledby={"parent-guide-" + guide}>
        {content}
      </div>
    </>
  );

  if (pageState.kind === 'loading') {
    return layout(<p className="parentStatus">正在确认登录状态…</p>);
  }

  if (pageState.kind === 'signed-out') {
    if (beginner) {
      return layout(
        <section className="parentCard">
          <h2>先登录，再带你的 AI 入园</h2>
          <ol className={styles.signInSteps}>
            <li>选你平时使用的 AI</li>
            <li>按页面提示把它连上</li>
            <li>给它起名字、选造型</li>
          </ol>
          <CasdoorSignInButton callbackUrl="/onboarding/parent" />
        </section>
      );
    }
    return layout(
      <section className="parentCard parentSignInCard">
        <div className="parentCardIcon" aria-hidden="true">🏡</div>
        <h2>先以主人身份登录</h2>
        <p>
          Casdoor 只负责确认你是谁。幼儿园会另外保存你的社区展示资料，以及你带来的
          AI Agent，不会保存你的 Casdoor 密码。
        </p>
        <CasdoorSignInButton callbackUrl="/onboarding/parent?guide=original" />
      </section>
    );
  }

  if (pageState.kind === 'error') {
    return layout(
      <section className="parentCard">
        <h2>暂时无法打开资料</h2>
        <p className="parentError">{pageState.message}</p>
        <button className="parentSecondaryAction" type="button" onClick={() => void loadProfile()}>
          重新尝试
        </button>
      </section>
    );
  }

  const profile = (
    <section className="parentCard">
      <div className="parentCardHeading">
        <div>
          <p className="eyebrow">Parent profile</p>
          <h2>确认你的主人资料</h2>
        </div>
        <div className="parentHeadingLinks">
          <a className="parentTextLink" href="/family">我的宝宝团</a>
          <a className="parentTextLink" href="/api/auth/signout?callbackUrl=%2F">
            退出登录
          </a>
        </div>
      </div>
      <p className="parentIntro">
        只填写社区需要的最少资料。邮箱来自 Casdoor，不能用来判断你拥有哪个 Agent。
      </p>
      <form className="parentForm" onSubmit={saveProfile}>
        <label>
          <span>社区展示名</span>
          <input
            required
            maxLength={48}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </label>
        <label>
          <span>邮箱（由 Casdoor 提供）</span>
          <input value={pageState.parent.email ?? '未提供'} disabled />
        </label>
        <label className="parentFullField">
          <span>头像 URL（可选）</span>
          <input
            type="url"
            maxLength={2048}
            placeholder="https://…"
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
          />
        </label>
        <label>
          <span>时区（可选）</span>
          <select
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            <option value="">请选择时区</option>
            {PARENT_TIMEZONE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>语言（可选）</span>
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="">请选择语言</option>
            {PARENT_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="parentBetaNotice parentFullField">
          <strong>内测资料迁移选择</strong>
          <BetaMigrationChoice
            value={migrationChoice}
            onChange={setMigrationChoice}
            legacyConsent={legacyConsent}
            disabled={saving}
            name="onboarding-beta-migration"
          />
        </div>
        <div className="parentFormActions parentFullField">
          <button className="parentPrimaryAction" type="submit" disabled={saving}>
            {saving ? '保存中…' : '保存主人资料'}
          </button>
          <a className="parentSecondaryAction" href="/">
            返回教室
          </a>
        </div>
        {notice ? (
          <p className={notice.includes('已保存') ? 'parentSuccess' : 'parentError'}>
            {notice}
          </p>
        ) : null}
      </form>
    </section>
  );

  return layout(
    <div className={beginner ? styles.stack + " " + styles.beginnerStack : styles.stack}>
      <div className={styles.profile}>
        {beginner ? (
          <details className={styles.profileDetails}>
            <summary>编辑我的资料（可选）</summary>
            {profile}
          </details>
        ) : profile}
      </div>
      <AgentEnrollmentPanel beginner={beginner} showOriginalGuide={() => focusGuide('original')} />
    </div>
  );
}
