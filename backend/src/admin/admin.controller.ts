import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { EscalationService } from '../escalation/escalation.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('api/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly escalationService: EscalationService,
  ) {}

  @Post('simulate')
  async simulateEscalation(@Body() body: { targetTime: string; grievanceId?: number | 'all' }) {
    return this.escalationService.simulate(body.targetTime, body.grievanceId);
  }

  @Post('prove-it')
  async runProveIt(@Body() body: { testType: 'concurrent_schedulers' | 'simulate_restart' | 'security_self_check' }) {
    return this.adminService.runLiveProof(body.testType);
  }

  @Get('holidays/preview')
  async previewHoliday(@Query('date') date: string, @Query('name') name: string) {
    return this.adminService.previewHolidayImpact(date, name);
  }

  @Get('holidays')
  async getHolidays() {
    return this.adminService.getHolidays();
  }

  @Post('holidays')
  async addHoliday(@Req() req: any, @Body() body: { date: string; name: string; description?: string }) {
    return this.adminService.addHoliday(body.date, body.name, body.description, req.user.id);
  }

  @Delete('holidays/:id')
  async deleteHoliday(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteHoliday(Number(id), req.user.id);
  }

  @Get('packages')
  async getPackages() {
    return this.adminService.getPackages();
  }

  @Post('packages')
  async createPackage(@Req() req: any, @Body() body: { name: string; code: string; description?: string }) {
    return this.adminService.createPackage(body, req.user.id);
  }

  @Get('companies')
  async getCompanies() {
    return this.adminService.getCompanies();
  }

  @Get('categories')
  async getCategories() {
    return this.adminService.getCategories();
  }

  @Get('users')
  async getUsers() {
    return this.adminService.getUsers();
  }

  @Post('users')
  async createUser(@Req() req: any, @Body() body: { email: string; password: string; full_name: string; role: string; company_id?: number | null }) {
    return this.adminService.createUser(body, req.user.id);
  }

  @Get('routing')
  async getRouting() {
    return this.adminService.getRoutingRules();
  }

  @Post('routing')
  async createRouting(@Req() req: any, @Body() body: any) {
    return this.adminService.createRoutingRule(body, req.user.id);
  }

  @Get('leave')
  async getLeaves() {
    return this.adminService.getLeaves();
  }

  @Post('leave')
  async createLeave(@Req() req: any, @Body() body: any) {
    return this.adminService.createLeave(body, req.user.id);
  }
}
