import type { Collection } from "mongodb";
import type { DrawDocument, DrawRecord } from "./sources/types";

const BATCH_SIZE = 200;

export type UpsertCounts = {
  inserted: number;
  updated: number;
  skipped: number;
};

function sameNumbers(left: number[], right: number[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function sameDraw(
  existing: Pick<DrawDocument, "date" | "main" | "special">,
  incoming: DrawRecord,
): boolean {
  return (
    existing.date === incoming.date &&
    sameNumbers(existing.main, incoming.main) &&
    sameNumbers(existing.special, incoming.special)
  );
}

export async function upsertDraws(
  collection: Collection<DrawDocument>,
  records: DrawRecord[],
): Promise<UpsertCounts> {
  const counts: UpsertCounts = { inserted: 0, updated: 0, skipped: 0 };

  for (let offset = 0; offset < records.length; offset += BATCH_SIZE) {
    const batch = records.slice(offset, offset + BATCH_SIZE);
    const gameType = batch[0]?.gameType;
    if (!gameType) {
      continue;
    }

    const existingDocs = await collection
      .find(
        { gameType, issue: { $in: batch.map((record) => record.issue) } },
        { projection: { issue: 1, date: 1, main: 1, special: 1 } },
      )
      .toArray();
    const existing = new Map(existingDocs.map((doc) => [doc.issue, doc]));
    const now = new Date();
    const operations = [];

    for (const record of batch) {
      const previous = existing.get(record.issue);
      if (!previous) {
        counts.inserted += 1;
        operations.push({
          insertOne: {
            document: {
              ...record,
              createdAt: now,
              updatedAt: now,
            },
          },
        });
        continue;
      }

      if (sameDraw(previous, record)) {
        counts.skipped += 1;
        continue;
      }

      counts.updated += 1;
      operations.push({
        updateOne: {
          filter: { gameType: record.gameType, issue: record.issue },
          update: {
            $set: {
              date: record.date,
              main: record.main,
              special: record.special,
              updatedAt: now,
            },
          },
        },
      });
    }

    if (operations.length > 0) {
      await collection.bulkWrite(operations, { ordered: false });
    }
  }

  return counts;
}
