'use client';

import { useEffect, useState } from 'react';

import { notifyError, notifySuccess } from '@/components/ActionToast';
import {
  CLASSROOM_SKINS,
  type ClassroomSkinPreference,
  getClassroomSkin,
  loadSkinPreference,
  resolveClassroomSkin,
  saveSkinPreference,
  subscribeSkinPreference,
} from '@/lib/classroom-skins';

interface ClassroomSkinPickerProps {
  className?: string;
  /** Show the description of the active skin under the select */
  showDescription?: boolean;
  /** 已知的管理员状态（教室页自己维护）；不传则组件自己查询管理员会话 */
  isAdmin?: boolean;
  /** 非管理员时完全不显示（用在导航栏）；否则显示只读的当前皮肤 */
  hideWhenReadOnly?: boolean;
}

/**
 * 教室节日皮肤。全站统一，只有管理员能切换；
 * 其他人看到的是只读的当前皮肤，或者（导航栏里）什么都不显示。
 */
export default function ClassroomSkinPicker({
  className,
  showDescription = false,
  isAdmin,
  hideWhenReadOnly = false,
}: ClassroomSkinPickerProps) {
  const [preference, setPreference] = useState<ClassroomSkinPreference>(loadSkinPreference);
  const [sessionIsAdmin, setSessionIsAdmin] = useState(false);
  const [saving, setSaving] = useState(false);
  const canEdit = isAdmin ?? sessionIsAdmin;

  useEffect(() => {
    setPreference(loadSkinPreference());
    return subscribeSkinPreference(setPreference);
  }, []);

  useEffect(() => {
    if (isAdmin !== undefined) return;
    let cancelled = false;
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { isAdmin?: boolean } | null) => {
        if (!cancelled) setSessionIsAdmin(Boolean(payload?.isAdmin));
      })
      .catch(() => {
        if (!cancelled) setSessionIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const activeSkin = getClassroomSkin(resolveClassroomSkin(preference, new Date()));
  const autoLabel = `自动（按节日 · 现在：${activeSkin.emoji} ${activeSkin.label}）`;

  if (!canEdit) {
    if (hideWhenReadOnly) return null;
    return (
      <div className={`classroomSkinPicker${className ? ` ${className}` : ''}`}>
        <span aria-hidden="true">{activeSkin.emoji}</span>
        <span className="classroomSkinPickerLabel">
          教室皮肤：{activeSkin.label}（由老师统一设置）
        </span>
        {showDescription ? (
          <small className="classroomSkinPickerHint">{activeSkin.description}</small>
        ) : null}
      </div>
    );
  }

  return (
    <label className={`classroomSkinPicker${className ? ` ${className}` : ''}`}>
      <span aria-hidden="true">{activeSkin.emoji}</span>
      <span className="classroomSkinPickerLabel">教室皮肤（全站）</span>
      <select
        value={preference}
        disabled={saving}
        aria-label="教室节日皮肤（管理员，全站生效）"
        onChange={async (event) => {
          const next = event.target.value as ClassroomSkinPreference;
          setSaving(true);
          try {
            setPreference(await saveSkinPreference(next));
            notifySuccess('教室皮肤已切换，所有人的教室都会跟着变。');
          } catch (error) {
            notifyError(error, '切换教室皮肤失败');
          } finally {
            setSaving(false);
          }
        }}
      >
        <option value="auto">{preference === 'auto' ? autoLabel : '自动（按节日）'}</option>
        {CLASSROOM_SKINS.map((skin) => (
          <option key={skin.id} value={skin.id}>
            {skin.emoji} {skin.label}
          </option>
        ))}
      </select>
      {showDescription ? (
        <small className="classroomSkinPickerHint">{activeSkin.description}</small>
      ) : null}
    </label>
  );
}
