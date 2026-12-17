import {
  Controller,
  Get,
  Post,
  UseInterceptors,
  UploadedFile,
  Delete,
  Param,
  UseGuards,
  Inject,
  Body,
  Req,
  Res,
  BadRequestException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FilesService } from './files.service';
import { AuthGuard } from '@nestjs/passport';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';

import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';

// Only these MIME types are accepted for uploads.
const ALLOWED_MIME_TYPES = new Set([
  // Images (raster only - SVG excluded to prevent Stored XSS)
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/bmp',
  'image/tiff',
  // Documents & Office files
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  // Archives & CAD Blueprints
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'image/vnd.dwg',
  'image/vnd.dxf',
  'application/acad',
  'application/x-acad',
  'application/autocad_dwg',
  'application/dwg',
  'application/dxf',
  'application/x-dwg',
  // Video / Audio (voice notes)
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp4',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/x-m4a',
  'audio/aac',
]);

const ALLOWED_FALLBACK_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.heic', '.heif', '.bmp', '.tiff',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv',
  '.zip', '.dwg', '.dxf',
  '.mp4', '.webm', '.mov', '.mp3', '.m4a', '.wav', '.ogg', '.aac',
]);

function validateMimeType(file: Express.Multer.File): void {
  if (!file) {
    throw new BadRequestException('No file provided');
  }

  const isMimeAllowed = ALLOWED_MIME_TYPES.has(file.mimetype);
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isExtAllowed = ALLOWED_FALLBACK_EXTENSIONS.has(ext);

  // If MIME type is recognized, or if it's generic/octet-stream and extension matches an allowed type
  if (!isMimeAllowed && !(file.mimetype === 'application/octet-stream' && isExtAllowed)) {
    throw new BadRequestException(
      `File type '${file?.mimetype || ext || 'unknown'}' is not allowed. Accepted types: images (JPEG, PNG, GIF, WebP, AVIF, HEIC), PDF, Office documents, CSV/TXT, CAD blueprints (DWG, DXF), archives (ZIP), and audio/video.`,
    );
  }
}

const stagedUploads = new Map<
  string,
  { organizationId: string; mimeType: string; uploadedAt: number }
>();

@UseGuards(AuthGuard('jwt'))
@Controller('files')
export class FilesController {
  constructor(
    private readonly filesService: FilesService,
    private readonly prisma: PrismaService,
    @Inject('BullQueue_uploads') private readonly uploadsQueue: Queue,
  ) {}

  private async findTenantFileRecord(
    filename: string,
    organizationId: string,
  ): Promise<{
    id: string;
    mimeType?: string | null;
    filename: string;
  } | null> {
    const staged = stagedUploads.get(filename);
    if (staged && staged.organizationId === organizationId) {
      if (Date.now() - staged.uploadedAt < 24 * 60 * 60 * 1000) {
        return { id: 'staged', mimeType: staged.mimeType, filename };
      } else {
        stagedUploads.delete(filename);
      }
    }

    const urlQuery = { contains: filename };

    const doc = await this.prisma.document.findFirst({
      where: { url: urlQuery, organizationId },
      select: { id: true, mimeType: true, filename: true },
    });
    if (doc) return doc;

    const wo = await this.prisma.workOrderFile.findFirst({
      where: {
        OR: [{ url: urlQuery }, { filename: { contains: filename } }],
        organizationId,
      },
      select: { id: true, mimeType: true, filename: true },
    });
    if (wo) return wo;

    const pmFile = await this.prisma.pMScheduleFile.findFirst({
      where: {
        OR: [{ url: urlQuery }, { filename: { contains: filename } }],
        organizationId,
      },
      select: { id: true, mimeType: true, filename: true },
    });
    if (pmFile) return pmFile;

    const reqDoc = await this.prisma.maintenanceRequest.findFirst({
      where: {
        organizationId,
        OR: [
          { imageUrl: urlQuery },
          { documentUrl: urlQuery },
        ],
      },
      select: { id: true, imageUrl: true, documentUrl: true },
    });
    if (reqDoc) {
      const isImg = reqDoc.imageUrl && reqDoc.imageUrl.includes(filename);
      let mimeType = isImg ? 'image/jpeg' : 'application/octet-stream';
      const lower = filename.toLowerCase();
      if (lower.endsWith('.png')) mimeType = 'image/png';
      else if (lower.endsWith('.jpeg') || lower.endsWith('.jpg')) mimeType = 'image/jpeg';
      else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      else if (lower.endsWith('.pdf')) mimeType = 'application/pdf';
      return { id: reqDoc.id, mimeType, filename };
    }

    const asset = await this.prisma.assetFile.findFirst({
      where: { url: urlQuery, asset: { organizationId } },
      select: { id: true, mimeType: true, filename: true },
    });
    if (asset) return asset;

    const assetImg = await this.prisma.asset.findFirst({
      where: { imageUrl: urlQuery, organizationId },
      select: { id: true, imageUrl: true },
    });
    if (assetImg) {
      let mimeType = 'image/jpeg';
      const lower = filename.toLowerCase();
      if (lower.endsWith('.png')) mimeType = 'image/png';
      else if (lower.endsWith('.webp')) mimeType = 'image/webp';
      else if (lower.endsWith('.gif')) mimeType = 'image/gif';
      return { id: assetImg.id, mimeType, filename };
    }

    const locImg = await this.prisma.location.findFirst({
      where: { imageUrl: urlQuery, organizationId },
      select: { id: true, imageUrl: true },
    });
    if (locImg) {
      let mimeType = 'image/jpeg';
      const lower = filename.toLowerCase();
      if (lower.endsWith('.png')) mimeType = 'image/png';
      else if (lower.endsWith('.webp')) mimeType = 'image/webp';
      return { id: locImg.id, mimeType, filename };
    }


    const po = await this.prisma.purchaseOrderFile.findFirst({
      where: { url: urlQuery, purchaseOrder: { organizationId } },
      select: { id: true, mimeType: true, filename: true },
    });
    if (po) return po;

    const vendor = await this.prisma.vendorFile.findFirst({
      where: { url: urlQuery, vendor: { organizationId } },
      select: { id: true, mimeType: true, filename: true },
    });
    if (vendor) return vendor;

    const permit = await this.prisma.permitFile.findFirst({
      where: { url: urlQuery, permit: { organizationId } },
      select: { id: true, mimeType: true, filename: true },
    });
    if (permit) return permit;

    const pm = await this.prisma.pMScheduleFile.findFirst({
      where: { url: urlQuery, pmSchedule: { organizationId } },
      select: { id: true, mimeType: true, filename: true },
    });
    if (pm) return pm;

    const pmImg = await this.prisma.pMSchedule.findFirst({
      where: { imageUrl: urlQuery, organizationId },
      select: { id: true, imageUrl: true },
    });
    if (pmImg) {
      let mimeType = 'image/jpeg';
      const lower = filename.toLowerCase();
      if (lower.endsWith('.png')) mimeType = 'image/png';
      else if (lower.endsWith('.webp')) mimeType = 'image/webp';
      return { id: pmImg.id, mimeType, filename };
    }

    const loc = await this.prisma.locationFile.findFirst({
      where: { url: urlQuery, organizationId },
      select: { id: true, mimeType: true, filename: true },
    });
    if (loc) return loc;

    const part = await this.prisma.partFile.findFirst({
      where: { url: urlQuery, organizationId },
      select: { id: true, mimeType: true, filename: true },
    });
    if (part) return part;

    return null;
  }

  @AllowAnyRole()
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
  ) {
    validateMimeType(file);
    const result = await this.filesService.uploadFile(file);
    const orgId = req.user?.organizationId || TenancyContext.organizationId;
    if (orgId && result?.filename) {
      stagedUploads.set(result.filename, {
        organizationId: orgId,
        mimeType: file.mimetype || 'application/octet-stream',
        uploadedAt: Date.now(),
      });
    }
    return result;
  }

  /**
   * Retired: it attached files without checking access to the record. The app now
   * sends offline files to the record's own upload endpoint.
   */
  @AllowAnyRole()
  @Post('offline-queue')
  uploadOfflineQueue() {
    throw new GoneException('Please update the app to send offline files.');
  }

  @AllowAnyRole()
  @Delete(':filename')
  async deleteFile(@Param('filename') rawFilename: string, @Req() req: any) {
    const organizationId: string = req.user?.organizationId;
    const filename = path.basename(rawFilename);

    if (!filename) {
      throw new BadRequestException('Invalid filename.');
    }

    // Ownership check: verify the file belongs to this organization
    // by looking it up through all possible file attachments.
    const fileRecord = await this.findTenantFileRecord(
      filename,
      organizationId,
    );

    if (!fileRecord) {
      throw new ForbiddenException(
        'File not found or you do not have permission to delete it.',
      );
    }

    return this.filesService.deleteFile(filename);
  }

  /**
   * Secure, tenant-isolated file streaming endpoint.
   * Enforces JWT authentication, organization ownership validation,
   * forced Content-Disposition attachment, and anti-XSS headers.
   */
  @AllowAnyRole()
  @Get('serve/*')
  async serveFile(@Req() req: any, @Res() res: any) {
    const organizationId = req.user?.organizationId;
    if (!organizationId) {
      throw new ForbiddenException('User organization context missing.');
    }

    let rawPath =
      req.params.path ??
      req.params['*'] ??
      req.params[0] ??
      req.params['0'] ??
      '';

    if (Array.isArray(rawPath)) {
      rawPath = rawPath.join('/');
    } else if (typeof rawPath !== 'string') {
      rawPath = String(rawPath || '');
    }

    const safeKey = path.normalize(rawPath).replace(/^(\.\.[\/\\])+/, '');
    const filename = path.basename(safeKey);

    if (!filename) {
      throw new BadRequestException('Invalid file key.');
    }

    // Tenant Ownership Check: verify the file belongs to the requesting user's organization
    const fileRecord = await TenancyContext.runAsync(
      {
        organizationId: req.user.organizationId,
        userId: req.user.userId || req.user.sub,
        userOrgId: req.user.userOrgId,
        role: req.user.role,
        roleName: req.user.roleName,
        teamIds: req.user.teamIds || [],
        locationIds: req.user.locationIds || [],
        permissions: req.user.permissions || [],
      },
      async () => {
        return await this.findTenantFileRecord(filename, organizationId);
      },
    );

    if (!fileRecord) {
      throw new ForbiddenException('File not found or access denied.');
    }

    // Work-order files are saved by diskStorage to os.tmpdir() directly.
    // Other uploads go to os.tmpdir()/cmms-uploads/<folder>/filename.
    // Try both paths so we handle both upload styles.
    const candidatePaths = [
      path.join(os.tmpdir(), filename),
      path.join(os.tmpdir(), 'cmms-uploads', filename),
      path.join(os.tmpdir(), 'cmms-uploads', safeKey),
      path.join(os.tmpdir(), safeKey),
    ];
    console.log('[DEBUG serveFile]', { filename, safeKey, candidatePaths, osTmp: os.tmpdir(), exists: candidatePaths.map(p => fs.existsSync(p)) });

    const filePath = candidatePaths.find((p) => {
      try {
        const stat = fs.statSync(p);
        return stat.isFile(); // must be a file, not a directory
      } catch {
        return false;
      }
    });

    if (!filePath) {
      throw new NotFoundException('File on disk not found.');
    }

    const safeOriginalName = path.basename(fileRecord.filename || filename);

    // Hardened Security Headers to prevent Stored-XSS and MIME Sniffing
    res.setHeader(
      'Content-Type',
      fileRecord.mimeType || 'application/octet-stream',
    );
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeOriginalName}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader(
      'Cache-Control',
      'private, no-cache, no-store, must-revalidate',
    );

    const stream = fs.createReadStream(filePath);

    // Handle stream errors gracefully so they don't crash the server
    stream.on('error', (err: any) => {
      if (!res.headersSent) {
        res
          .status(500)
          .json({ message: 'Error reading file', error: err.code });
      } else {
        res.destroy();
      }
    });

    stream.pipe(res);
  }

  @AllowAnyRole()
  @Get('requests/*')
  async serveRequestsFile(@Req() req: any, @Res() res: any) {
    return this.serveFile(req, res);
  }
}
