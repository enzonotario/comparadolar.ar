/** Converts a base64url VAPID key into the BufferSource PushManager expects. */
export function urlBase64ToUint8Array(
  base64Url: string,
): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

/** True when an existing subscription was created with a different VAPID key. */
export function hasDifferentServerKey(
  current: ArrayBuffer | null | undefined,
  expected: Uint8Array,
): boolean {
  if (!current) return false;
  const bytes = new Uint8Array(current);
  if (bytes.length !== expected.length) return true;
  return bytes.some((byte, index) => byte !== expected[index]);
}
