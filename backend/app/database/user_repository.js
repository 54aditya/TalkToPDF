import { ObjectId } from 'mongodb';
import { DatabaseException } from '../core/exceptions.js';

export class UserRepository {
  constructor(db) {
    this.collection = db.collection('users');
  }

  _serialize(doc) {
    if (doc && doc._id) {
      doc._id = doc._id.toString();
    }
    return doc;
  }

  async create(name, email, hashed_password) {
    try {
      const now = new Date();
      const userData = {
        name,
        email: email.toLowerCase(),
        hashed_password,
        created_at: now,
        updated_at: now,
      };
      const result = await this.collection.insertOne(userData);
      userData._id = result.insertedId.toString();
      return userData;
    } catch (e) {
      throw new DatabaseException(`Failed to create user: ${e.message}`);
    }
  }

  async get_by_email(email) {
    try {
      const doc = await this.collection.findOne({ email: email.toLowerCase() });
      return doc ? this._serialize(doc) : null;
    } catch (e) {
      throw new DatabaseException(`Failed to fetch user by email: ${e.message}`);
    }
  }

  async get_by_id(user_id) {
    try {
      if (!ObjectId.isValid(user_id)) {
        return null;
      }
      const doc = await this.collection.findOne({ _id: new ObjectId(user_id) });
      return doc ? this._serialize(doc) : null;
    } catch (e) {
      throw new DatabaseException(`Failed to fetch user by ID: ${e.message}`);
    }
  }
}
