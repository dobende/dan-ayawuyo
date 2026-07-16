import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import PDFDocument from 'pdfkit';

@ApiTags('reports')
@ApiBearerAuth('session-token')
@Controller('reports')
@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get('metrics')
  async getMetrics() {
    return this.reportsService.getMetrics();
  }

  @Get('export/pdf')
  async exportPdf(@Res() res: any) {
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=campcare_maintenance_report.pdf');

    doc.pipe(res);
    await this.reportsService.buildPdfReport(doc);
    doc.end();
  }

  @Get('export/csv')
  async exportCsv(@Res() res: any) {
    const csvContent = await this.reportsService.buildCsvReport();

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=campcare_maintenance_report.csv');

    res.status(200).send(csvContent);
  }
}
