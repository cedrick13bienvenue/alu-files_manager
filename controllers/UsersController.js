import sha1 from 'sha1';
import dbClient from '../utils/db';

class UsersController {
  static async postNew(req, res) {
    const { email, password } = req.body || {};

    if (!email) {
      res.status(400).json({ error: 'Missing email' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Missing password' });
      return;
    }

    const users = dbClient.usersCollection();
    if (await users.findOne({ email })) {
      res.status(400).json({ error: 'Already exist' });
      return;
    }

    const result = await users.insertOne({ email, password: sha1(password) });
    res.status(201).json({ id: result.insertedId, email });
  }
}

export default UsersController;
