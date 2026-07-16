import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

@Injectable()
export class CloudinaryService implements OnModuleInit {
  constructor(private configService: ConfigService) {}

  onModuleInit() {
    cloudinary.config({
      cloud_name: this.configService.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.configService.get<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.get<string>('CLOUDINARY_API_SECRET'),
    });
  }

  async uploadFile(fileBuffer: Buffer, fileName: string, folder = 'campcare'): Promise<UploadApiResponse> {
    const maxAttempts = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.attemptUpload(fileBuffer, fileName, folder);
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          // Transient network blips (timeouts, resets) self-heal on retry;
          // a short backoff avoids hammering Cloudinary if it's the one struggling.
          await new Promise((resolve) => setTimeout(resolve, attempt * 500));
        }
      }
    }

    throw lastError;
  }

  private attemptUpload(fileBuffer: Buffer, fileName: string, folder: string): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
      const upload = cloudinary.uploader.upload_stream(
        {
          folder,
          public_id: fileName.split('.')[0] + '_' + Date.now(),
          resource_type: 'auto',
        },
        (error, result) => {
          if (error) return reject(error);
          resolve(result!);
        },
      );
      upload.end(fileBuffer);
    });
  }
}
