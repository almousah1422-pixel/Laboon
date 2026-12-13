export function roomInvitationUrl(code, origin) {
  const url = new URL("/play/al-taghia", origin);
  url.searchParams.set("room", String(code).toUpperCase());
  return url.href;
}
