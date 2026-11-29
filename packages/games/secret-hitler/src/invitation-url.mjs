export function roomInvitationUrl(code, origin) {
  const url = new URL("/play/secret-hitler", origin);
  url.searchParams.set("room", String(code).toUpperCase());
  return url.href;
}
