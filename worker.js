import Queue from 'bull';
import { promises as fs } from 'fs';
import imageThumbnail from 'image-thumbnail';
import dbClient, { toObjectId } from './utils/db';

const THUMBNAIL_WIDTHS = [500, 250, 100];

const fileQueue = new Queue('fileQueue');

fileQueue.process(async (job) => {
  const { fileId, userId } = job.data;

  if (!fileId) {
    throw new Error('Missing fileId');
  }
  if (!userId) {
    throw new Error('Missing userId');
  }

  await dbClient.ready;

  const fileObjectId = toObjectId(fileId);
  const userObjectId = toObjectId(userId);
  const file = fileObjectId && userObjectId
    ? await dbClient.filesCollection().findOne({ _id: fileObjectId, userId: userObjectId })
    : null;

  if (!file) {
    throw new Error('File not found');
  }

  await Promise.all(THUMBNAIL_WIDTHS.map(async (width) => {
    const thumbnail = await imageThumbnail(file.localPath, { width });
    await fs.writeFile(`${file.localPath}_${width}`, thumbnail);
  }));
});

fileQueue.on('failed', (job, err) => {
  console.log(`Thumbnail job ${job.id} failed: ${err.message}`);
});

fileQueue.on('completed', (job) => {
  console.log(`Thumbnail job ${job.id} completed`);
});
