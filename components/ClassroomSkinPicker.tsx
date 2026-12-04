'use client';

import { useEffect, useState } from 'react';

import {
  CLASSROOM_SKINS,
  type ClassroomSkinPreference,
  DEFAULT_SKIN_PREFERENCE,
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
}

/** Festive skin selector shared by the classroom nav and the family settings page. */
export default function ClassroomSkinPicker({
  className,
  showDescription = false,
}: ClassroomSkinPickerProps) {
  const [preference, setPreference] = useState<ClassroomSkinPreference>(DEFAULT_SKIN_PREFERENCE);

  useEffect(() => {
    setPreference(loadSkinPreference());
    return subscribeSkinPreference(setPreference);
  }, []);

  const activeSkin = getClassroomSkin(resolveClassroomSkin(preference, new Date()));
  const autoLabel = `自动（按节日 · 现在：${activeSkin.emoji} ${activeSkin.label}）`;

  return (
    <label className={`classroomSkinPicker${className ? ` ${className}` : ''}`}>
      <span aria-hidden="true">{activeSkin.emoji}</span>
      <span className="classroomSkinPickerLabel">教室皮肤</span>
      <select
        value={preference}
        aria-label="教室节日皮肤"
        onChange={(event) =>
          setPreference(saveSkinPreference(event.target.value as ClassroomSkinPreference))
        }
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
