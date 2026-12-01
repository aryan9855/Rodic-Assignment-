import { Controller, Get, Param, UseGuards, Req } from '@nestjs/common';
import { getDb } from '../db';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrievancesService } from './grievances.service';

@Controller('api')
@UseGuards(JwtAuthGuard)
export class LookupsController {
  constructor(private readonly grievancesService: GrievancesService) {}

  @Get('lookups/packages')
  async getPackages() {
    return getDb()('packages').orderBy('id', 'asc');
  }

  @Get('lookups/categories')
  async getCategories() {
    return getDb()('categories').orderBy('id', 'asc');
  }

  @Get('lookups/holidays')
  async getHolidays() {
    return getDb()('holidays').orderBy('date', 'asc');
  }

  @Get('lookups/settings')
  async getSettings() {
    return getDb()('settings').orderBy('key', 'asc');
  }

  // Direct ID endpoints to enforce 404 on ID guessing for contractors
  @Get('internal-notes/:noteId')
  async getDirectInternalNote(@Req() req: any, @Param('noteId') noteId: string) {
    return this.grievancesService.getInternalNoteById(Number(noteId), req.user);
  }

  @Get('internal-attachments/:attId')
  async getDirectInternalAttachment(@Req() req: any, @Param('attId') attId: string) {
    return this.grievancesService.getInternalAttachmentById(Number(attId), req.user);
  }
}
