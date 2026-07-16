import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestStatus, Role } from '@prisma/client';
import PDFDocument from 'pdfkit';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async getMetrics() {
    const totalRequests = await this.prisma.serviceRequest.count();

    const statusCounts = await this.prisma.serviceRequest.groupBy({
      by: ['status'],
      _count: true,
    });

    const priorityCounts = await this.prisma.serviceRequest.groupBy({
      by: ['priority'],
      _count: true,
    });

    // Calculate completed requests average resolution time
    const completedRequests = await this.prisma.serviceRequest.findMany({
      where: { status: RequestStatus.COMPLETED },
      include: {
        statusLogs: {
          where: { newStatus: RequestStatus.COMPLETED },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    let avgResolutionTimeHours = 0;
    if (completedRequests.length > 0) {
      let totalHours = 0;
      let count = 0;
      for (const req of completedRequests) {
        const completedLog = req.statusLogs[0];
        if (completedLog) {
          const durationMs = completedLog.createdAt.getTime() - req.createdAt.getTime();
          totalHours += durationMs / (1000 * 60 * 60);
          count++;
        }
      }
      avgResolutionTimeHours = count > 0 ? Number((totalHours / count).toFixed(2)) : 0;
    }

    // Get maintenance officers workloads
    const officers = await this.prisma.user.findMany({
      where: { role: Role.MAINTENANCE_OFFICER },
      select: {
        id: true,
        name: true,
        email: true,
        assignments: {
          where: { completedAt: null },
          select: { id: true },
        },
      },
    });

    const officerWorkload = officers.map((o) => ({
      id: o.id,
      name: o.name,
      email: o.email,
      activeTasks: o.assignments.length,
    }));

    return {
      totalRequests,
      statusCounts: statusCounts.reduce((acc, curr) => {
        acc[curr.status] = curr._count;
        return acc;
      }, {} as Record<string, number>),
      priorityCounts: priorityCounts.reduce((acc, curr) => {
        acc[curr.priority] = curr._count;
        return acc;
      }, {} as Record<string, number>),
      avgResolutionTimeHours,
      officerWorkload,
    };
  }

  async buildPdfReport(doc: typeof PDFDocument): Promise<void> {
    const metrics = await this.getMetrics();
    const requests = await this.prisma.serviceRequest.findMany({
      include: { category: true, studentStaff: true },
      orderBy: { createdAt: 'desc' },
    });

    // Document header
    doc.fontSize(22).text('CampCare Maintenance Report', { align: 'center' });
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(2);

    // Summary Cards
    doc.fontSize(14).text('Executive Summary', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12).text(`Total Maintenance Requests: ${metrics.totalRequests}`);
    doc.text(`Completed Jobs: ${metrics.statusCounts[RequestStatus.COMPLETED] || 0}`);
    doc.text(`Pending Jobs: ${metrics.statusCounts[RequestStatus.PENDING] || 0}`);
    doc.text(`In Progress Jobs: ${metrics.statusCounts[RequestStatus.IN_PROGRESS] || 0}`);
    doc.text(`Average Resolution Time: ${metrics.avgResolutionTimeHours} Hours`);
    doc.moveDown(2);

    // Table of Requests
    doc.fontSize(14).text('Recent Service Requests', { underline: true });
    doc.moveDown(1);

    // Render simple list
    requests.slice(0, 15).forEach((req, idx) => {
      doc.fontSize(11).text(
        `• [${req.status}] Priority: ${req.priority} - ${req.title} (${req.category.name})`
      );
      doc.fontSize(9).text(
        `Reporter: ${req.studentStaff.name} (${req.studentStaff.email}) | Date: ${req.createdAt.toLocaleDateString()}`,
        { indent: 15 }
      );
      doc.moveDown(0.5);
    });

    if (requests.length > 15) {
      doc.fontSize(10).fillColor('gray').text(`... and ${requests.length - 15} more requests.`);
    }
  }

  async buildCsvReport(): Promise<string> {
    const requests = await this.prisma.serviceRequest.findMany({
      include: {
        category: true,
        studentStaff: true,
        assignments: {
          include: { maintenanceOfficer: true },
          orderBy: { assignedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let csvContent = 'Request ID,Title,Description,Category,Status,Priority,Reporter,Reporter Email,Assigned Officer,Created At,Updated At\n';

    for (const req of requests) {
      const title = req.title.replace(/"/g, '""');
      const desc = req.description.replace(/"/g, '""');
      const officer = req.assignments[0]?.maintenanceOfficer.name || 'Unassigned';
      
      csvContent += `"${req.id}","${title}","${desc}","${req.category.name}","${req.status}","${req.priority}","${req.studentStaff.name}","${req.studentStaff.email}","${officer}","${req.createdAt.toISOString()}","${req.updatedAt.toISOString()}"\n`;
    }

    return csvContent;
  }
}
