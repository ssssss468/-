import { Injectable } from '@nestjs/common';
import { callLarkFile, callLarkJson, LarkOpenApiException } from '../../common/lark-openapi';
import type { BudgetChecklistResult } from '@shared/delivery-source/construction-budget-checklist';
import { budgetSheetName, invalidBudget, parseBudgetGrid, readBudgetWorkbook } from './construction-budget-workbook';

@Injectable()
export class ConstructionBudgetService {
  async parse(url: string): Promise<BudgetChecklistResult> {
    if (!url) return { items: [], error: '本工单尚未保存施工清单链接' };
    try {
      const link = new URL(url);
      const match = /^\/(file|sheets)\/([a-zA-Z0-9]+)\/?$/.exec(link.pathname);
      if (!match || !/(^|\.)feishu\.cn$/.test(link.hostname)) return { items: [], error: invalidBudget };
      const [, kind, token] = match;
      if (kind === 'sheets') return await this.readSheet(token);
      return await callLarkFile({ operation: 'drive.file.download' },
        client => client.drive.file.download({ path: { file_token: token } }),
        async file => {
          const buffers: Buffer[] = [];
          let size = 0;
          for await (const chunk of file.getReadableStream()) {
            size += chunk.length;
            if (size > 50 * 1024 * 1024) return { items: [], error: '施工清单文件超过 50 MB' };
            buffers.push(chunk);
          }
          return readBudgetWorkbook(Buffer.concat(buffers), token);
        });
    } catch (error) {
      if (error instanceof LarkOpenApiException && error.kind === 'scope_missing') {
        return { items: [], error: '艾服务缺少飞书读取权限，请联系应用管理员开通' };
      }
      if (error instanceof LarkOpenApiException && error.kind === 'resource_permission') {
        return { items: [], error: '艾服务无权读取施工清单，请向应用开放文件读取权限' };
      }
      return { items: [], error: '预算清单读取失败，请检查链接、文件格式和权限' };
    }
  }

  private async readSheet(token: string): Promise<BudgetChecklistResult> {
    const sheets = await callLarkJson({ operation: 'sheets.spreadsheetSheet.query' }, client =>
      client.sheets.spreadsheetSheet.query({ path: { spreadsheet_token: token } }));
    const sheet = sheets.data?.sheets?.find(item => budgetSheetName.test(item.title?.trim() ?? ''));
    const count = sheet?.grid_properties?.row_count;
    if (!sheet?.sheet_id || !count || count > 10000) return { items: [], error: invalidBudget };
    const rows: unknown[][] = [];
    for (let start = 1; start <= count; start += 1000) {
      const range = sheet.sheet_id + '!A' + start + ':BM' + Math.min(count, start + 999);
      const response = await callLarkJson({ operation: 'sheets.values.read' }, client =>
        client.request<{ code?: number; msg?: string; data?: { valueRange?: { values?: unknown[][] } } }>({
          url: '/open-apis/sheets/v2/spreadsheets/' + token + '/values/' + encodeURIComponent(range),
          method: 'GET',
          params: { valueRenderOption: 'UnformattedValue' },
        }));
      const values = response.data?.valueRange?.values;
      if (!Array.isArray(values)) return { items: [], error: invalidBudget };
      values.forEach((row, offset) => { rows[start - 1 + offset] = row; });
    }
    const merges = (sheet.merges ?? []).flatMap(merge =>
      merge.start_column_index === 64 && merge.start_row_index != null && merge.end_row_index != null
        ? [{ first: merge.start_row_index, last: merge.end_row_index - 1 }] : []);
    return parseBudgetGrid(rows, merges, token);
  }
}
