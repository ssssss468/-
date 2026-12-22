import {
  BadRequestException, Body, CallHandler, Controller, ExecutionContext, ForbiddenException, Injectable,
  NestInterceptor, Post, Req, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FileService, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { mergeMap } from 'rxjs/operators';
import type { Request } from 'express';
import { BriefingService } from '../delivery/legacy/modules/ticket/briefing.service';
import { DebuggingExecutionService } from '../delivery/legacy/modules/ticket/debugging-execution.service';
import { AcceptanceExecutionService } from '../delivery/legacy/modules/ticket/acceptance-execution.service';
import { TicketSupportService } from '../delivery/legacy/modules/ticket/ticket-support.service';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ticketPath = new RegExp('^(construction|debugging|briefing|delivery-acceptance)/(' + UUID + ')/', 'i');
type Upload = { buffer: Buffer; originalname: string; mimetype: string; size: number };

@Injectable()
export class EmployeeFileAccess {
  constructor(
    private readonly files: FileService,
    private readonly briefing: BriefingService,
    private readonly debugging: DebuggingExecutionService,
    private readonly acceptance: AcceptanceExecutionService,
    private readonly support: TicketSupportService,
  ) {}

  supported(path: unknown): path is string {
    return typeof path === 'string' && path.length < 600 && /^[\p{L}\p{N}._:/-]+$/u.test(path) &&
      !path.split('/').some(part => !part || part === '..' || part === '.') &&
      (ticketPath.test(path) || /^(?:software-licenses|employee-uploads)\/[\w:-]+\//.test(path));
  }

  async authorize(path: string, req: Request, write: boolean) {
    if (!this.supported(path)) throw new BadRequestException('附件路径无效');
    const manager = !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));
    const user = req.userContext.userId!;
    if (path.startsWith('employee-uploads/')) {
      if (!path.startsWith('employee-uploads/' + user + '/') && !(manager && !write))
        throw new ForbiddenException('无权访问其他人员的上传文件');
      return;
    }
    if (path.startsWith('software-licenses/')) {
      const admin = !!req.userContext.roles?.includes('aiservice_admin');
      if (!admin && !path.startsWith('software-licenses/' + user + '/'))
        throw new ForbiddenException('无权办理此授权附件');
      return;
    }
    const match = path.match(ticketPath)!;
    const [, category, id] = match;
    const row = await this.support.getTicketOrThrow(id);
    if (manager && !write) return;
    if (category === 'construction') {
      await this.briefing.requireWorker(id, user, manager);
      if (write && (row.currentNode !== 'construction' || ['closed', 'completed', 'cancelled'].includes(row.status)))
        throw new ForbiddenException('当前工单不可上传施工附件');
    } else if (category === 'debugging') {
      const doc = await this.debugging.get(id, user, manager);
      if (write && (!doc.canEdit || ['closed', 'completed', 'cancelled'].includes(row.status)))
        throw new ForbiddenException('当前账号不可上传调试附件');
    } else if (category === 'briefing') {
      const doc = await this.briefing.get(id, user, manager);
      const signature = path.startsWith('briefing/' + id + '/signatures/');
      if (write ? !doc.canEdit || !(signature ? doc.canConfirm : doc.canTrain) :
        !doc.canConfirm && !doc.canTrain && !manager) throw new ForbiddenException('无权访问此交底附件');
    } else {
      const doc = await this.acceptance.get(id, user, manager);
      if (write && !doc.canEdit) throw new ForbiddenException('当前账号不可上传验收附件');
    }
  }

  async upload(path: unknown, file: Upload | undefined, req: Request) {
    if (!this.supported(path) || !file?.buffer.length) throw new BadRequestException('请选择有效附件');
    await this.authorize(path, req, true);
    const metadata = await this.files.upload(file.buffer, {
      filePath: path, fileName: file.originalname, contentType: file.mimetype, upsert: false,
      contentDisposition: /^(?:image\/(?:png|jpeg|gif|webp)|video\/(?:mp4|webm)|application\/pdf)$/.test(file.mimetype) ? 'inline' : 'attachment',
    });
    return {
      id: metadata.id, file_path: metadata.filePath, bucket_id: metadata.bucketID,
      download_url: await this.files.createSignedUrl(metadata.filePath, 3600),
    };
  }

  async signedResponseFile(path: string, req: Request) {
    // The controller already authorized this ticket response. Never sign a path from another ticket.
    const match = path.match(ticketPath);
    const license = path.startsWith('software-licenses/') && req.userContext.roles?.includes('aiservice_admin');
    const personal = path.startsWith('employee-uploads/') &&
      (path.startsWith('employee-uploads/' + req.userContext.userId + '/') ||
        req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)));
    if (!license && !personal && (!match || match[2] !== req.params.id)) return null;
    return this.files.createSignedUrl(path, 3600);
  }
}

@Controller(['api/employee-files', 'openapi/employee/employee-files'])
@NeedLogin()
export class EmployeeFilesController {
  constructor(private readonly access: EmployeeFileAccess) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 100 * 1024 * 1024, files: 1 } }))
  upload(@Body() body: { filePath?: unknown }, @UploadedFile() file: Upload | undefined, @Req() req: Request) {
    return this.access.upload(body.filePath, file, req);
  }
}

@Injectable()
export class EmployeeFileResponseInterceptor implements NestInterceptor {
  constructor(private readonly access: EmployeeFileAccess) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<Request>();
    if (!req.userContext?.extraInfo?.employeeSms || req.path.includes('/employee-files/')) return next.handle();
    return next.handle().pipe(mergeMap(async data => {
      const cache = new Map<string, Promise<string | null>>();
      const visit = async (value: unknown): Promise<unknown> => {
        if (Array.isArray(value)) return Promise.all(value.map(visit));
        if (!value || typeof value !== 'object' || value instanceof Date || Buffer.isBuffer(value)) return value;
        const object = value as Record<string, unknown>;
        const copy: Record<string, unknown> = {};
        for (const [key, entry] of Object.entries(object)) copy[key] = await visit(entry);
        if (this.access.supported(object.filePath) && typeof object.url === 'string') {
          if (!cache.has(object.filePath)) cache.set(object.filePath, this.access.signedResponseFile(object.filePath, req));
          copy.url = await cache.get(object.filePath) || object.url;
        }
        return copy;
      };
      return visit(data);
    }));
  }
}
