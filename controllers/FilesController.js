import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import dbClient, { toObjectId } from '../utils/db';
import getUserFromToken from '../utils/auth';

const ACCEPTED_TYPES = ['folder', 'file', 'image'];

const isRoot = (parentId) => parentId === 0 || parentId === '0';

const formatFile = (file) => ({
  id: file._id,
  userId: file.userId,
  name: file.name,
  type: file.type,
  isPublic: file.isPublic,
  parentId: isRoot(file.parentId) ? 0 : file.parentId,
});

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

    res.status(201).json(formatFile({ ...newFile, _id: result.insertedId }));
  }
}

export default FilesController;
