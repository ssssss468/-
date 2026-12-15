import { createHash } from 'node:crypto';
import { strFromU8, unzipSync } from 'fflate';
import type { BudgetChecklistResult, BudgetItem } from '@shared/delivery-source/construction-budget-checklist';

import { parseStringPromise } from 'xml2js';

const columns: Record<string, number> = { A: 0, C: 2, I: 8, AD: 29, BI: 60, BJ: 61, BK: 62, BL: 63, BM: 64 };

export const budgetSheetName = /^勘[场察]预算表$/;
export const invalidBudget = '未识别勘场预算表，请核对施工清单链接和表头';
type Merge = { first: number; last: number };
type XmlText = string | { _: string };
type RichText = { t?: XmlText[]; r?: RichText[] };
type Cell = { $: { r: string; t?: string }; v?: string[]; is?: RichText[]; f?: unknown[] };

function textValue(node?: RichText): string {
  const text = node?.t?.[0];
  if (text != null) return typeof text === 'string' ? text : text._;
  return node?.r?.map(textValue).join('') ?? '';
}

function cellText(value: unknown): string {
  if (Array.isArray(value)) return value.map(cellText).join('').trim();
  if (value && typeof value === 'object' && 'text' in value) return cellText(value.text);
  return String(value ?? '').trim();
}

export function parseBudgetGrid(rows: unknown[][], merges: Merge[], source: string): BudgetChecklistResult {
  const header = rows.findIndex(row => cellText(row?.[2]) === '名称' && cellText(row?.[29]) === '合计');
  if (header < 1 || cellText(rows[header - 1]?.[8]) !== '勘察预算数量' ||
      cellText(rows[header - 1]?.[62]) !== '安装验收是否拍照') {
    return { items: [], error: invalidBudget };
  }
  // The user-provided 2026 workbook has an unnamed BM column with real
  // requirements in detail rows (including vertically merged cells).
  const hasPhotoRequirements = cellText(rows[header]?.[64]) === '拍照要求' ||
    rows.slice(header + 1).some(row => /^\d+$/.test(cellText(row?.[0])) &&
      Boolean(cellText(row?.[2])) && Boolean(cellText(row?.[64])) &&
      !cellText(row?.[64]).startsWith('#'));
  if (!hasPhotoRequirements) {
    return { items: [], error: '施工清单缺少拍照要求列，请提供已确认的项目安装预算清单' };
  }
  const items: BudgetItem[] = [];
  let error: string | undefined;
  let hasDetails = false;
  for (let index = header + 1; index < rows.length; index++) {
    const row = rows[index];
    if (!row) continue;
    if (cellText(row[0]) === '序号' && cellText(row[2]) === '名称') continue;
    if (cellText(row[0]) === '序号') break;
    const name = cellText(row[2]);
    const total = cellText(row[29]);
    if (/^(小计|合计|总计)$/.test(name)) continue;
    if (!/^\d+$/.test(cellText(row[0]))) {
      if (name && Number(total) > 0) error ??= '预算清单第 ' + (index + 1) + ' 行缺少明细序号';
      continue;
    }
    if (name) hasDetails = true;
    if (!total) continue;
    const quantity = Number(total.replace(/^(\d{1,3}(?:,\d{3})+)(\.\d+)?$/, value => value.replaceAll(',', '')));
    if (!Number.isFinite(quantity) || quantity < 0 || (quantity > 0 && !name)) {
      error ??= '预算清单第 ' + (index + 1) + ' 行名称或合计异常，请检查并重新计算';
      continue;
    }
    if (!quantity) continue;
    const merged = merges.find(range => range.first <= index && index <= range.last);
    const photo = cellText(rows[merged?.first ?? index]?.[64]);
    const flags = [row[60], row[61], row[62]].map(cellText);
    const flagged = flags.includes('是');
    if (flags.some(flag => flag.startsWith('#')) || (!photo && flagged) || photo.startsWith('#') || (photo === '公司发货无需拍照' && cellText(row[63]) !== '是')) {
      error ??= name + '（第 ' + (index + 1) + ' 行）的拍照要求待核实';
    }
    const identity = createHash('sha256').update(JSON.stringify([source, index, cellText(row[0]), name, quantity, photo])).digest('hex');
    items.push({ key: 'budget:' + identity, row: index + 1, name, quantity, photo });
  }
  return { items, error: hasDetails ? error : invalidBudget };
}

export async function readBudgetWorkbook(bytes: Uint8Array, source: string): Promise<BudgetChecklistResult> {
  function extract(names: string[]) {
    let size = 0;
    return unzipSync(bytes, {
      filter(entry) {
        if (!names.includes(entry.name)) return false;
        size += entry.originalSize;
        if (size > 16 * 1024 * 1024) throw new Error(invalidBudget);
        return true;
      },
    });
  }
  const meta = extract(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml']);
  const { workbook } = await parseStringPromise(strFromU8(meta['xl/workbook.xml']));
  const sheet = workbook.sheets[0].sheet.find((item: { $: { name: string } }) => budgetSheetName.test(item.$.name.trim()));
  if (!sheet) return { items: [], error: invalidBudget };
  const { Relationships } = await parseStringPromise(strFromU8(meta['xl/_rels/workbook.xml.rels']));
  const relation = Relationships.Relationship.find((item: { $: { Id: string } }) => item.$.Id === sheet.$['r:id']);
  const path = 'xl/' + relation.$.Target.replace(/^\/?xl\//, '');
  const shared = meta['xl/sharedStrings.xml'];
  const strings = shared ? (await parseStringPromise(strFromU8(shared))).sst.si.map(textValue) : [];
  const { worksheet } = await parseStringPromise(strFromU8(extract([path])[path]));
  const rows: unknown[][] = [];
  for (const record of worksheet.sheetData[0].row) {
    const index = Number(record.$.r) - 1;
    if (index < 0 || index >= 10000) throw new Error(invalidBudget);
    const row: unknown[] = [];
    for (const cell of (record.c ?? []) as Cell[]) {
      const column = cell.$.r.replace(/\d+$/, '');
      const position = columns[column];
      if (position == null) continue;
      const raw = cell.v?.[0];
      const value = cell.$.t === 's' ? strings[Number(raw)] : cell.$.t === 'inlineStr' ? textValue(cell.is?.[0]) : raw;
      row[position] = cell.f && !value ? '#未计算' : value;
    }
    rows[index] = row;
  }
  const merges: Merge[] = [];
  for (const cell of worksheet.mergeCells?.[0]?.mergeCell ?? []) {
    const match = /^BM(\d+):BM(\d+)$/.exec(cell.$.ref);
    if (match) merges.push({ first: Number(match[1]) - 1, last: Number(match[2]) - 1 });
  }
  return parseBudgetGrid(rows, merges, source);
}
