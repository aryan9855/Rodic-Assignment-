import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { NotFoundException } from '@nestjs/common';

export interface AttachmentUpload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

function uploadDirectory(): string {
  if (process.env.UPLOAD_DIR) return path.resolve(process.env.UPLOAD_DIR);
  const rootCandidate = path.resolve(process.cwd(), 'backend');
  return fs.existsSync(rootCandidate)
    ? path.resolve(process.cwd(), 'uploads')
    : path.resolve(process.cwd(), '../uploads');
}

export async function storeAttachment(file: AttachmentUpload, _isInternal: boolean): Promise<string> {
  const dir = uploadDirectory();
  await fs.promises.mkdir(dir, { recursive: true });
  const filename = randomUUID();
  await fs.promises.writeFile(path.join(dir, filename), file.buffer);
  return `local:${filename}`;
}

export async function readAttachment(reference: string): Promise<Buffer> {
  const separator = reference.indexOf(':');
  const provider = separator === -1 ? 'local' : reference.slice(0, separator);
  const key = separator === -1 ? reference : reference.slice(separator + 1);

  if (provider !== 'local') throw new Error(`Unsupported attachment storage reference: ${provider}`);
  const filename = path.basename(key);
  try {
    return await fs.promises.readFile(path.join(uploadDirectory(), filename));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new NotFoundException('Attachment file not found');
    }
    throw error;
  }
}

export async function deleteAttachment(reference: string): Promise<void> {
  const separator = reference.indexOf(':');
  const provider = separator === -1 ? 'local' : reference.slice(0, separator);
  const key = separator === -1 ? reference : reference.slice(separator + 1);

  if (provider !== 'local') throw new Error(`Unsupported attachment storage reference: ${provider}`);
  await fs.promises.rm(path.join(uploadDirectory(), path.basename(key)), { force: true });
}
