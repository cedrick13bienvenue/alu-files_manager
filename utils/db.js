import { MongoClient, ObjectId } from 'mongodb';

export const toObjectId = (id) => {
  const value = id ? String(id) : '';
  if (!ObjectId.isValid(value) || String(new ObjectId(value)) !== value) {
    return null;
  }
  return new ObjectId(value);
};

class DBClient {
  constructor() {
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || 27017;
    const database = process.env.DB_DATABASE || 'files_manager';

    this.client = new MongoClient(`mongodb://${host}:${port}`, { useUnifiedTopology: true });
    this.ready = this.client.connect()
      .then(() => {
        this.db = this.client.db(database);
      })
      .catch((err) => {
        console.log(`MongoDB client not connected to the server: ${err.message}`);
      });
  }

  isAlive() {
    return Boolean(this.db) && this.client.topology.isConnected();
  }

  usersCollection() {
    return this.db.collection('users');
  }

  filesCollection() {
    return this.db.collection('files');
  }

  async nbUsers() {
    return this.usersCollection().countDocuments();
  }

  async nbFiles() {
    return this.filesCollection().countDocuments();
  }
}

const dbClient = new DBClient();

export default dbClient;
