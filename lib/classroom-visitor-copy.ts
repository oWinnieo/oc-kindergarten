/** 教室访客漫游按钮文案：未登录时强调「游客参观」，登录后保持原有说法。 */
export const GUEST_TOUR_LABEL = '🎒 游客宝宝来参观 (WASD)';
export const GUEST_TOUR_TITLE =
  '不用登录，教室门口会出现一个只有你看得到的游客宝宝，带它走走看看；登录后才能操控自己的宝宝';
export const SIGNED_IN_ROAM_LABEL = '逛一逛教室 (WASD)';
export const GUEST_TOUR_HINT_PREFIX = '🎒 你是游客宝宝（只有你看得到） · ';
export const GUEST_TOUR_HINT_SUFFIX = ' · 登录后可以操控自己的宝宝';

export function visitorRoamLabel(signedIn: boolean): string {
  return signedIn ? SIGNED_IN_ROAM_LABEL : GUEST_TOUR_LABEL;
}

export function visitorRoamTitle(signedIn: boolean): string | undefined {
  return signedIn ? undefined : GUEST_TOUR_TITLE;
}
