import { MongoClient, type Db } from "mongodb";

const globalForMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>;
};

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("缺少环境变量 MONGODB_URI");
  }
  return uri;
}

export function getMongoClient(): Promise<MongoClient> {
  if (!globalForMongo.mongoClientPromise) {
    const client = new MongoClient(getMongoUri(), { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });
    globalForMongo.mongoClientPromise = client.connect().catch((error) => {
      globalForMongo.mongoClientPromise = undefined;
      throw error;
    });
  }

  return globalForMongo.mongoClientPromise;
}

export async function getDb(dbName?: string): Promise<Db> {
  const client = await getMongoClient();
  return client.db(dbName);
}

export async function closeMongoClient(): Promise<void> {
  const pending = globalForMongo.mongoClientPromise;
  globalForMongo.mongoClientPromise = undefined;
  if (!pending) {
    return;
  }

  try {
    const client = await pending;
    await client.close();
  } catch {
    // 连接尚未建立时直接结束进程即可。
  }
}
