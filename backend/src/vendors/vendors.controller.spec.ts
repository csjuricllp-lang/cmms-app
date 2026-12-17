import { BadRequestException } from '@nestjs/common';
import { VendorsController } from './vendors.controller';

describe('VendorsController', () => {
  const vendorsService = { getContact: jest.fn(), bulkRemove: jest.fn() };
  const mailService = { sendVendorMessage: jest.fn() };
  const controller = new VendorsController(vendorsService as any, {} as any, mailService as any);

  beforeEach(() => jest.clearAllMocks());

  it('will not email a provider that has no email address', async () => {
    vendorsService.getContact.mockResolvedValue({ id: 'v1', name: 'Acme', email: null });
    await expect(
      controller.contactVendor({ user: {} }, 'v1', { subject: 'Hi', message: 'Hello' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mailService.sendVendorMessage).not.toHaveBeenCalled();
  });

  it('says whether the email actually went out', async () => {
    vendorsService.getContact.mockResolvedValue({ id: 'v1', name: 'Acme', email: 'a@acme.test' });
    mailService.sendVendorMessage.mockResolvedValue(false);
    const result = await controller.contactVendor({ user: { email: 'me@co.test' } }, 'v1', { subject: 'Hi', message: 'Hello' });
    expect(result).toEqual({ success: true, delivered: false, to: 'a@acme.test' });
    expect(mailService.sendVendorMessage).toHaveBeenCalledWith('a@acme.test', 'Acme', 'Hi', 'Hello', 'me@co.test');
  });

  it('rejects a malformed bulk delete', async () => {
    await expect(controller.bulkDelete('nope' as any)).rejects.toBeInstanceOf(BadRequestException);
  });
});
