import type { CourseKind } from './learning-contract';

// 页面上共用的文案。
export const COURSE_KIND_BADGES: Record<CourseKind, string> = {
  foundation: '主人学',
  capability: '宝宝学本领',
};

export const SKILL_ORIGIN_LABELS: Record<string, string> = {
  official: '幼儿园自制',
  third_party: '来自 GitHub',
  community: '社区分享',
};

export const WELCOME_COURSE_SLUG = 'welcome';
