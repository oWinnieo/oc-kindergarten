/** 教室访客漫游按钮文案：未登录时强调「游客参观」，登录后保持原有说法。 */
export const GUEST_TOUR_LABEL = '🎒 游客参观 (WASD)';
export const GUEST_TOUR_TITLE =
  '不用登录，以游客身份在教室里走走看看；只有登录后才能操控自己的宝宝';
export const SIGNED_IN_ROAM_LABEL = '逛一逛教室 (WASD)';
export const GUEST_TOUR_HINT_SUFFIX = ' · 登录后可以操控自己的宝宝';

export function visitorRoamLabel(signedIn: boolean): string {
  return signedIn ? SIGNED_IN_ROAM_LABEL : GUEST_TOUR_LABEL;
}

export function visitorRoamTitle(signedIn: boolean): string | undefined {
  return signedIn ? undefined : GUEST_TOUR_TITLE;
}
