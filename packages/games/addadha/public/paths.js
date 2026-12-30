export const gameBase = '/__addadha';
export const gameApi = `${gameBase}/api`;
export const adminApi = `${gameBase}/admin/api`;

export function gameAsset(path) {
  return path.startsWith('/assets/') ? gameBase + path : path;
}
