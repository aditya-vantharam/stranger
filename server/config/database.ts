import mongoose from 'mongoose';
import { env } from './env.ts';

let connected = false;
let listenersAttached = false;

function sanitizeErrorMessage(message: string): string {
  // Never leak credentials if a driver error echoes a MongoDB URI
  return message.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@');
}

function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    connected = true;
    const dbName = mongoose.connection.name || 'default';
    console.log(`[StrangerConnect] MongoDB connected (database: ${dbName}).`);
  });

  mongoose.connection.on('disconnected', () => {
    connected = false;
    console.warn('[StrangerConnect] MongoDB connection state: disconnected.');
  });

  mongoose.connection.on('error', (err) => {
    connected = false;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[StrangerConnect] MongoDB runtime error: ${sanitizeErrorMessage(message)}`);
  });
}

export async function connectDatabase(): Promise<'mongodb' | 'memory'> {
  if (!env.MONGODB_URI) {
    connected = false;
    if (env.MONGODB_URI_CONFIGURED) {
      console.warn(
        '[StrangerConnect] MONGODB_URI is malformed — running with in-memory store until fixed.'
      );
    } else {
      console.log(
        '[StrangerConnect] MONGODB_URI not set — running with in-memory store. Set MONGODB_URI in .env to persist data in MongoDB.'
      );
    }
    return 'memory';
  }

  attachConnectionListeners();

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    connected = true;
    return 'mongodb';
  } catch (err) {
    connected = false;
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      `[StrangerConnect] MongoDB connection failed (${sanitizeErrorMessage(message)}). Falling back to in-memory store.`
    );
    return 'memory';
  }
}

export function isMongoConnected(): boolean {
  return connected && mongoose.connection.readyState === 1;
}

export function getStorageEngine(): 'mongodb' | 'memory' {
  return isMongoConnected() ? 'mongodb' : 'memory';
}
