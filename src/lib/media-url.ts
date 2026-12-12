const VIDEO_FILE_ID = /^[A-Za-z0-9._/-]+$/;

export function storedVideoUrl(aparatId: string | null | undefined) {
  if (!aparatId?.startsWith("file-")) return "";
  const stored = aparatId.slice("file-".length);
  let objectPath = stored.startsWith("ceremony/")
    ? stored
    : `ceremony/${/\.(mp4|webm|mov|m4v|mkv)$/i.test(stored) ? stored : `${stored}.mp4`}`;
  objectPath = objectPath.replace(/^\/+/, "");
  const parts = objectPath.split("/");
  if (!VIDEO_FILE_ID.test(objectPath) || parts.some((part) => !part || part === "." || part === "..")) return "";
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  if (!base) return "";
  const encoded = parts.map((part) => encodeURIComponent(part)).join("/");
  return `${base}/storage/v1/object/public/videos/${encoded}`;
}
