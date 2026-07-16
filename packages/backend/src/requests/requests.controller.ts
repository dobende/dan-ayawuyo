import { Controller, Post, Get, Body, Param, Query, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsUUID, IsEnum, IsOptional, IsUrl, MaxLength } from 'class-validator';
import { RequestsService } from './requests.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { SessionUser } from '../auth/session-user.decorator';
import { RequestStatus, Priority, Role } from '@prisma/client';

class CreateRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description: string;

  @IsUUID()
  categoryId: string;

  @IsEnum(Priority)
  priority: Priority;

  // Populated by a prior POST /requests/evidence call — evidence is
  // uploaded to Cloudinary as its own step so a flaky upload never blocks
  // (or silently drops from) ticket creation.
  @IsOptional()
  @IsUrl()
  fileUrl?: string;

  @IsOptional()
  @IsString()
  cloudinaryPublicId?: string;

  @IsOptional()
  @IsString()
  fileType?: string;
}

class UpdateStatusDto {
  @IsEnum(RequestStatus)
  status: RequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;
}

class AssignRequestDto {
  @IsUUID()
  officerId: string;
}

@ApiTags('requests')
@ApiBearerAuth('session-token')
@Controller('requests')
@UseGuards(AuthGuard, RolesGuard)
export class RequestsController {
  constructor(private requestsService: RequestsService) {}

  @Get('categories')
  async getCategories() {
    return this.requestsService.getCategories();
  }

  @Post('evidence')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('evidence'))
  async uploadEvidence(@UploadedFile() file?: any) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    return this.requestsService.uploadEvidence({
      buffer: file.buffer,
      originalname: file.originalname,
      mimetype: file.mimetype,
    });
  }

  @Post()
  async createRequest(@SessionUser() user: any, @Body() dto: CreateRequestDto) {
    return this.requestsService.createRequest(user.id, dto);
  }

  @Post(':id/assign')
  @Roles(Role.ADMIN)
  async assignRequest(
    @SessionUser() user: any,
    @Param('id') requestId: string,
    @Body() dto: AssignRequestDto,
  ) {
    return this.requestsService.assignRequest(user.id, requestId, dto.officerId);
  }

  @Post(':id/status')
  @Roles(Role.ADMIN, Role.MAINTENANCE_OFFICER)
  async updateStatus(
    @SessionUser() user: any,
    @Param('id') requestId: string,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.requestsService.updateStatus(user.id, user.role, requestId, dto);
  }

  @Get()
  async findAll(
    @SessionUser() user: any,
    @Query('status') status?: RequestStatus,
    @Query('categoryId') categoryId?: string,
    @Query('priority') priority?: Priority,
    @Query('search') search?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.requestsService.findAll(user.id, user.role, {
      status,
      categoryId,
      priority,
      search,
      limit,
      offset,
    });
  }

  @Get(':id')
  async findOne(@SessionUser() user: any, @Param('id') requestId: string) {
    return this.requestsService.findOne(requestId, user.id, user.role);
  }
}
