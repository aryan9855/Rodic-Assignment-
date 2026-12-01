import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { Response } from 'express';
import { GrievancesService, CreateGrievanceDto } from './grievances.service';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

function resolveUploadDir(): string {
  if (process.env.UPLOAD_DIR) return path.resolve(process.env.UPLOAD_DIR);
  const rootCandidate = path.resolve(process.cwd(), 'backend');
  return fs.existsSync(rootCandidate)
    ? path.resolve(process.cwd(), 'uploads')
    : path.resolve(process.cwd(), '../uploads');
}

const UPLOAD_DIR = resolveUploadDir();
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const uploadOptions = {
  storage: diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Math.random().toString(36).slice(2)}-${safeName}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req: any, file: any, cb: (err: Error | null, accept: boolean) => void) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new BadRequestException(`Unsupported file type: ${file.mimetype}. Allowed: PDF, images, TXT, CSV, Word, Excel.`), false);
    }
  },
};

@Controller('api/grievances')
@UseGuards(JwtAuthGuard)
export class GrievancesController {
  constructor(
    private readonly grievancesService: GrievancesService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  async listGrievances(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('package_id') packageId?: number,
    @Query('category_id') categoryId?: number,
    @Query('search') search?: string,
    @Query('assigned_to_me') assignedToMe?: string,
  ) {
    return this.grievancesService.findAll(req.user, {
      status,
      package_id: packageId ? Number(packageId) : undefined,
      category_id: categoryId ? Number(categoryId) : undefined,
      search,
      assigned_to_me: assignedToMe === 'true',
    });
  }

  @Get('check-duplicates')
  async checkDuplicates(
    @Req() req: any,
    @Query('package_id') packageId: number,
    @Query('category_id') categoryId: number,
    @Query('subject') subject: string,
  ) {
    if (!req.user.company_id) return [];
    return this.grievancesService.findDuplicates(
      req.user.company_id,
      Number(packageId),
      Number(categoryId),
      subject || '',
    );
  }

  @Post()
  async createGrievance(@Req() req: any, @Body() body: CreateGrievanceDto) {
    if (!body.package_id || !body.category_id || !body.subject?.trim() || !body.description?.trim()) {
      throw new BadRequestException('package_id, category_id, subject, and description are required');
    }
    return this.grievancesService.create(body, req.user);
  }

  @Get(':id')
  async getGrievance(@Req() req: any, @Param('id') id: string) {
    return this.grievancesService.findOne(Number(id), req.user);
  }

  @Patch(':id/status')
  async updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string; resolution_reply?: string; comment?: string },
  ) {
    return this.grievancesService.transitionStatus(Number(id), body.status, req.user, body);
  }

  @Post(':id/attachments')
  @UseInterceptors(FileInterceptor('file', uploadOptions))
  async uploadAttachment(@Req() req: any, @Param('id') id: string, @UploadedFile() file: any) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.grievancesService.addAttachment(Number(id), file, req.user);
  }

  @Get(':id/attachments/:attId')
  async downloadAttachment(@Req() req: any, @Param('id') id: string, @Param('attId') attId: string, @Res() res: Response) {
    const att = await this.grievancesService.getPublicAttachment(Number(id), Number(attId), req.user);
    const fullPath = path.join(UPLOAD_DIR, att.filename);
    if (!fs.existsSync(fullPath)) throw new NotFoundException('File not found on disk');
    res.download(fullPath, att.original_name);
  }

  @Get(':id/internal-notes')
  async getInternalNotes(@Req() req: any, @Param('id') id: string) {
    return this.grievancesService.getInternalNotes(Number(id), req.user);
  }

  @Post(':id/internal-notes')
  async addInternalNote(@Req() req: any, @Param('id') id: string, @Body() body: { content: string }) {
    if (!body.content?.trim()) throw new BadRequestException('Note content is required');
    return this.grievancesService.addInternalNote(Number(id), body.content, req.user);
  }

  @Get(':id/internal-attachments')
  async getInternalAttachments(@Req() req: any, @Param('id') id: string) {
    return this.grievancesService.getInternalAttachments(Number(id), req.user);
  }

  @Post(':id/internal-attachments')
  @UseInterceptors(FileInterceptor('file', uploadOptions))
  async uploadInternalAttachment(@Req() req: any, @Param('id') id: string, @UploadedFile() file: any) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.grievancesService.addInternalAttachment(Number(id), file, req.user);
  }

  @Get(':id/internal-attachments/:attId')
  async downloadInternalAttachment(@Req() req: any, @Param('id') _id: string, @Param('attId') attId: string, @Res() res: Response) {
    const att = await this.grievancesService.getInternalAttachmentById(Number(attId), req.user);
    const fullPath = path.join(UPLOAD_DIR, att.filename);
    if (!fs.existsSync(fullPath)) throw new NotFoundException('File not found on disk');
    res.download(fullPath, att.original_name);
  }

  @Get(':id/deadline-explain')
  async getDeadlineExplain(@Req() req: any, @Param('id') id: string) {
    return this.grievancesService.getDeadlineExplainer(Number(id), req.user);
  }

  @Get(':id/as-on')
  async asOnReplay(@Req() req: any, @Param('id') id: string, @Query('time') time: string) {
    return this.grievancesService.asOnReplay(Number(id), time, req.user);
  }

  @Get(':id/audit')
  async getGrievanceAudit(@Req() req: any, @Param('id') id: string) {
    await this.grievancesService.findOne(Number(id), req.user);
    const isContractor = req.user.role === 'CONTRACTOR';
    return this.auditService.getForGrievance(Number(id), isContractor);
  }
}
