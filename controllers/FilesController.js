import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import mime from 'mime-types';
import Queue from 'bull';
import dbClient, { toObjectId } from '../utils/db';
import getUserFromToken from '../utils/auth';

const ACCEPTED_TYPES = ['folder', 'file', 'image'];
const PAGE_SIZE = 20;
const THUMBNAIL_SIZES = ['500', '250', '100'];

const fileQueue = new Queue('fileQueue');

const isRoot = (parentId) => parentId === 0 || parentId === '0';

const formatFile = (file) => ({
  id: file._id,
  userId: file.userId,
  name: file.name,
  type: file.type,
  isPublic: file.isPublic,
  parentId: isRoot(file.parentId) ? 0 : file.parentId,
});

const findUserFile = async (user, id) => {
  const fileId = toObjectId(id);
  if (!fileId) {
    return null;
  }
  return dbClient.filesCollection().findOne({ _id: fileId, userId: user._id });
};

const setPublic = async (req, res, isPublic) => {
  const user = await getUserFromToken(req);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const file = await findUserFile(user, req.params.id);
  if (!file) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  await dbClient.filesCollection().updateOne({ _id: file._id }, { $set: { isPublic } });
  res.status(200).json(formatFile({ ...file, isPublic }));
};

class FilesController {
  static async postUpload(req, res) {
    const user = await getUserFromToken(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const {
      name, type, data, parentId = 0, isPublic = false,
    } = req.body || {};

    if (!name) {
      res.status(400).json({ error: 'Missing name' });
      return;
    }
    if (!type || !ACCEPTED_TYPES.includes(type)) {
      res.status(400).json({ error: 'Missing type' });
      return;
    }
    if (!data && type !== 'folder') {
      res.status(400).json({ error: 'Missing data' });
      return;
    }

    let parent = 0;
    if (!isRoot(parentId)) {
      const parentObjectId = toObjectId(parentId);
      const parentFile = parentObjectId
        ? await dbClient.filesCollection().findOne({ _id: parentObjectId })
        : null;
      if (!parentFile) {
        res.status(400).json({ error: 'Parent not found' });
        return;
      }
      if (parentFile.type !== 'folder') {
        res.status(400).json({ error: 'Parent is not a folder' });
        return;
      }
      parent = parentFile._id;
    }

    const newFile = {
      userId: user._id,
      name,
      type,
      isPublic,
      parentId: parent,
    };

    if (type !== 'folder') {
      const folderPath = process.env.FOLDER_PATH || '/tmp/files_manager';
      const localPath = path.resolve(folderPath, uuidv4());
      await fs.mkdir(path.dirname(localPath), { recursive: true });
      await fs.writeFile(localPath, Buffer.from(data, 'base64'));
      newFile.localPath = localPath;
    }

    const result = await dbClient.filesCollection().insertOne(newFile);

    if (type === 'image') {
      fileQueue.add({ userId: user._id.toString(), fileId: result.insertedId.toString() });
    }

    res.status(201).json(formatFile({ ...newFile, _id: result.insertedId }));
  }

  static async getShow(req, res) {
    const user = await getUserFromToken(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const file = await findUserFile(user, req.params.id);
    if (!file) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    res.status(200).json(formatFile(file));
  }

  static async getIndex(req, res) {
    const user = await getUserFromToken(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { parentId, page } = req.query;
    const pageNumber = Math.max(Number.parseInt(page, 10) || 0, 0);
    const match = { userId: user._id };

    if (parentId !== undefined) {
      if (isRoot(parentId)) {
        match.parentId = { $in: [0, '0'] };
      } else {
        const parentObjectId = toObjectId(parentId);
        if (!parentObjectId) {
          res.status(200).json([]);
          return;
        }
        match.parentId = parentObjectId;
      }
    }

    const files = await dbClient.filesCollection().aggregate([
      { $match: match },
      { $sort: { _id: 1 } },
      { $skip: pageNumber * PAGE_SIZE },
      { $limit: PAGE_SIZE },
    ]).toArray();

    res.status(200).json(files.map(formatFile));
  }

  static async putPublish(req, res) {
    await setPublic(req, res, true);
  }

  static async putUnpublish(req, res) {
    await setPublic(req, res, false);
  }

  static async getFile(req, res) {
    const fileId = toObjectId(req.params.id);
    const file = fileId ? await dbClient.filesCollection().findOne({ _id: fileId }) : null;
    if (!file) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    if (!file.isPublic) {
      const user = await getUserFromToken(req);
      if (!user || user._id.toString() !== file.userId.toString()) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
    }

    if (file.type === 'folder') {
      res.status(400).json({ error: "A folder doesn't have content" });
      return;
    }

    const { size } = req.query;
    const filePath = THUMBNAIL_SIZES.includes(size) ? `${file.localPath}_${size}` : file.localPath;

    let content;
    try {
      content = await fs.readFile(filePath);
    } catch (err) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    res.setHeader('Content-Type', mime.contentType(file.name) || 'application/octet-stream');
    res.status(200).send(content);
  }
}

export default FilesController;
