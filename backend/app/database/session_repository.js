import { ObjectId } from 'mongodb';
import { DatabaseException } from '../core/exceptions.js';

export class SessionRepository {
  constructor(db) {
    this.collection = db.collection('sessions');
  }

  _serialize(doc) {
    if (doc && doc._id) {
      doc._id = doc._id.toString();
    }
    return doc;
  }

  async create(document_ids, title) {
    try {
      const now = new Date();
      const session = {
        title,
        document_ids,
        messages: [],
        created_at: now,
        updated_at: now,
      };
      const result = await this.collection.insertOne(session);
      session._id = result.insertedId.toString();
      return session;
    } catch (e) {
      throw new DatabaseException(`Failed to create session: ${e.message}`);
    }
  }

  async get_all() {
    try {
      const docs = await this.collection
        .find({}, { projection: { messages: 0 } })
        .sort({ updated_at: -1 })
        .limit(50)
        .toArray();
      return docs.map((d) => this._serialize(d));
    } catch (e) {
      throw new DatabaseException(`Failed to fetch sessions: ${e.message}`);
    }
  }

  async get_by_id(session_id) {
    try {
      if (!ObjectId.isValid(session_id)) {
        return null;
      }
      const doc = await this.collection.findOne({ _id: new ObjectId(session_id) });
      return doc ? this._serialize(doc) : null;
    } catch (e) {
      throw new DatabaseException(`Failed to fetch session: ${e.message}`);
    }
  }

  async add_message(session_id, message) {
    try {
      if (!ObjectId.isValid(session_id)) {
        return false;
      }
      const result = await this.collection.updateOne(
        { _id: new ObjectId(session_id) },
        {
          $push: { messages: message },
          $set: { updated_at: new Date() },
        }
      );
      return result.modifiedCount > 0;
    } catch (e) {
      throw new DatabaseException(`Failed to add message: ${e.message}`);
    }
  }

  async delete(session_id) {
    try {
      if (!ObjectId.isValid(session_id)) {
        return false;
      }
      const result = await this.collection.deleteOne({ _id: new ObjectId(session_id) });
      return result.deletedCount > 0;
    } catch (e) {
      throw new DatabaseException(`Failed to delete session: ${e.message}`);
    }
  }
}
