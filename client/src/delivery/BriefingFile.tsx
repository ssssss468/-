/** 历史工单仅存文件名，保持纯文本展示。 */
export function briefingFile(name?: string | null, url?: string | null) {
  if (!name || !url || !/^https?:\/\//i.test(url)) return name;
  return <a className="break-all text-primary underline" href={url} target="_blank" rel="noopener noreferrer">{name}</a>;
}
