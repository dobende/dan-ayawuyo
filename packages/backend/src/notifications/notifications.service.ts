import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../redis/redis.service';
import * as nodemailer from 'nodemailer';

@Injectable()
export class NotificationsService implements OnModuleInit {
  private transporter: nodemailer.Transporter;
  private mailFrom: string;
  private redisChannel: string;
  private frontendUrl: string;

  constructor(
    private configService: ConfigService,
    private redisService: RedisService,
  ) {
    this.mailFrom = this.configService.get<string>('MAIL_FROM') || 'noreply@miva.university';
    this.redisChannel = this.configService.get<string>('REDIS_CHANNEL') || 'campcare-updates';
    this.frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5173';
  }

  onModuleInit() {
    const host = this.configService.get<string>('MAIL_HOST') || 'localhost';
    // ConfigService.get<number>() is a type-only cast — env vars are always
    // strings at runtime, so this must be coerced or `port === 465` below
    // silently evaluates to false and Gmail (which expects implicit TLS on
    // 465) resets the connection mid-handshake ("Unexpected socket close").
    const port = Number(this.configService.get<string>('MAIL_PORT')) || 1025; // Default to Mailpit if available
    const user = this.configService.get<string>('MAIL_USER') || '';
    const pass = this.configService.get<string>('MAIL_PASSWORD') || '';

    // If host is localhost, we bypass auth for mailpit
    const secure = port === 465;
    const auth = user && pass ? { user, pass } : undefined;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth,
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  private async sendEmail(to: string, subject: string, html: string) {
    try {
      await this.transporter.sendMail({
        from: this.mailFrom,
        to,
        subject,
        html,
      });
    } catch (err) {
      console.error(`Failed to send email notification to ${to}:`, err);
    }
  }

  async notifyRequestCreated(request: { id: string; title: string; categoryName: string; studentEmail: string; studentName: string }) {
    // Send Real-Time In-App notification
    await this.redisService.publish(this.redisChannel, {
      type: 'REQUEST_CREATED',
      requestId: request.id,
      title: request.title,
      studentName: request.studentName,
      message: `New request "${request.title}" submitted by ${request.studentName}`,
    });

    // Send Email
    const subject = `CampCare - Maintenance Request Submitted`;
    const html = `
      <h3>Hello ${request.studentName},</h3>
      <p>Your maintenance request has been successfully submitted and is pending administrator review.</p>
      <hr/>
      <p><b>Request ID:</b> ${request.id}</p>
      <p><b>Category:</b> ${request.categoryName}</p>
      <p><b>Title:</b> ${request.title}</p>
      <hr/>
      <p>You can track the progress of this request on your dashboard.</p>
    `;
    await this.sendEmail(request.studentEmail, subject, html);
  }

  async notifyRequestAssigned(request: { id: string; title: string; studentEmail: string; studentName: string }, officer: { email: string; name: string }) {
    // Send Real-Time In-App notification
    await this.redisService.publish(this.redisChannel, {
      type: 'REQUEST_ASSIGNED',
      requestId: request.id,
      officerId: officer.email,
      message: `Request "${request.title}" has been assigned to ${officer.name}`,
    });

    // Email to Officer
    const officerSubject = `CampCare - New Task Assigned`;
    const officerHtml = `
      <h3>Hello ${officer.name},</h3>
      <p>You have been assigned a new maintenance request.</p>
      <hr/>
      <p><b>Request ID:</b> ${request.id}</p>
      <p><b>Title:</b> ${request.title}</p>
      <p><b>Reporter:</b> ${request.studentName}</p>
      <hr/>
      <p>Please log into your dashboard to update the status once you start working on it.</p>
    `;
    await this.sendEmail(officer.email, officerSubject, officerHtml);

    // Email to Student
    const studentSubject = `CampCare - Request Assigned`;
    const studentHtml = `
      <h3>Hello ${request.studentName},</h3>
      <p>Your maintenance request has been assigned to a maintenance officer: <b>${officer.name}</b>.</p>
      <hr/>
      <p><b>Request ID:</b> ${request.id}</p>
      <p><b>Title:</b> ${request.title}</p>
      <hr/>
      <p>The status will be updated as work progresses.</p>
    `;
    await this.sendEmail(request.studentEmail, studentSubject, studentHtml);
  }

  async notifyStatusUpdated(
    request: { id: string; title: string; studentEmail: string; studentName: string },
    previousStatus: string,
    newStatus: string,
    comments?: string,
  ) {
    // Send Real-Time In-App notification
    await this.redisService.publish(this.redisChannel, {
      type: 'STATUS_UPDATED',
      requestId: request.id,
      previousStatus,
      newStatus,
      message: `Request "${request.title}" updated from ${previousStatus} to ${newStatus}`,
    });

    // Email to Student
    const subject = `CampCare - Request Status Updated to ${newStatus}`;
    const html = `
      <h3>Hello ${request.studentName},</h3>
      <p>The status of your maintenance request has been updated.</p>
      <hr/>
      <p><b>Request ID:</b> ${request.id}</p>
      <p><b>Title:</b> ${request.title}</p>
      <p><b>Previous Status:</b> <span style="color: gray;">${previousStatus}</span></p>
      <p><b>New Status:</b> <span style="color: blue; font-weight: bold;">${newStatus}</span></p>
      ${comments ? `<p><b>Comments:</b> ${comments}</p>` : ''}
      <hr/>
      <p>Check your tracking page for full updates.</p>
    `;
    await this.sendEmail(request.studentEmail, subject, html);
  }

  async notifyUserCreated(user: { email: string; name: string; role: string }, temporaryPassword: string) {
    const roleLabel = user.role
      .toLowerCase()
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    const subject = `CampCare - Your Account Has Been Created`;
    const html = `
      <h3>Hello ${user.name},</h3>
      <p>An administrator has created a CampCare account for you as a <b>${roleLabel}</b>.</p>
      <hr/>
      <p><b>Login email:</b> ${user.email}</p>
      <p><b>Temporary password:</b> ${temporaryPassword}</p>
      <hr/>
      <p>
        Sign in at <a href="${this.frontendUrl}/login">${this.frontendUrl}/login</a> using the
        credentials above. Since this is a temporary password, you will be required to set a
        new password immediately after your first login before you can access anything else.
      </p>
      <p>Please do not share this email or your temporary password with anyone.</p>
    `;
    await this.sendEmail(user.email, subject, html);
  }
}
