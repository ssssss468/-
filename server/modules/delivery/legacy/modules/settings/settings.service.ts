import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { asc, eq } from 'drizzle-orm';
import { sysParam } from '../../database/schema';
import type {
  SysParamItem,
  SysParamListResponse,
  UpdateSysParamRequest,
} from '@shared/delivery-source/api.interface';

const mapParamRow = (row: typeof sysParam.$inferSelect): SysParamItem => ({
  paramKey: row.paramKey,
  paramValue: row.paramValue,
  remark: row.remark ?? null,
  updatedAt: row.updatedAt.toISOString(),
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class SettingsService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async listSysParams(): Promise<SysParamListResponse> {
    const rows = await this.db
      .select()
      .from(sysParam)
      .orderBy(asc(sysParam.paramKey));
    return { items: rows.map(mapParamRow) };
  }

  async updateSysParam(
    key: string,
    dto: UpdateSysParamRequest,
  ): Promise<SysParamItem> {
    const updated = await this.db
      .update(sysParam)
      .set({ paramValue: dto.paramValue })
      .where(eq(sysParam.paramKey, key))
      .returning();
    const row = updated[0];
    if (!row) {
      throw new NotFoundException(`参数 ${key} 不存在`);
    }
    return mapParamRow(row);
  }
}
