import { Injectable, NotFoundException, BadRequestException, ForbiddenException, BadGatewayException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RequestStatus, Priority, Role } from '@prisma/client';

@Injectable()
export class RequestsService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private cloudinaryService: CloudinaryService,
    private notificationsService: NotificationsService,
  ) {}

  async onModuleInit() {
    await this.seedCategories();
  }

  private async seedCategories() {
    const categories = [
      { name: 'Faulty Electricity', description: 'Power cuts, wire issues, sockets, light replacements' },
      { name: 'Damaged Furniture', description: 'Broken chairs, tables, beds, doors, windows' },
      { name: 'Leaking Pipes', description: 'Water leaks, clogged toilets, taps, plumbing repairs' },
      { name: 'Internet Problems', description: 'Wi-Fi connectivity, slow network, ethernet issues' },
      { name: 'Classroom Equipment Issues', description: 'Projectors, whiteboards, air conditioners, audio systems' },
      { name: 'Hostel Maintenance', description: 'Room damages, hostel facilities, common area complaints' },
    ];

    for (const cat of categories) {
      await this.prisma.requestCategory.upsert({
        where: { name: cat.name },
        update: { description: cat.description },
        create: { name: cat.name, description: cat.description },
      });
    }
  }

  async getCategories() {
    return this.prisma.requestCategory.findMany();
  }

  /**
   * Uploads evidence to Cloudinary ahead of ticket creation, so the caller
   * can retry just the upload (with the file the user already picked)
   * instead of the whole ticket silently ending up with no photo.
   */
  async uploadEvidence(file: { buffer: Buffer; originalname: string; mimetype: string }) {
    try {
      const result = await this.cloudinaryService.uploadFile(file.buffer, file.originalname);
      return {
        fileUrl: result.secure_url,
        cloudinaryPublicId: result.public_id,
        fileType: file.mimetype,
      };
    } catch (err) {
      console.error('Evidence upload to Cloudinary failed after retries:', err);
      throw new BadGatewayException('Failed to upload evidence photo. Please try again.');
    }
  }

  async createRequest(
    userId: string,
    dto: {
      title: string;
      description: string;
      categoryId: string;
      priority: Priority;
      fileUrl?: string;
      cloudinaryPublicId?: string;
      fileType?: string;
    },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const category = await this.prisma.requestCategory.findUnique({ where: { id: dto.categoryId } });
    if (!category) {
      throw new BadRequestException('Invalid category selected');
    }

    // Create Service Request
    const serviceRequest = await this.prisma.serviceRequest.create({
      data: {
        title: dto.title,
        description: dto.description,
        priority: dto.priority,
        categoryId: dto.categoryId,
        studentStaffId: userId,
        status: RequestStatus.PENDING,
      },
    });

    // Evidence is uploaded to Cloudinary ahead of time via POST /requests/evidence;
    // this just attaches the already-uploaded reference.
    if (dto.fileUrl) {
      await this.prisma.fileAttachment.create({
        data: {
          serviceRequestId: serviceRequest.id,
          fileUrl: dto.fileUrl,
          cloudinaryPublicId: dto.cloudinaryPublicId,
          fileType: dto.fileType || 'application/octet-stream',
        },
      });
    }

    // Trigger Notification
    await this.notificationsService.notifyRequestCreated({
      id: serviceRequest.id,
      title: serviceRequest.title,
      categoryName: category.name,
      studentEmail: user.email,
      studentName: user.name,
    });

    // Log action
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'CREATE_REQUEST',
        details: `Created maintenance request: ${serviceRequest.id}`,
      },
    });

    return this.findOne(serviceRequest.id, userId, user.role);
  }

  async assignRequest(adminId: string, requestId: string, officerId: string) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      include: { studentStaff: true },
    });

    if (!request) {
      throw new NotFoundException('Service request not found');
    }

    const officer = await this.prisma.user.findUnique({ where: { id: officerId } });
    if (!officer || officer.role !== Role.MAINTENANCE_OFFICER) {
      throw new BadRequestException('Target user is not a valid maintenance officer');
    }

    const previousStatus = request.status;

    // Create or update Assignment
    const [assignment] = await this.prisma.$transaction([
      this.prisma.assignment.create({
        data: {
          serviceRequestId: requestId,
          maintenanceOfficerId: officerId,
        },
      }),
      this.prisma.serviceRequest.update({
        where: { id: requestId },
        data: { status: RequestStatus.ASSIGNED },
      }),
      this.prisma.statusUpdateLog.create({
        data: {
          serviceRequestId: requestId,
          updatedById: adminId,
          previousStatus,
          newStatus: RequestStatus.ASSIGNED,
          comments: `Assigned task to officer ${officer.name}`,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          userId: adminId,
          action: 'ASSIGN_REQUEST',
          details: `Assigned request ${requestId} to officer ${officerId}`,
        },
      }),
    ]);

    // Send notifications
    await this.notificationsService.notifyRequestAssigned(
      {
        id: request.id,
        title: request.title,
        studentEmail: request.studentStaff.email,
        studentName: request.studentStaff.name,
      },
      {
        email: officer.email,
        name: officer.name,
      },
    );

    return this.findOne(requestId, adminId, Role.ADMIN);
  }

  async updateStatus(userId: string, userRole: Role, requestId: string, dto: { status: RequestStatus; comments?: string }) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      include: {
        assignments: {
          orderBy: { assignedAt: 'desc' },
          take: 1,
        },
        studentStaff: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Request not found');
    }

    // Role-based authorization check
    if (userRole === Role.STUDENT_STAFF) {
      throw new ForbiddenException('Students/Staff are not allowed to update request statuses');
    }

    if (userRole === Role.MAINTENANCE_OFFICER) {
      const activeAssignment = request.assignments[0];
      if (!activeAssignment || activeAssignment.maintenanceOfficerId !== userId) {
        throw new ForbiddenException('You cannot update status for a request not assigned to you');
      }
    }

    const previousStatus = request.status;

    await this.prisma.$transaction(async (tx) => {
      await tx.serviceRequest.update({
        where: { id: requestId },
        data: { status: dto.status },
      });

      // If status completed, update assignment completedAt
      if (dto.status === RequestStatus.COMPLETED && request.assignments[0]) {
        await tx.assignment.update({
          where: { id: request.assignments[0].id },
          data: { completedAt: new Date() },
        });
      }

      await tx.statusUpdateLog.create({
        data: {
          serviceRequestId: requestId,
          updatedById: userId,
          previousStatus,
          newStatus: dto.status,
          comments: dto.comments,
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'UPDATE_STATUS',
          details: `Updated request ${requestId} status from ${previousStatus} to ${dto.status}. Comments: ${dto.comments || 'none'}`,
        },
      });
    });

    // Notify student
    await this.notificationsService.notifyStatusUpdated(
      {
        id: request.id,
        title: request.title,
        studentEmail: request.studentStaff.email,
        studentName: request.studentStaff.name,
      },
      previousStatus,
      dto.status,
      dto.comments,
    );

    return this.findOne(requestId, userId, userRole);
  }

  async findAll(
    userId: string,
    userRole: Role,
    filters: { status?: RequestStatus; categoryId?: string; priority?: Priority; search?: string; limit?: number; offset?: number },
  ) {
    const where: any = {};

    // Apply role scoping
    if (userRole === Role.STUDENT_STAFF) {
      where.studentStaffId = userId;
    } else if (userRole === Role.MAINTENANCE_OFFICER) {
      where.assignments = {
        some: {
          maintenanceOfficerId: userId,
        },
      };
    }

    // Apply filter configurations
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.categoryId) {
      where.categoryId = filters.categoryId;
    }
    if (filters.priority) {
      where.priority = filters.priority;
    }
    if (filters.search) {
      where.OR = [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const limit = Number(filters.limit) || 20;
    const offset = Number(filters.offset) || 0;

    const [total, items] = await Promise.all([
      this.prisma.serviceRequest.count({ where }),
      this.prisma.serviceRequest.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { updatedAt: 'desc' },
        include: {
          category: true,
          studentStaff: {
            select: { id: true, name: true, email: true },
          },
          attachments: true,
          assignments: {
            include: {
              maintenanceOfficer: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        },
      }),
    ]);

    return { total, limit, offset, items };
  }

  async findOne(requestId: string, userId: string, userRole: Role) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      include: {
        category: true,
        studentStaff: {
          select: { id: true, name: true, email: true },
        },
        attachments: true,
        assignments: {
          include: {
            maintenanceOfficer: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        statusLogs: {
          include: {
            updatedBy: {
              select: { id: true, name: true, role: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!request) {
      throw new NotFoundException('Service request not found');
    }

    // Scoping validation
    if (userRole === Role.STUDENT_STAFF && request.studentStaffId !== userId) {
      throw new ForbiddenException('You do not have permission to view this request');
    }

    if (userRole === Role.MAINTENANCE_OFFICER) {
      const isAssigned = request.assignments.some((a) => a.maintenanceOfficerId === userId);
      if (!isAssigned) {
        throw new ForbiddenException('You are not assigned to this request');
      }
    }

    return request;
  }
}
