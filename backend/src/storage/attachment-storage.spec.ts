import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { NotFoundException } from '@nestjs/common';
import { deleteAttachment, readAttachment, storeAttachment } from './attachment-storage';

describe('attachment storage', () => {
  let directory: string;
  const previousDirectory = process.env.UPLOAD_DIR;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'rodic-attachments-'));
    process.env.UPLOAD_DIR = directory;
  });

  afterEach(async () => {
    if (previousDirectory === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previousDirectory;
    await fs.promises.rm(directory, { recursive: true, force: true });
  });

  it('stores, reads, and removes local development attachments', async () => {
    const file = {
      buffer: Buffer.from('attachment contents'),
      originalname: 'evidence.txt',
      mimetype: 'text/plain',
      size: 19,
    };

    const reference = await storeAttachment(file, true);
    expect(reference).toMatch(/^local:/);
    await expect(readAttachment(reference)).resolves.toEqual(file.buffer);
    await deleteAttachment(reference);
    await expect(readAttachment(reference)).rejects.toThrow(NotFoundException);
  });
});
