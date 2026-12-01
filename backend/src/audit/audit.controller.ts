import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('api/admin/audit')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles('ADMIN')
  async getAll(@Query('limit') limit?: number, @Query('offset') offset?: number) {
    return this.auditService.getAll(limit ? Number(limit) : 50, offset ? Number(offset) : 0);
  }

  @Get('verify')
  @Roles('ADMIN')
  async verifyIntegrity() {
    return this.auditService.verifyChain();
  }
}
