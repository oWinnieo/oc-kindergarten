import 'server-only';

import { eq } from 'drizzle-orm';

import { getDatabaseClient } from './db/client';
import { classroomSettings } from './db/schema';
import {
  type ClassroomSkinPreference,
  DEFAULT_SKIN_PREFERENCE,
  sanitizeSkinPreference,
} from './classroom-skins';

const SKIN_SETTING_KEY = 'skin';

/** 全站教室节日皮肤：所有访客看到同一个，没设置过时为「自动（按节日）」。 */
export async function getClassroomSkinPreference(): Promise<ClassroomSkinPreference> {
  const { database } = getDatabaseClient();
  const [row] = await database
    .select({ value: classroomSettings.value })
    .from(classroomSettings)
    .where(eq(classroomSettings.key, SKIN_SETTING_KEY))
    .limit(1);
  return row ? sanitizeSkinPreference(row.value) : DEFAULT_SKIN_PREFERENCE;
}

/** 只给管理员接口调用：保存全站教室节日皮肤。 */
export async function setClassroomSkinPreference(
  preference: ClassroomSkinPreference,
): Promise<ClassroomSkinPreference> {
  const clean = sanitizeSkinPreference(preference);
  const { database } = getDatabaseClient();
  await database
    .insert(classroomSettings)
    .values({ key: SKIN_SETTING_KEY, value: clean })
    .onConflictDoUpdate({
      target: classroomSettings.key,
      set: { value: clean, updatedAt: new Date() },
    });
  return clean;
}
