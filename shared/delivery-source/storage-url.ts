/** Storage download URLs use gateway paths, independent of application routes. */
export function deliveryStorageUrl(value: string, origin: string): string {
  const url = new URL(value, origin);
  // Earlier uploads added the app route in front of the storage gateway.
  url.pathname = url.pathname.replace(
    /^\/app\/(app_[^/]+)\/(spark\/(?:app|p)\/\1\/runtime\/api\/v1\/storage\/object\/)/,
    '/$2',
  );
  return url.toString();
}
