import { nextWorkOrderNo } from '../work-orders/work-order-number';
import { APP_ROLE_NAMES } from '../auth/constants/app-roles';
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';
import * as XLSX from 'xlsx';
import { SystemRole } from '../auth/constants/system-roles';
import {
  LocationType,
  FrequencyType,
  AssetStatus,
  WorkOrderStatus,
  Priority,
  MaintenanceType,
  PartStatus,
  Criticality,
  PMScheduleStatus,
} from '@prisma/client';

@Injectable()
export class ImportService {
  constructor(private readonly prisma: PrismaService) {}

  private parseSpreadsheet(file: Express.Multer.File): any[] {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file uploaded or file buffer is empty');
    }
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(file.buffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Failed to read Excel/CSV file format');
    }
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new BadRequestException('The uploaded spreadsheet contains no sheets');
    }
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows: any[] = XLSX.utils.sheet_to_json(sheet);
    if (!rows || rows.length === 0) {
      throw new BadRequestException('The uploaded file contains no data rows');
    }
    return rows;
  }

  private normalizeKey(key: string): string {
    return key.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  // --- Main Dispatcher ---
  async processImport(datasetType: string, file: Express.Multer.File) {
    const key = this.normalizeKey(datasetType);

    switch (key) {
      case 'workorders':
      case 'workorder':
        return this.processWorkOrders(file);

      case 'preventivemaintenance':
      case 'pm':
        return this.processPreventiveMaintenance(file);

      case 'locations':
      case 'location':
        return this.processLocations(file);

      case 'assets':
      case 'asset':
        return this.processAssets(file);

      case 'parts':
      case 'part':
        return this.processParts(file);

      case 'inventory':
      case 'inventorylines':
        return this.processInventory(file);

      case 'customers':
      case 'customer':
        return this.processCustomers(file);

      case 'providers':
      case 'provider':
      case 'vendors':
      case 'vendor':
        return this.processProviders(file);

      case 'meters':
      case 'meter':
        return this.processMeters(file);

      case 'meterreadings':
      case 'meterreading':
        return this.processMeterReadings(file);

      case 'metertrigger':
      case 'metertriggers':
        return this.processMeterTriggers(file);

      case 'pmtemplateslegacy':
      case 'pmtemplatelegacy':
      case 'pmtemplates':
        return this.processPmTemplatesLegacy(file);

      case 'pmscheduleslegacy':
      case 'pmschedulelegacy':
      case 'pmschedules':
        return this.processPmSchedulesLegacy(file);

      case 'checklists':
      case 'checklist':
        return this.processChecklists(file);

      case 'people':
      case 'person':
      case 'personnel':
      case 'teamspersonnel':
        return this.processTeamsAndPersonnel(file);

      case 'teams':
      case 'team':
        return this.processTeams(file);

      default:
        throw new BadRequestException(`Unsupported dataset type: ${datasetType}`);
    }
  }

  // 1. Work Orders
  async processWorkOrders(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { workOrdersCreated: 0, errors: [] as string[] };
    const locationMap = new Map<string, string>();
    const assetMap = new Map<string, string>();

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const title = row['Title'] || row['Work Order Title'] || row['title'] || row['Name'];
        if (!title) {
          results.errors.push(`Row ${i + 2}: Missing Work Order Title`);
          continue;
        }

        const description = row['Description'] || row['description'] || null;

        // Normalize Priority
        let priority: Priority = Priority.MEDIUM;
        const prioRaw = String(row['Priority'] || row['priority'] || '').toUpperCase();
        if (prioRaw.includes('CRIT')) priority = Priority.CRITICAL;
        else if (prioRaw.includes('HIGH')) priority = Priority.HIGH;
        else if (prioRaw.includes('LOW')) priority = Priority.LOW;

        // Normalize Status
        let status: WorkOrderStatus = WorkOrderStatus.OPEN;
        const statusRaw = String(row['Status'] || row['status'] || '').toUpperCase();
        if (statusRaw.includes('PROG')) status = WorkOrderStatus.IN_PROGRESS;
        else if (statusRaw.includes('HOLD')) status = WorkOrderStatus.ON_HOLD;
        else if (statusRaw.includes('COMP')) status = WorkOrderStatus.COMPLETED;
        else if (statusRaw.includes('CLOSE')) status = WorkOrderStatus.CLOSED;

        // Maintenance Type
        let maintenanceType: MaintenanceType = MaintenanceType.REACTIVE;
        const typeRaw = String(row['Maintenance Type'] || row['Type'] || '').toUpperCase();
        if (typeRaw.includes('PREV')) maintenanceType = MaintenanceType.PREVENTIVE;
        else if (typeRaw.includes('CORR')) maintenanceType = MaintenanceType.CORRECTIVE;
        else if (typeRaw.includes('SAFE')) maintenanceType = MaintenanceType.SAFETY;

        // Due date & Estimated hours
        const dueDateRaw = row['Due Date'] || row['dueDate'];
        const dueDate = dueDateRaw ? new Date(dueDateRaw) : null;
        const estHoursRaw = row['Estimated Hours'] || row['estimatedHours'];
        const estimatedHours = estHoursRaw && !isNaN(Number(estHoursRaw)) ? Number(estHoursRaw) : null;

        // Location resolution
        const locName = row['Location'] || row['Location Name'] || row['location'];
        let locationId: string | null = null;
        if (locName) {
          if (locationMap.has(locName)) {
            locationId = locationMap.get(locName)!;
          } else {
            let loc = await this.prisma.location.findFirst({ where: { name: locName, organizationId } });
            if (!loc) {
              loc = await this.prisma.location.create({ data: { name: locName, organizationId } });
            }
            locationId = loc.id;
            locationMap.set(locName, locationId);
          }
        }

        // Asset resolution
        const assetName = row['Asset'] || row['Asset Name'] || row['asset'];
        let assetId: string | null = null;
        if (assetName) {
          if (assetMap.has(assetName)) {
            assetId = assetMap.get(assetName)!;
          } else {
            let asset = await this.prisma.asset.findFirst({ where: { name: assetName, organizationId } });
            if (!asset) {
              // Ensure we have a location for the asset
              const targetLocId = locationId || (await this.getOrCreateDefaultLocation(organizationId));
              asset = await this.prisma.asset.create({
                data: { name: assetName, locationId: targetLocId, organizationId },
              });
            }
            assetId = asset.id;
            assetMap.set(assetName, assetId);
          }
        }

        // Assigned user / team
        const assignedEmail = row['Assigned User'] || row['Assigned To'] || row['Email'];
        let assignedToId: string | null = null;
        if (assignedEmail) {
          const userOrg = await this.prisma.userOrganization.findFirst({
            where: { user: { email: String(assignedEmail).trim().toLowerCase() }, organizationId },
          });
          if (userOrg) assignedToId = userOrg.id;
        }

        const teamName = row['Assigned Team'] || row['Team'];
        let assignedTeamId: string | null = null;
        if (teamName) {
          const team = await this.prisma.team.findFirst({ where: { name: String(teamName).trim(), organizationId } });
          if (team) assignedTeamId = team.id;
        }

        const workOrderNo = await nextWorkOrderNo(this.prisma, organizationId);
        await this.prisma.workOrder.create({
          data: {
            workOrderNo,
            title,
            description,
            priority,
            status,
            maintenanceType,
            dueDate: dueDate && !isNaN(dueDate.getTime()) ? dueDate : null,
            estimatedHours,
            locationId,
            assetId,
            assignedToId,
            assignedTeamId,
            organizationId,
          },
        });

        results.workOrdersCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 2. Preventive Maintenance
  async processPreventiveMaintenance(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { pmSchedulesCreated: 0, errors: [] as string[] };
    const defaultAssetId = await this.getOrCreateDefaultAsset(organizationId);

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Title'] || row['Name'] || row['PM Title'] || row['title'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing PM Schedule Title`);
          continue;
        }

        const description = row['Description'] || row['description'] || null;

        // Resolve Asset (required by schema)
        const assetName = row['Asset'] || row['Asset Name'] || row['asset'];
        let assetId = defaultAssetId;
        if (assetName) {
          let asset = await this.prisma.asset.findFirst({ where: { name: assetName, organizationId } });
          if (!asset) {
            const locId = await this.getOrCreateDefaultLocation(organizationId);
            asset = await this.prisma.asset.create({ data: { name: assetName, locationId: locId, organizationId } });
          }
          assetId = asset.id;
        }

        // Location
        const locName = row['Location'] || row['Location Name'];
        let locationId: string | null = null;
        if (locName) {
          let loc = await this.prisma.location.findFirst({ where: { name: locName, organizationId } });
          if (!loc) loc = await this.prisma.location.create({ data: { name: locName, organizationId } });
          locationId = loc.id;
        }

        // Frequency
        let frequencyType: FrequencyType = FrequencyType.MONTHS;
        const freqTypeRaw = String(row['Frequency Type'] || '').toUpperCase();
        if (freqTypeRaw.includes('DAY')) frequencyType = FrequencyType.DAYS;
        else if (freqTypeRaw.includes('WEEK')) frequencyType = FrequencyType.WEEKS;
        else if (freqTypeRaw.includes('YEAR')) frequencyType = FrequencyType.YEARS;
        else if (freqTypeRaw.includes('METER')) frequencyType = FrequencyType.METER;

        const frequencyValue = Number(row['Frequency Value'] || row['Frequency'] || 1);
        const advanceNoticeDays = Number(row['Advance Notice Days'] || 7);

        // Priority
        let priority: Priority = Priority.MEDIUM;
        const prioRaw = String(row['Priority'] || '').toUpperCase();
        if (prioRaw.includes('CRIT')) priority = Priority.CRITICAL;
        else if (prioRaw.includes('HIGH')) priority = Priority.HIGH;
        else if (prioRaw.includes('LOW')) priority = Priority.LOW;

        await this.prisma.pMSchedule.create({
          data: {
            name,
            description,
            assetId,
            locationId,
            frequencyType,
            frequencyValue,
            advanceNoticeDays,
            priority,
            organizationId,
          },
        });

        results.pmSchedulesCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 3. Locations
  async processLocations(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { locationsCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Name'] || row['Location Name'] || row['name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Location Name`);
          continue;
        }

        const address = row['Address'] || row['address'] || null;
        const description = row['Description'] || row['description'] || null;

        // Type
        let type: LocationType = LocationType.SITE;
        const typeRaw = String(row['Type'] || '').toUpperCase();
        if (typeRaw.includes('BUILD')) type = LocationType.BUILDING;
        else if (typeRaw.includes('FLOOR')) type = LocationType.FLOOR;
        else if (typeRaw.includes('AREA')) type = LocationType.AREA;
        else if (typeRaw.includes('ROOM')) type = LocationType.ROOM;

        // Parent location
        const parentName = row['Parent Location'] || row['Parent'] || row['parent'];
        let parentId: string | null = null;
        if (parentName) {
          const parent = await this.prisma.location.findFirst({ where: { name: parentName, organizationId } });
          if (parent) parentId = parent.id;
        }

        const existing = await this.prisma.location.findFirst({ where: { name, organizationId } });
        if (existing) {
          await this.prisma.location.update({
            where: { id: existing.id },
            data: { address, description, type, parentId },
          });
        } else {
          await this.prisma.location.create({
            data: { name, address, description, type, parentId, organizationId },
          });
        }

        results.locationsCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 4. Assets
  async processAssets(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context missing');
    }

    const data = this.parseSpreadsheet(file);
    const results = { assetsCreated: 0, errors: [] as string[] };
    const locationMap = new Map<string, string>();

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Asset Name'] || row['asset name'] || row['Name'] || row['name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Asset Name`);
          continue;
        }

        let status: AssetStatus = AssetStatus.OPERATIONAL;
        const statusRaw = String(row['Status'] || row['status'] || 'OPERATIONAL').toUpperCase();
        if (statusRaw.includes('MAINT')) status = AssetStatus.MAINTENANCE;
        else if (statusRaw.includes('DOWN')) status = AssetStatus.DOWN;
        else if (statusRaw.includes('DECOM')) status = AssetStatus.DECOMMISSIONED;

        const locationName = row['Location Name'] || row['location name'] || row['Location'] || row['location'];
        const description = row['Description'] || row['description'] || null;
        const model = row['Model'] || row['model'] || null;
        const serialNumber = row['Serial Number'] || row['serial number'] || row['SerialNumber'] || null;
        const manufacturer = row['Manufacturer'] || row['manufacturer'] || row['Brand'] || null;
        const barcode = row['Barcode'] || row['barcode'] || row['QrCode'] || null;
        const category = row['Category'] || row['category'] || null;

        // Resolve Location Name
        let locationId: string | null = null;
        if (locationName) {
          if (locationMap.has(locationName)) {
            locationId = locationMap.get(locationName)!;
          } else {
            let location = await this.prisma.location.findFirst({ where: { name: locationName, organizationId } });
            if (!location) {
              location = await this.prisma.location.create({ data: { name: locationName, organizationId } });
            }
            locationId = location.id;
            locationMap.set(locationName, locationId);
          }
        }

        if (!locationId) {
          locationId = await this.getOrCreateDefaultLocation(organizationId);
        }

        await this.prisma.asset.create({
          data: {
            name,
            status,
            description,
            model,
            serialNumber,
            brand: manufacturer,
            barCode: barcode,
            category,
            locationId,
            organizationId,
          },
        });

        results.assetsCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 5. Parts
  async processParts(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { partsCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Part Name'] || row['Name'] || row['name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Part Name`);
          continue;
        }

        const partNumber = row['Part Number'] || row['partNumber'] || null;
        const description = row['Description'] || null;
        const category = row['Category'] || null;
        const quantity = Number(row['Quantity'] || 0);
        const minQuantity = Number(row['Min Quantity'] || 0);
        const cost = row['Cost'] && !isNaN(Number(row['Cost'])) ? Number(row['Cost']) : null;
        const barcode = row['Barcode'] || null;
        const binLocation = row['Area'] || row['Area / Bin'] || row['Bin Location'] || null;

        const locName = row['Location'] || row['Location Name'];
        let locationId: string | null = null;
        if (locName) {
          let loc = await this.prisma.location.findFirst({ where: { name: locName, organizationId } });
          if (!loc) loc = await this.prisma.location.create({ data: { name: locName, organizationId } });
          locationId = loc.id;
        }

        await this.prisma.part.create({
          data: {
            name,
            partNumber,
            description,
            category,
            quantity: isNaN(quantity) ? 0 : quantity,
            minQuantity: isNaN(minQuantity) ? 0 : minQuantity,
            cost,
            barcode,
            binLocation,
            locationId,
            organizationId,
          },
        });

        results.partsCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 6. Inventory
  async processInventory(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { inventoryCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const partName = row['Part Name'] || row['Part'] || row['Name'];
        if (!partName) {
          results.errors.push(`Row ${i + 2}: Missing Part Name`);
          continue;
        }

        // Find or create Part
        let part = await this.prisma.part.findFirst({ where: { name: partName, organizationId } });
        if (!part) {
          part = await this.prisma.part.create({
            data: { name: partName, organizationId },
          });
        }

        // Location
        const locName = row['Location'] || row['Location Name'];
        let locationId: string | null = null;
        if (locName) {
          let loc = await this.prisma.location.findFirst({ where: { name: locName, organizationId } });
          if (!loc) loc = await this.prisma.location.create({ data: { name: locName, organizationId } });
          locationId = loc.id;
        }

        const area = row['Area / Bin'] || row['Area'] || row['Bin'] || null;
        const availableQty = Number(row['Available Quantity'] || row['Quantity'] || 0);
        const minQty = Number(row['Min Quantity'] || 0);
        const cost = row['Cost'] && !isNaN(Number(row['Cost'])) ? Number(row['Cost']) : null;
        const barcode = row['Barcode'] || null;

        const existingLine = await this.prisma.inventoryLine.findFirst({
          where: { partId: part.id, locationId, organizationId },
        });

        if (existingLine) {
          await this.prisma.inventoryLine.update({
            where: { id: existingLine.id },
            data: { availableQty, minQty, cost, area, barcode },
          });
        } else {
          await this.prisma.inventoryLine.create({
            data: {
              partId: part.id,
              locationId,
              availableQty: isNaN(availableQty) ? 0 : availableQty,
              minQty: isNaN(minQty) ? 0 : minQty,
              cost,
              area,
              barcode,
              organizationId,
            },
          });
        }

        // Update Part overall quantity
        await this.prisma.part.update({
          where: { id: part.id },
          data: { quantity: { increment: isNaN(availableQty) ? 0 : availableQty } },
        });

        results.inventoryCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 7. Customers
  async processCustomers(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { customersCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Customer Name'] || row['Name'] || row['name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Customer Name`);
          continue;
        }

        const email = row['Email'] || null;
        const phone = row['Phone'] || null;
        const address = row['Address'] || null;
        const website = row['Website'] || null;
        const type = row['Type'] || null;
        const description = row['Description'] || null;
        const hourlyRate = row['Hourly Rate'] && !isNaN(Number(row['Hourly Rate'])) ? Number(row['Hourly Rate']) : null;

        await this.prisma.customer.create({
          data: {
            name,
            email,
            phone: phone ? String(phone) : null,
            address,
            website,
            type,
            description,
            hourlyRate,
            organizationId,
          },
        });

        results.customersCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 8. Providers (Vendors)
  async processProviders(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { providersCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Provider Name'] || row['Name'] || row['Vendor Name'] || row['Company'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Provider Name`);
          continue;
        }

        const contactName = row['Contact Name'] || null;
        const email = row['Email'] || null;
        const phone = row['Phone'] || null;
        const address = row['Address'] || null;
        const website = row['Website'] || null;
        const type = row['Type'] || null;
        const description = row['Description'] || null;
        const hourlyRate = row['Hourly Rate'] && !isNaN(Number(row['Hourly Rate'])) ? Number(row['Hourly Rate']) : null;

        await this.prisma.vendor.create({
          data: {
            name,
            contactName,
            email,
            phone: phone ? String(phone) : null,
            address,
            website,
            type,
            description,
            hourlyRate,
            organizationId,
          },
        });

        results.providersCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 9. Meters
  async processMeters(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { metersCreated: 0, errors: [] as string[] };
    const defaultAssetId = await this.getOrCreateDefaultAsset(organizationId);

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Meter Name'] || row['Name'] || row['name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Meter Name`);
          continue;
        }

        const unit = row['Unit'] || row['unit'] || 'Hours';
        const assetName = row['Asset Name'] || row['Asset'] || row['asset'];

        let assetId = defaultAssetId;
        if (assetName) {
          let asset = await this.prisma.asset.findFirst({ where: { name: assetName, organizationId } });
          if (!asset) {
            const locId = await this.getOrCreateDefaultLocation(organizationId);
            asset = await this.prisma.asset.create({ data: { name: assetName, locationId: locId, organizationId } });
          }
          assetId = asset.id;
        }

        const currentValue = Number(row['Current Value'] || 0);
        const frequency = Number(row['Frequency (Days)'] || row['Frequency'] || 1);

        const locName = row['Location Name'] || row['Location'];
        let locationId: string | null = null;
        if (locName) {
          let loc = await this.prisma.location.findFirst({ where: { name: locName, organizationId } });
          if (!loc) loc = await this.prisma.location.create({ data: { name: locName, organizationId } });
          locationId = loc.id;
        }

        await this.prisma.meter.create({
          data: {
            name,
            unit,
            assetId,
            currentValue: isNaN(currentValue) ? 0 : currentValue,
            frequency: isNaN(frequency) ? 1 : frequency,
            locationId,
            organizationId,
          },
        });

        results.metersCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 10. Meter Readings
  async processMeterReadings(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { meterReadingsCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const meterName = row['Meter Name'] || row['Meter'] || row['meter'];
        const valRaw = row['Reading Value'] || row['Value'] || row['value'];
        if (!meterName || valRaw === undefined || isNaN(Number(valRaw))) {
          results.errors.push(`Row ${i + 2}: Missing valid Meter Name or Reading Value`);
          continue;
        }

        let meter = await this.prisma.meter.findFirst({ where: { name: meterName, organizationId } });
        if (!meter) {
          const defaultAssetId = await this.getOrCreateDefaultAsset(organizationId);
          meter = await this.prisma.meter.create({
            data: { name: meterName, unit: 'Hours', assetId: defaultAssetId, organizationId },
          });
        }

        const value = Number(valRaw);
        const notes = row['Notes'] || row['notes'] || null;

        await this.prisma.meterReading.create({
          data: {
            meterId: meter.id,
            value,
            notes,
            organizationId,
          },
        });

        await this.prisma.meter.update({
          where: { id: meter.id },
          data: { currentValue: value },
        });

        results.meterReadingsCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 11. Meter Trigger
  async processMeterTriggers(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { meterTriggersCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const meterName = row['Meter Name'] || row['Meter'];
        const thresholdRaw = row['Threshold'] || row['threshold'];
        if (!meterName || thresholdRaw === undefined || isNaN(Number(thresholdRaw))) {
          results.errors.push(`Row ${i + 2}: Missing valid Meter Name or Threshold`);
          continue;
        }

        let meter = await this.prisma.meter.findFirst({ where: { name: meterName, organizationId } });
        if (!meter) {
          const defaultAssetId = await this.getOrCreateDefaultAsset(organizationId);
          meter = await this.prisma.meter.create({
            data: { name: meterName, unit: 'Hours', assetId: defaultAssetId, organizationId },
          });
        }

        const threshold = Number(thresholdRaw);
        const triggerPMRaw = String(row['Trigger PM'] || 'YES').toUpperCase();
        const triggerPM = triggerPMRaw === 'YES' || triggerPMRaw === 'TRUE' || triggerPMRaw === '1';

        await this.prisma.meter.update({
          where: { id: meter.id },
          data: { threshold, triggerPM },
        });

        results.meterTriggersCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 12. PM Templates (Legacy)
  async processPmTemplatesLegacy(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { pmTemplatesCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Template Title'] || row['Name'] || row['name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Template Title`);
          continue;
        }

        const description = row['Description'] || null;

        let frequencyType: FrequencyType = FrequencyType.MONTHS;
        const freqTypeRaw = String(row['Frequency Type'] || '').toUpperCase();
        if (freqTypeRaw.includes('DAY')) frequencyType = FrequencyType.DAYS;
        else if (freqTypeRaw.includes('WEEK')) frequencyType = FrequencyType.WEEKS;
        else if (freqTypeRaw.includes('YEAR')) frequencyType = FrequencyType.YEARS;

        const frequencyValue = Number(row['Frequency Value'] || row['Frequency'] || 1);

        const chkTitle = row['Checklist Title'] || row['Checklist'];
        let checklistId: string | null = null;
        if (chkTitle) {
          const chk = await this.prisma.checklist.findFirst({ where: { title: chkTitle, organizationId } });
          if (chk) checklistId = chk.id;
        }

        await this.prisma.pMScheduleTemplate.create({
          data: {
            name,
            description,
            frequencyType,
            frequencyValue: isNaN(frequencyValue) ? 1 : frequencyValue,
            checklistId,
            organizationId,
          },
        });

        results.pmTemplatesCreated++;
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // 13. PM Schedules (Legacy)
  async processPmSchedulesLegacy(file: Express.Multer.File) {
    // Routes directly to processPreventiveMaintenance
    return this.processPreventiveMaintenance(file);
  }

  // 14. Checklists
  async processChecklists(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context missing');
    }

    const data = this.parseSpreadsheet(file);
    const results = { checklistsCreated: 0, errors: [] as string[] };

    const checklistGroups = new Map<string, { description: string; items: any[] }>();

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const titleRaw =
        row['Checklist Title'] ||
        row['checklist title'] ||
        row['Title'] ||
        row['title'] ||
        row['Template Name'] ||
        row['Name'] ||
        row['name'];
      if (!titleRaw) {
        results.errors.push(`Row ${i + 2} skipped: Missing Checklist Title`);
        continue;
      }
      const title = String(titleRaw);

      const descRaw = row['Description'] || row['description'] || row['Template Description'];
      const description = descRaw ? String(descRaw) : '';

      const taskRaw =
        row['Task'] ||
        row['task'] ||
        row['Task Name'] ||
        row['Item Name'] ||
        row['item name'] ||
        row['Name'] ||
        row['name'];
      const task = taskRaw ? String(taskRaw) : '';

      let type = String(
        row['Type'] || row['type'] || row['Item Type'] || row['item type'] || 'CHECKBOX',
      ).toUpperCase();
      if (type === 'MULTIPLE_CHOICE') type = 'SELECT';
      if (!['CHECKBOX', 'TEXT_INPUT', 'NUMBER', 'METER_READING', 'PASS_FAIL', 'SELECT'].includes(type)) {
        type = 'CHECKBOX';
      }

      let isRequired = false;
      const reqVal = String(row['Required'] || row['required'] || 'false').toLowerCase();
      if (['true', 'yes', '1', 'y'].includes(reqVal)) {
        isRequired = true;
      }

      if (!checklistGroups.has(title)) {
        checklistGroups.set(title, { description, items: [] });
      }

      if (task) {
        checklistGroups.get(title)!.items.push({
          task,
          dataType: type,
          isRequired,
          order: checklistGroups.get(title)!.items.length,
        });
      }
    }

    for (const [title, groupData] of checklistGroups.entries()) {
      try {
        await this.prisma.checklist.create({
          data: {
            title,
            description: groupData.description,
            organizationId,
            items: {
              create: groupData.items,
            },
          },
        });
        results.checklistsCreated++;
      } catch (err: any) {
        results.errors.push(`Error creating checklist "${title}": ${err.message}`);
      }
    }

    return results;
  }

  // 15. People & Teams
  async processTeamsAndPersonnel(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) {
      throw new BadRequestException('Organization context missing');
    }

    const data = this.parseSpreadsheet(file);
    const results = {
      teamsCreated: 0,
      usersCreated: 0,
      errors: [] as string[],
    };

    const teamMap = new Map<string, string>();

    for (const row of data) {
      try {
        const firstName = row['First Name'] || row['firstName'] || '';
        const lastName = row['Last Name'] || row['lastName'] || '';
        const name = row['Name'] || row['name'] || (firstName ? `${firstName} ${lastName}`.trim() : '');
        const email = row['Email'] || row['email'];
        const roleStr = (row['Account Type'] || row['accountType'] || row['Role'] || row['role'] || 'TECHNICIAN').toUpperCase();
        const phone = row['Phone Number'] || row['phone'] || row['Phone'];
        const jobTitle = row['Job Title'] || row['jobTitle'];
        const hourlyRate = row['Rate'] || row['rate'] || row['Hourly Rate'];
        const teamName = row['Team IDs'] || row['Team'] || row['team'];

        if (!name || !email) {
          results.errors.push(`Row skipped: Missing name or email`);
          continue;
        }

        // 1. Ensure Team exists
        let teamId: string | null = null;
        if (teamName) {
          if (teamMap.has(teamName)) {
            teamId = teamMap.get(teamName)!;
          } else {
            let team = await this.prisma.team.findFirst({
              where: { name: teamName, organizationId },
            });

            if (!team) {
              team = await this.prisma.team.create({
                data: {
                  name: teamName,
                  organizationId,
                },
              });
              results.teamsCreated++;
            }
            teamId = (team as any).id;
            if (teamId) teamMap.set(teamName, teamId);
          }
        }

        // 2. Ensure User exists and is in Org
        let user = await this.prisma.user.findUnique({
          where: { email },
        });

        if (!user) {
          user = await this.prisma.user.create({
            data: {
              email,
              name,
              firstName: firstName || null,
              lastName: lastName || null,
              phone: phone ? String(phone) : null,
              jobTitle: jobTitle || null,
              password: '$2b$10$Ep993Wz6F5B/Yp7P9m6Rve/4V1JpL1pL1pL1pL1pL1pL1pL1pL1pL', // Default hash for 'password123'
            },
          });
        } else {
          await this.prisma.user.update({
            where: { id: user.id },
            data: {
              name: name || user.name,
              firstName: firstName || user.firstName,
              lastName: lastName || user.lastName,
              phone: phone ? String(phone) : user.phone,
              jobTitle: jobTitle || user.jobTitle,
            },
          });
        }

        let userOrg = await this.prisma.userOrganization.findFirst({
          where: { userId: user.id, organizationId },
        });

        if (!userOrg) {
          let roleName: string = SystemRole.TECHNICIAN;
          const normalizedRole = roleStr.toLowerCase();

          if (normalizedRole.includes('admin')) {
            roleName = SystemRole.ADMIN;
          } else if (normalizedRole.includes('manager')) {
            roleName = SystemRole.MANAGER;
          } else if (normalizedRole.includes('requester')) {
            roleName = SystemRole.REQUESTER;
          } else if (normalizedRole.includes('view')) {
            roleName = SystemRole.VIEW_ONLY;
          }

          // The app roles are matched by their exact name first.
          const appRoleName = APP_ROLE_NAMES.find(
            (name) => name.toLowerCase() === normalizedRole.trim(),
          );
          const role = await this.prisma.role.findFirst({
            where: appRoleName
              ? {
                  name: { equals: appRoleName, mode: 'insensitive' },
                  organizationId,
                }
              : { name: roleName, organizationId },
          });

          userOrg = await this.prisma.userOrganization.create({
            data: {
              organizationId,
              userId: user.id,
              roleId: role?.id || 'UNKNOWN',
              hourlyRate: hourlyRate && !isNaN(Number(hourlyRate)) ? Number(hourlyRate) : undefined,
            },
          });
          results.usersCreated++;
        } else if (hourlyRate && !isNaN(Number(hourlyRate))) {
          await this.prisma.userOrganization.update({
            where: { id: userOrg.id },
            data: {
              hourlyRate: Number(hourlyRate),
            },
          });
        }

        // 3. Assign User to Team if provided
        if (teamId) {
          const teamUser = await this.prisma.usersOnTeams.findUnique({
            where: {
              userOrgId_teamId: {
                userOrgId: userOrg.id,
                teamId,
              },
            },
          });

          if (!teamUser) {
            await this.prisma.usersOnTeams.create({
              data: {
                teamId,
                userOrgId: userOrg.id,
              },
            });
          }
        }

        // 4. Assign Locations if provided (strict tenant isolation)
        const locNamesRaw =
          row['Location Names'] ||
          row['Location'] ||
          row['Locations'] ||
          row['Location Based User Location IDs'];
        if (locNamesRaw) {
          const locNames = String(locNamesRaw)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          if (locNames.length > 0) {
            const tenantLocations = await this.prisma.location.findMany({
              where: {
                name: { in: locNames },
                organizationId, // STRICT: only locations within the tenant's organization!
              },
            });
            if (tenantLocations.length > 0) {
              await this.prisma.userOrganization.update({
                where: { id: userOrg.id },
                data: {
                  locationRefs: {
                    connect: tenantLocations.map((l) => ({ id: l.id })),
                  },
                },
              });
            }
          }
        }
      } catch (err: any) {
        results.errors.push(`Error processing row: ${err.message}`);
      }
    }

    return results;
  }

  // 16. Teams
  async processTeams(file: Express.Multer.File) {
    const organizationId = TenancyContext.organizationId;
    if (!organizationId) throw new BadRequestException('Organization context missing');

    const data = this.parseSpreadsheet(file);
    const results = { teamsCreated: 0, errors: [] as string[] };

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const name = row['Team Name'] || row['Team'] || row['Name'];
        if (!name) {
          results.errors.push(`Row ${i + 2}: Missing Team Name`);
          continue;
        }

        const description = row['Description'] || null;
        let team = await this.prisma.team.findFirst({ where: { name, organizationId } });
        if (!team) {
          team = await this.prisma.team.create({ data: { name, description, organizationId } });
          results.teamsCreated++;
        }

        // Link members if specified
        const memberEmails = row['Member Emails'] || row['Members'] || row['Emails'];
        if (memberEmails) {
          const emails = String(memberEmails).split(',').map((e) => e.trim().toLowerCase());
          for (const email of emails) {
            const userOrg = await this.prisma.userOrganization.findFirst({
              where: { user: { email }, organizationId },
            });
            if (userOrg) {
              await this.prisma.usersOnTeams.upsert({
                where: { userOrgId_teamId: { userOrgId: userOrg.id, teamId: team.id } },
                create: { userOrgId: userOrg.id, teamId: team.id },
                update: {},
              });
            }
          }
        }
      } catch (err: any) {
        results.errors.push(`Row ${i + 2} skipped: ${err.message}`);
      }
    }

    return results;
  }

  // --- Helpers ---
  private async getOrCreateDefaultLocation(organizationId: string): Promise<string> {
    const existing = await this.prisma.location.findFirst({ where: { organizationId } });
    if (existing) return existing.id;
    const created = await this.prisma.location.create({
      data: { name: 'Main Facility', organizationId },
    });
    return created.id;
  }

  private async getOrCreateDefaultAsset(organizationId: string): Promise<string> {
    const existing = await this.prisma.asset.findFirst({ where: { organizationId } });
    if (existing) return existing.id;
    const locId = await this.getOrCreateDefaultLocation(organizationId);
    const created = await this.prisma.asset.create({
      data: { name: 'General Facility Asset', locationId: locId, organizationId },
    });
    return created.id;
  }

  // --- Templates & Exports ---
  async generateTemplateForDataSet(dataset: string): Promise<Buffer> {
    const key = this.normalizeKey(dataset);
    let data: any[] = [];
    let sheetName = 'Template';

    switch (key) {
      case 'workorders':
      case 'workorder':
        sheetName = 'Work Orders Template';
        data = [
          {
            Title: 'HVAC Filter Replacement',
            Description: 'Quarterly air filter replacement on Main Rooftop unit',
            Priority: 'Medium',
            Status: 'Open',
            'Maintenance Type': 'Preventive',
            Location: 'Building A',
            Asset: 'Main Rooftop HVAC',
            'Assigned User': 'technician@example.com',
            'Assigned Team': 'Maintenance Alpha',
            'Due Date': '2026-11-01',
            'Estimated Hours': 2.5,
          },
          {
            Title: 'Conveyor Motor Inspection',
            Description: 'Check temperature and vibration',
            Priority: 'High',
            Status: 'Open',
            'Maintenance Type': 'Reactive',
            Location: 'Warehouse 1',
            Asset: 'Packaging Conveyor',
            'Assigned User': 'technician@example.com',
            'Assigned Team': 'Mechanical Team',
            'Due Date': '2026-11-05',
            'Estimated Hours': 1.0,
          },
        ];
        break;

      case 'preventivemaintenance':
      case 'pm':
      case 'pmscheduleslegacy':
        sheetName = 'Preventive Maintenance Template';
        data = [
          {
            Title: 'Monthly Compressor Lubrication',
            Description: 'Apply ISO 68 lubricant to compressor bearings',
            Asset: 'Air Compressor #1',
            Location: 'Central Plant',
            Priority: 'Medium',
            'Frequency Type': 'Months',
            'Frequency Value': 1,
            'Advance Notice Days': 7,
          },
        ];
        break;

      case 'locations':
      case 'location':
        sheetName = 'Locations Template';
        data = [
          {
            Name: 'Building A',
            Address: '100 Industrial Parkway, Austin, TX',
            Description: 'Primary manufacturing and offices facility',
            Type: 'Site',
            'Parent Location': '',
          },
          {
            Name: 'Building A - 1st Floor',
            Address: '100 Industrial Parkway, Floor 1',
            Description: 'Assembly lines and clean rooms',
            Type: 'Floor',
            'Parent Location': 'Building A',
          },
        ];
        break;

      case 'assets':
      case 'asset':
        sheetName = 'Assets Template';
        data = [
          {
            'Asset Name': 'Main Rooftop HVAC',
            'Location Name': 'Building A',
            Model: 'Carrier 50TCQ',
            'Serial Number': 'SN-8837192',
            Manufacturer: 'Carrier',
            Barcode: 'AST-HVAC-001',
            Category: 'HVAC',
            Status: 'OPERATIONAL',
            Description: '20-ton commercial rooftop unit',
          },
        ];
        break;

      case 'parts':
      case 'part':
        sheetName = 'Parts Template';
        data = [
          {
            'Part Name': 'HEPA Air Filter 24x24x2',
            'Part Number': 'FLT-HP-2424',
            Description: 'Standard pleated HEPA filter',
            Category: 'Filters',
            Quantity: 25,
            'Min Quantity': 5,
            Cost: 18.5,
            Barcode: 'PRT-FLT-001',
            Location: 'Building A',
            Area: 'Shelf B-3',
          },
        ];
        break;

      case 'inventory':
      case 'inventorylines':
        sheetName = 'Inventory Template';
        data = [
          {
            'Part Name': 'HEPA Air Filter 24x24x2',
            Location: 'Building A',
            'Area / Bin': 'Shelf B-3',
            'Available Quantity': 25,
            'Min Quantity': 5,
            Cost: 18.5,
            Barcode: 'INV-001',
          },
        ];
        break;

      case 'customers':
      case 'customer':
        sheetName = 'Customers Template';
        data = [
          {
            'Customer Name': 'Acme Manufacturing Corp',
            'Contact Name': 'Robert Johnson',
            Email: 'r.johnson@acmemfg.com',
            Phone: '+1 555-4010',
            Address: '500 Enterprise Way, Dallas, TX',
            Type: 'Commercial',
            'Hourly Rate': 85.0,
            Description: 'Tier-1 client',
          },
        ];
        break;

      case 'providers':
      case 'provider':
      case 'vendors':
      case 'vendor':
        sheetName = 'Providers Template';
        data = [
          {
            'Provider Name': 'Apex Mechanical Contractors',
            'Contact Name': 'Sarah Connor',
            Email: 'service@apexmech.com',
            Phone: '+1 555-8822',
            Address: '12 Commercial Blvd, Houston, TX',
            Type: 'HVAC & Mechanical',
            'Hourly Rate': 110.0,
            Description: 'Chillers and boilers emergency service provider',
          },
        ];
        break;

      case 'meters':
      case 'meter':
        sheetName = 'Meters Template';
        data = [
          {
            'Meter Name': 'Generator Operating Hours',
            Unit: 'Hours',
            'Asset Name': 'Backup Generator A',
            'Current Value': 450,
            'Frequency (Days)': 7,
            'Location Name': 'Central Plant',
          },
        ];
        break;

      case 'meterreadings':
      case 'meterreading':
        sheetName = 'Meter Readings Template';
        data = [
          {
            'Meter Name': 'Generator Operating Hours',
            'Reading Value': 462.5,
            'Recorded By': 'john.doe@example.com',
            Notes: 'Weekly routine reading',
          },
        ];
        break;

      case 'metertrigger':
      case 'metertriggers':
        sheetName = 'Meter Trigger Template';
        data = [
          {
            'Meter Name': 'Generator Operating Hours',
            Threshold: 500,
            'Trigger PM': 'YES',
            'Work Order Title': '500-Hour Generator Maintenance',
          },
        ];
        break;

      case 'pmtemplateslegacy':
      case 'pmtemplates':
        sheetName = 'PM Templates Template';
        data = [
          {
            'Template Title': 'Quarterly Chiller Inspection',
            Description: 'Comprehensive inspection of compressors and coils',
            'Frequency Type': 'Months',
            'Frequency Value': 3,
            'Checklist Title': 'Monthly HVAC Inspection',
          },
        ];
        break;

      case 'checklists':
      case 'checklist':
        return this.generateChecklistsTemplate();

      case 'teams':
      case 'team':
        sheetName = 'Teams Template';
        data = [
          {
            'Team Name': 'Maintenance Alpha',
            Description: 'Electrical and mechanical rapid response team',
            'Member Emails': 'john.doe@example.com, jane.smith@example.com',
          },
        ];
        break;

      case 'people':
      case 'person':
      case 'personnel':
      default:
        return this.generateTemplate(); // Default People template
    }

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async generateExportForDataSet(dataset: string): Promise<Buffer> {
    const organizationId = TenancyContext.organizationId;
    const key = this.normalizeKey(dataset);
    let data: any[] = [];
    let sheetName = 'Export';

    switch (key) {
      case 'workorders':
      case 'workorder':
        sheetName = 'Work Orders';
        const wos = await this.prisma.workOrder.findMany({
          where: { organizationId },
          include: { location: true, asset: true, assignedTo: { include: { user: true } }, assignedTeam: true },
        });
        data = wos.map((w) => ({
          'Work Order #': w.workOrderNo,
          Title: w.title,
          Status: w.status,
          Priority: w.priority,
          Type: w.maintenanceType,
          Location: w.location?.name || '',
          Asset: w.asset?.name || '',
          'Assigned To': w.assignedTo?.user?.name || '',
          Team: w.assignedTeam?.name || '',
          'Due Date': w.dueDate ? w.dueDate.toISOString().split('T')[0] : '',
        }));
        break;

      case 'preventivemaintenance':
      case 'pm':
      case 'pmscheduleslegacy':
        sheetName = 'Preventive Maintenance';
        const pms = await this.prisma.pMSchedule.findMany({
          where: { organizationId },
          include: { asset: true, location: true },
        });
        data = pms.map((p) => ({
          Title: p.name,
          Asset: p.asset?.name || '',
          Location: p.location?.name || '',
          Priority: p.priority,
          'Frequency Type': p.frequencyType,
          'Frequency Value': p.frequencyValue,
          Status: p.status,
        }));
        break;

      case 'locations':
      case 'location':
        sheetName = 'Locations';
        const locs = await this.prisma.location.findMany({
          where: { organizationId },
          include: { parent: true },
        });
        data = locs.map((l) => ({
          Name: l.name,
          Address: l.address || '',
          Type: l.type,
          'Parent Location': l.parent?.name || '',
          Status: l.status,
        }));
        break;

      case 'assets':
      case 'asset':
        sheetName = 'Assets';
        const assets = await this.prisma.asset.findMany({
          where: { organizationId },
          include: { location: true },
        });
        data = assets.map((a) => ({
          'Asset Name': a.name,
          Location: a.location?.name || '',
          Model: a.model || '',
          'Serial Number': a.serialNumber || '',
          Brand: a.brand || '',
          Barcode: a.barCode || '',
          Category: a.category || '',
          Status: a.status,
        }));
        break;

      case 'parts':
      case 'part':
        sheetName = 'Parts';
        const parts = await this.prisma.part.findMany({
          where: { organizationId },
          include: { location: true },
        });
        data = parts.map((p) => ({
          'Part Name': p.name,
          'Part Number': p.partNumber || '',
          Category: p.category || '',
          Quantity: p.quantity,
          'Min Quantity': p.minQuantity,
          Cost: p.cost ? Number(p.cost) : '',
          Barcode: p.barcode || '',
          Location: p.location?.name || '',
        }));
        break;

      case 'inventory':
      case 'inventorylines':
        sheetName = 'Inventory';
        const inv = await this.prisma.inventoryLine.findMany({
          where: { organizationId },
          include: { part: true, location: true },
        });
        data = inv.map((i) => ({
          'Part Name': i.part?.name || '',
          Location: i.location?.name || '',
          Area: i.area || '',
          'Available Quantity': i.availableQty,
          'Min Quantity': i.minQty,
          Cost: i.cost ? Number(i.cost) : '',
        }));
        break;

      case 'customers':
      case 'customer':
        sheetName = 'Customers';
        const custs = await this.prisma.customer.findMany({ where: { organizationId } });
        data = custs.map((c) => ({
          Name: c.name,
          Email: c.email || '',
          Phone: c.phone || '',
          Address: c.address || '',
          Type: c.type || '',
          'Hourly Rate': c.hourlyRate ? Number(c.hourlyRate) : '',
        }));
        break;

      case 'providers':
      case 'provider':
      case 'vendors':
      case 'vendor':
        sheetName = 'Providers';
        const vends = await this.prisma.vendor.findMany({ where: { organizationId } });
        data = vends.map((v) => ({
          Name: v.name,
          'Contact Name': v.contactName || '',
          Email: v.email || '',
          Phone: v.phone || '',
          Address: v.address || '',
          Type: v.type || '',
          'Hourly Rate': v.hourlyRate ? Number(v.hourlyRate) : '',
        }));
        break;

      case 'meters':
      case 'meter':
        sheetName = 'Meters';
        const meters = await this.prisma.meter.findMany({
          where: { organizationId },
          include: { asset: true, location: true },
        });
        data = meters.map((m) => ({
          Name: m.name,
          Unit: m.unit,
          Asset: m.asset?.name || '',
          'Current Value': m.currentValue ? Number(m.currentValue) : 0,
          Frequency: m.frequency,
          Location: m.location?.name || '',
        }));
        break;

      case 'meterreadings':
      case 'meterreading':
        sheetName = 'Meter Readings';
        const mreadings = await this.prisma.meterReading.findMany({
          where: { organizationId },
          include: { meter: true },
        });
        data = mreadings.map((r) => ({
          Meter: r.meter?.name || '',
          Value: Number(r.value),
          Notes: r.notes || '',
          Date: r.createdAt.toISOString().split('T')[0],
        }));
        break;

      case 'metertrigger':
      case 'metertriggers':
        sheetName = 'Meter Triggers';
        const mtrigs = await this.prisma.meter.findMany({
          where: { organizationId, threshold: { not: null } },
          include: { asset: true },
        });
        data = mtrigs.map((m) => ({
          Meter: m.name,
          Asset: m.asset?.name || '',
          'Current Value': m.currentValue ? Number(m.currentValue) : 0,
          Threshold: m.threshold ? Number(m.threshold) : '',
          'Trigger PM': m.triggerPM ? 'YES' : 'NO',
        }));
        break;

      case 'pmtemplateslegacy':
      case 'pmtemplates':
        sheetName = 'PM Templates';
        const pmtemps = await this.prisma.pMScheduleTemplate.findMany({ where: { organizationId } });
        data = pmtemps.map((t) => ({
          Title: t.name,
          Description: t.description || '',
          'Frequency Type': t.frequencyType,
          'Frequency Value': t.frequencyValue,
        }));
        break;

      case 'checklists':
      case 'checklist':
        sheetName = 'Checklists';
        const chks = await this.prisma.checklist.findMany({
          where: { organizationId },
          include: { items: true },
        });
        chks.forEach((c) => {
          if (c.items && c.items.length > 0) {
            c.items.forEach((item) => {
              data.push({
                'Checklist Title': c.title,
                Description: c.description || '',
                Task: item.task,
                Type: item.dataType,
                Required: item.isRequired ? 'YES' : 'NO',
              });
            });
          } else {
            data.push({
              'Checklist Title': c.title,
              Description: c.description || '',
              Task: '',
              Type: 'CHECKBOX',
              Required: 'NO',
            });
          }
        });
        break;

      case 'teams':
      case 'team':
        return this.generateTeamsExport();

      case 'people':
      case 'person':
      case 'personnel':
      default:
        sheetName = 'People';
        const seesRates = TenancyContext.hasPermission('users.manage');
        const users = await this.prisma.userOrganization.findMany({
          where: { organizationId },
          omit: { hourlyRate: !seesRates, companyRate: !seesRates },
          include: {
            user: true,
            role: true,
            teams: { include: { team: true } },
            locationRefs: true,
          },
        });
        data = users.map((u) => {
          const locNames = u.locationRefs?.map((l: any) => l.name).filter(Boolean).join(', ') || '';
          const isLocationBased = u.locationRefs && u.locationRefs.length > 0 ? 'TRUE' : 'FALSE';
          const status = u.deletedAt ? 'Inactive' : (u.user?.isActive ? 'Active' : 'Inactive');
          return {
            ID: u.id,
            'First Name': u.user.firstName || '',
            'Last Name': u.user.lastName || '',
            Status: status,
            'Account Type': u.role?.name || 'Technician',
            Rate: u.hourlyRate ? Number(u.hourlyRate) : '',
            Email: u.user.email,
            'Team IDs': u.teams?.map((t: any) => t.team?.name).filter(Boolean).join(', ') || '',
            'Phone Number': u.user.phone || '',
            'Job Title': u.user.jobTitle || '',
            Company: '',
            'Is Location Based': isLocationBased,
            'Location Based User': isLocationBased,
            'Location Names': locNames,
          };
        });
        break;
    }

    if (data.length === 0) {
      data = [{ Message: 'No records found in this organization' }];
    }

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  // Legacy backwards-compatible methods
  async generateTemplate(): Promise<Buffer> {
    const data = [
      {
        ID: '',
        'First Name': 'John',
        'Last Name': 'Doe',
        Status: 'Active',
        'Account Type': 'Technician',
        Rate: 45.0,
        Email: 'john.doe@organization.com',
        'Team IDs': 'Maintenance Alpha',
        'Phone Number': '+1 555-0101',
        'Job Title': 'HVAC Technician',
        Company: 'Acme Services',
        'Is Location Based': 'FALSE',
        'Location Based User': 'FALSE',
        'Location Names': 'Facility A',
      },
      {
        ID: '',
        'First Name': 'Jane',
        'Last Name': 'Smith',
        Status: 'Active',
        'Account Type': 'Administrator',
        Rate: 65.0,
        Email: 'jane.smith@organization.com',
        'Team IDs': 'Leadership',
        'Phone Number': '+1 555-0102',
        'Job Title': 'Maintenance Manager',
        Company: 'Acme Services',
        'Is Location Based': 'TRUE',
        'Location Based User': 'TRUE',
        'Location Names': 'Headquarters',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'People Template');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async generateTeamsExport(): Promise<Buffer> {
    const organizationId = TenancyContext.organizationId;
    const teams = await this.prisma.team.findMany({
      where: { organizationId },
      include: {
        users: {
          include: {
            userOrg: {
              include: {
                user: true,
                role: true,
              },
            },
          },
        },
      },
    });

    const exportData: any[] = [];
    teams.forEach((team: any) => {
      if (team.users && team.users.length > 0) {
        team.users.forEach((tu: any) => {
          exportData.push({
            Team: team.name,
            'Team Description': team.description || '',
            'Member Name': tu.userOrg?.user?.name || 'Unknown',
            'Member Email': tu.userOrg?.user?.email || 'Unknown',
            Role: tu.userOrg?.role?.name || SystemRole.TECHNICIAN,
            'Joined Team': tu.assignedAt ? new Date(tu.assignedAt).toLocaleDateString() : '',
          });
        });
      } else {
        exportData.push({
          Team: team.name,
          'Team Description': team.description || '',
          'Member Name': 'No members',
          'Member Email': '',
          Role: '',
          'Joined Team': '',
        });
      }
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Organization Teams');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async generateChecklistsTemplate(): Promise<Buffer> {
    const exportData = [
      {
        'Checklist Title': 'Monthly HVAC Inspection',
        Description: 'Routine check of all HVAC systems',
        Task: 'Inspect air filters',
        Type: 'PASS_FAIL',
        Required: 'YES',
      },
      {
        'Checklist Title': 'Monthly HVAC Inspection',
        Description: 'Routine check of all HVAC systems',
        Task: 'Record refrigerant pressure',
        Type: 'METER_READING',
        Required: 'YES',
      },
      {
        'Checklist Title': 'Monthly HVAC Inspection',
        Description: 'Routine check of all HVAC systems',
        Task: 'Clean condensate drain',
        Type: 'CHECKBOX',
        Required: 'NO',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Checklists Import Template');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }
}
