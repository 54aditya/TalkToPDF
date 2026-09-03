import { ObjectId } from 'mongodb';
import { DatabaseException } from '../core/exceptions.js';

export class DocumentRepository {
  constructor(db) {
    this.collection = db.collection('documents');
  }

  _serializeId(doc) {
    if (doc && doc._id) {
      doc._id = doc._id.toString();
    }
    return doc;
  }

  async create(data) {
    try {
      const now = new Date();
      const docData = {
        ...data,
        created_at: data.created_at || now,
        updated_at: data.updated_at || now,
      };
      const result = await this.collection.insertOne(docData);
      docData._id = result.insertedId.toString();
      return docData;
    } catch (e) {
      throw new DatabaseException(`Failed to create document: ${e.message}`);
    }
  }

  async get_by_id(docId) {
    try {
      if (!ObjectId.isValid(docId)) {
        return null;
      }
      const doc = await this.collection.findOne({ _id: new ObjectId(docId) });
      return doc ? this._serializeId(doc) : null;
    } catch (e) {
      throw new DatabaseException(`Failed to fetch document: ${e.message}`);
    }
  }

  async get_all(query = {}) {
    try {
      const docs = await this.collection.find(query).limit(100).toArray();
      return docs.map((doc) => this._serializeId(doc));
    } catch (e) {
      throw new DatabaseException(`Failed to fetch documents: ${e.message}`);
    }
  }

  async update(docId, data) {
    try {
      if (!ObjectId.isValid(docId)) {
        return false;
      }
      const updateData = { ...data, updated_at: new Date() };
      const result = await this.collection.updateOne(
        { _id: new ObjectId(docId) },
        { $set: updateData }
      );
      return result.modifiedCount > 0;
    } catch (e) {
      throw new DatabaseException(`Failed to update document: ${e.message}`);
    }
  }

  async delete(docId) {
    try {
      if (!ObjectId.isValid(docId)) {
        return false;
      }
      const result = await this.collection.deleteOne({ _id: new ObjectId(docId) });
      return result.deletedCount > 0;
    } catch (e) {
      throw new DatabaseException(`Failed to delete document: ${e.message}`);
    }
  }
}
