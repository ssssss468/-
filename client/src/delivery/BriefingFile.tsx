import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
/** 历史工单仅存文件名，保持纯文本展示。 */
export function briefingFile(name?: string | null, url?: string | null) {
  if (!name || !url || !/^https?:\/\//i.test(url)) return name;
  return <UniversalLink className="break-all text-primary underline" to={url} target="_blank" rel="noopener noreferrer">{name}</UniversalLink>;
}
