import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { RequestsService } from './requests.service';
import { Public } from '../auth/decorators/public.decorator';
import { Throttle } from '@nestjs/throttler';
import { CreatePublicRequestDto } from './dto/create-public-request.dto';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import { extname } from 'path';

@Controller('public-portal/requests')
export class PublicRequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  /**
   * Public endpoint to submit a maintenance request without an account.
   * Rate limited to 5 submissions per minute to prevent portal spam/DoS.
   * Supports optional multipart image and document attachments.
   */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'document', maxCount: 1 },
      ],
      {
        storage: diskStorage({
          destination: os.tmpdir(),
          filename: (req, file, cb) => {
            const uniqueSuffix =
              Date.now() + '-' + Math.round(Math.random() * 1e9);
            cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
          },
        }),
        fileFilter: (req, file, cb) => {
          if (file.fieldname === 'image') {
            const allowedMimeTypes = [
              'image/jpeg',
              'image/png',
              'image/gif',
              'image/webp',
            ];
            if (allowedMimeTypes.includes(file.mimetype)) {
              cb(null, true);
            } else {
              cb(
                new Error(
                  'Only image files (jpeg, png, gif, webp) are allowed for the image field.',
                ),
                false,
              );
            }
          } else if (file.fieldname === 'document') {
            const allowedMimeTypes = [
              'application/pdf',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'text/csv',
              'text/plain',
            ];
            if (allowedMimeTypes.includes(file.mimetype)) {
              cb(null, true);
            } else {
              cb(
                new Error(
                  'Only document files are allowed for the document field.',
                ),
                false,
              );
            }
          } else {
            cb(new Error('Unexpected field'), false);
          }
        },
        limits: { fileSize: 10 * 1024 * 1024 },
      },
    ),
  )
  async createPublicRequest(
    @Body() dto: CreatePublicRequestDto,
    @UploadedFiles()
    files?: { image?: Express.Multer.File[]; document?: Express.Multer.File[] },
  ) {
    if (files?.image?.[0]) {
      dto.imageUrl = `/files/requests/${files.image[0].filename}`;
    }
    if (files?.document?.[0]) {
      dto.documentUrl = `/files/requests/${files.document[0].filename}`;
    }
    return this.requestsService.createPublic(dto);
  }
}
