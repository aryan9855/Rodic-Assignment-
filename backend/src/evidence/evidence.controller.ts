import { Controller, Get, Param, Res, UseGuards, Req } from '@nestjs/common';
import { Response } from 'express';
import { EvidenceService } from './evidence.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('api/grievances')
@UseGuards(JwtAuthGuard)
export class EvidenceController {
  constructor(private readonly evidenceService: EvidenceService) {}

  @Get(':id/export/pdf')
  async exportEvidencePack(@Req() req: any, @Param('id') id: string, @Res() res: Response) {
    const pdfBuffer = await this.evidenceService.generateEvidencePack(Number(id), req.user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="evidence-pack-GRV-${id}.pdf"`,
      'Content-Length': pdfBuffer.length,
    });
    res.end(pdfBuffer);
  }

  @Get(':id/acknowledgement-letter')
  async exportAckLetter(@Req() req: any, @Param('id') id: string, @Res() res: Response) {
    const pdfBuffer = await this.evidenceService.generateAckLetter(Number(id), req.user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="acknowledgement-letter-GRV-${id}.pdf"`,
      'Content-Length': pdfBuffer.length,
    });
    res.end(pdfBuffer);
  }
}
