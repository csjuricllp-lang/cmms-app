import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSettingDto } from './dto/create-setting.dto';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { TenancyContext } from '../common/tenancy.context';

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async create(createSettingDto: CreateSettingDto) {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.setting.upsert({
      where: {
        key_organizationId: {
          key: createSettingDto.key,
          organizationId,
        },
      },
      update: { value: createSettingDto.value },
      create: { ...createSettingDto, organizationId },
    });
  }

  async findAll() {
    const organizationId = TenancyContext.organizationId;
    return this.prisma.setting.findMany({
      where: { organizationId },
    });
  }

  async findOne(key: string) {
    const organizationId = TenancyContext.organizationId;
    const setting = await this.prisma.setting.findFirst({
      where: { key, organizationId },
    });
    if (!setting) {
      throw new NotFoundException(`Setting with key ${key} not found`);
    }
    return setting;
  }

  async update(key: string, updateSettingDto: UpdateSettingDto) {
    const organizationId = TenancyContext.organizationId;
    await this.findOne(key);
    return this.prisma.setting.update({
      where: {
        key_organizationId: {
          key,
          organizationId,
        },
      },
      data: updateSettingDto,
    });
  }

  async remove(key: string) {
    const organizationId = TenancyContext.organizationId;
    await this.findOne(key);
    return this.prisma.setting.delete({
      where: {
        key_organizationId: {
          key,
          organizationId,
        },
      },
    });
  }

  // --- Type-Safe Helpers for Business Logic ---

  async getNumber(key: string, defaultValue: number): Promise<number> {
    const organizationId = TenancyContext.organizationId;
    try {
      const setting = await this.prisma.setting.findUnique({
        where: { key_organizationId: { key, organizationId } },
      });
      return setting ? Number(setting.value) : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  async getString(key: string, defaultValue: string): Promise<string> {
    const organizationId = TenancyContext.organizationId;
    try {
      const setting = await this.prisma.setting.findUnique({
        where: { key_organizationId: { key, organizationId } },
      });
      return setting ? setting.value : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  async getCompanyProfile() {
    const organizationId = TenancyContext.organizationId || '';
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });

    const settings = await this.prisma.setting.findMany({
      where: {
        organizationId,
        key: { startsWith: 'company.' },
      },
    });

    const settingsMap: Record<string, string> = {};
    for (const s of settings) {
      settingsMap[s.key.replace('company.', '')] = s.value;
    }

    return {
      organizationId,
      name: org?.name || settingsMap['legalName'] || 'Company',
      legalName: settingsMap['legalName'] || org?.name || '',
      displayName: settingsMap['displayName'] || org?.name || '',
      logoUrl: settingsMap['logoUrl'] || '',
      industry: settingsMap['industry'] || 'Manufacturing & Industrial',
      website: settingsMap['website'] || '',
      taxId: settingsMap['taxId'] || '',
      defaultCurrency: org?.defaultCurrency || settingsMap['currency'] || 'USD',
      timezone: settingsMap['timezone'] || 'UTC',
      dateFormat: settingsMap['dateFormat'] || 'MM/DD/YYYY',
      billingAddress: settingsMap['billingAddress'] || '',
      billingAddressLine2: settingsMap['billingAddressLine2'] || '',
      billingCity: settingsMap['billingCity'] || '',
      billingState: settingsMap['billingState'] || '',
      billingZip: settingsMap['billingZip'] || '',
      billingCountry: settingsMap['billingCountry'] || '',
      billingPhone: settingsMap['billingPhone'] || '',
      billingEmail: settingsMap['billingEmail'] || '',
      operatingHours: settingsMap['operatingHours'] || 'Mon - Fri: 8:00 AM - 5:00 PM',
    };
  }

  async updateCompanyProfile(data: any) {
    const organizationId = TenancyContext.organizationId || '';

    // 1. Update Organization table
    const orgUpdate: any = {};
    if (data.legalName || data.name || data.displayName) {
      orgUpdate.name = data.displayName || data.legalName || data.name;
    }
    if (data.defaultCurrency) {
      orgUpdate.defaultCurrency = data.defaultCurrency;
    }

    if (Object.keys(orgUpdate).length > 0 && organizationId) {
      await this.prisma.organization.update({
        where: { id: organizationId },
        data: orgUpdate,
      }).catch(err => console.warn('Failed to update organization table:', err.message));
    }

    // 2. Upsert each company setting key
    const keys = [
      'legalName',
      'displayName',
      'logoUrl',
      'industry',
      'website',
      'taxId',
      'currency',
      'timezone',
      'dateFormat',
      'billingAddress',
      'billingAddressLine2',
      'billingCity',
      'billingState',
      'billingZip',
      'billingCountry',
      'billingPhone',
      'billingEmail',
      'operatingHours',
    ];

    for (const k of keys) {
      if (data[k] !== undefined) {
        await this.prisma.setting.upsert({
          where: {
            key_organizationId: {
              key: `company.${k}`,
              organizationId,
            },
          },
          update: { value: String(data[k]) },
          create: {
            key: `company.${k}`,
            value: String(data[k]),
            organizationId,
          },
        });
      }
    }

    return this.getCompanyProfile();
  }
}

