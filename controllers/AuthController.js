import sha1 from 'sha1';
import { v4 as uuidv4 } from 'uuid';
import redisClient from '../utils/redis';
import dbClient from '../utils/db';
import getUserFromToken from '../utils/auth';

const TOKEN_DURATION = 24 * 60 * 60;

const parseBasicAuth = (header) => {
  if (!header || !header.startsWith('Basic ')) {
    return null;
  }
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf-8');
  const separator = decoded.indexOf(':');
  if (separator === -1) {
    return null;
  }
  return {
    email: decoded.slice(0, separator),
    password: decoded.slice(separator + 1),
  };
};

class AuthController {
  static async getConnect(req, res) {
    const credentials = parseBasicAuth(req.header('Authorization'));
    if (!credentials) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const user = await dbClient.usersCollection().findOne({
      email: credentials.email,
      password: sha1(credentials.password),
    });
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const token = uuidv4();
    await redisClient.set(`auth_${token}`, user._id.toString(), TOKEN_DURATION);
    res.status(200).json({ token });
  }

  static async getDisconnect(req, res) {
    const user = await getUserFromToken(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await redisClient.del(`auth_${req.header('X-Token')}`);
    res.status(204).send();
  }
}

export default AuthController;
