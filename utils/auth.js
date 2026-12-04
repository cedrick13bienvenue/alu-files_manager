import redisClient from './redis';
import dbClient, { toObjectId } from './db';

const getUserFromToken = async (req) => {
  const token = req.header('X-Token');
  if (!token) {
    return null;
  }
  const userId = toObjectId(await redisClient.get(`auth_${token}`));
  if (!userId) {
    return null;
  }
  return dbClient.usersCollection().findOne({ _id: userId });
};

export default getUserFromToken;
