import "dotenv/config";
import mongoose from "mongoose";
import { fileURLToPath } from "url";
import path from "path";

export const TARGET_COLLECTION = "users";
export const TARGET_INDEX_NAME = "emailId_1";
export const TARGET_INDEX_KEY = { emailId: 1 };
export const TARGET_PARTIAL_FILTER = { emailId: { $type: "string" } };

export function isExpectedPartialEmailIndex(indexDoc) {
  if (!indexDoc) return false;
  const key = indexDoc.key || {};
  const keys = Object.keys(key);
  return (
    keys.length === 1 &&
    key.emailId === 1 &&
    indexDoc.unique === true &&
    indexDoc.partialFilterExpression?.emailId?.$type === "string"
  );
}

export async function inspectUsersDataQuality(collection) {
  const users = await collection
    .find(
      {},
      {
        projection: {
          _id: 1,
          emailId: 1,
          phoneNumber: 1,
          googleId: 1,
        },
      },
    )
    .toArray();

  const emailMap = new Map();
  const phoneMap = new Map();
  let missingEmailCount = 0;
  let nullEmailCount = 0;
  let emptyOrWhitespaceEmailIds = [];

  for (const doc of users) {
    if (!Object.prototype.hasOwnProperty.call(doc, "emailId") || doc.emailId === undefined) {
      missingEmailCount += 1;
    } else if (doc.emailId === null) {
      nullEmailCount += 1;
    } else if (typeof doc.emailId === "string") {
      const trimmed = doc.emailId.trim();
      if (!trimmed) {
        emptyOrWhitespaceEmailIds.push(String(doc._id));
      } else {
        const normalized = trimmed.toLowerCase();
        const list = emailMap.get(normalized) || [];
        list.push({ id: String(doc._id), raw: doc.emailId });
        emailMap.set(normalized, list);
      }
    }

    if (typeof doc.phoneNumber === "string" && doc.phoneNumber.trim()) {
      const normalizedPhone = doc.phoneNumber.trim();
      const list = phoneMap.get(normalizedPhone) || [];
      list.push(String(doc._id));
      phoneMap.set(normalizedPhone, list);
    }
  }

  const duplicateEmails = [];
  for (const [normalized, entries] of emailMap.entries()) {
    if (entries.length > 1) {
      duplicateEmails.push({
        normalizedEmail: normalized,
        count: entries.length,
        userIds: entries.map((e) => e.id),
      });
    }
  }

  const duplicatePhones = [];
  for (const [phone, ids] of phoneMap.entries()) {
    if (ids.length > 1) {
      duplicatePhones.push({
        phoneNumber: phone,
        count: ids.length,
        userIds: ids,
      });
    }
  }

  return {
    totalUsers: users.length,
    missingEmailCount,
    nullEmailCount,
    emptyOrWhitespaceEmailIds,
    duplicateEmails,
    duplicatePhones,
  };
}

export async function runEmailIndexMigration({
  db,
  execute = false,
  operator = "",
  reason = "",
  logger = console,
} = {}) {
  if (!db) {
    throw new Error("Database handle (db) is required.");
  }

  const dbName = db.databaseName;
  const collections = await db
    .listCollections({ name: TARGET_COLLECTION })
    .toArray();

  if (!collections.length) {
    return {
      status: "COLLECTION_NOT_FOUND",
      dbName,
      collection: TARGET_COLLECTION,
      executed: false,
      message: `Collection '${TARGET_COLLECTION}' does not exist in database '${dbName}'.`,
    };
  }

  const collection = db.collection(TARGET_COLLECTION);
  const existingIndexes = await collection.indexes();
  const currentEmailIndex = existingIndexes.find(
    (idx) => idx.name === TARGET_INDEX_NAME,
  );
  const dataQuality = await inspectUsersDataQuality(collection);

  const hasBlockers =
    dataQuality.duplicateEmails.length > 0 ||
    dataQuality.emptyOrWhitespaceEmailIds.length > 0 ||
    dataQuality.nullEmailCount > 0;

  const alreadyMigrated = isExpectedPartialEmailIndex(currentEmailIndex);

  const summary = {
    dbName,
    collection: TARGET_COLLECTION,
    mode: execute ? "EXECUTE" : "DRY_RUN",
    operator: operator || null,
    reason: reason || null,
    alreadyMigrated,
    existingIndexes: existingIndexes.map((idx) => ({
      name: idx.name,
      key: idx.key,
      unique: Boolean(idx.unique),
      sparse: Boolean(idx.sparse),
      partialFilterExpression: idx.partialFilterExpression || null,
    })),
    currentEmailIndex: currentEmailIndex || null,
    targetIndexSpec: {
      name: TARGET_INDEX_NAME,
      key: TARGET_INDEX_KEY,
      unique: true,
      partialFilterExpression: TARGET_PARTIAL_FILTER,
    },
    dataQuality,
    hasBlockers,
  };

  if (alreadyMigrated) {
    logger.log(
      `[${summary.mode}] ${dbName}.${TARGET_COLLECTION}.${TARGET_INDEX_NAME} already matches target partial unique index specification. No changes needed.`,
    );
    return { ...summary, status: "ALREADY_MIGRATED", executed: false };
  }

  if (!execute) {
    logger.log(
      `[DRY_RUN] Database: ${dbName}, Collection: ${TARGET_COLLECTION}`,
    );
    logger.log(
      `[DRY_RUN] Current ${TARGET_INDEX_NAME}: ${JSON.stringify(currentEmailIndex || null)}`,
    );
    logger.log(
      `[DRY_RUN] Planned actions: ${currentEmailIndex ? `dropIndex("${TARGET_INDEX_NAME}") -> ` : ""}createIndex(${JSON.stringify(TARGET_INDEX_KEY)}, { name: "${TARGET_INDEX_NAME}", unique: true, partialFilterExpression: ${JSON.stringify(TARGET_PARTIAL_FILTER)} })`,
    );
    logger.log(`[DRY_RUN] Data quality: ${JSON.stringify(dataQuality)}`);
    return { ...summary, status: "DRY_RUN_COMPLETE", executed: false };
  }

  if (!operator?.trim() || !reason?.trim()) {
    throw new Error(
      "Execution requires explicit --operator <id> and --reason <text>.",
    );
  }

  if (hasBlockers) {
    throw new Error(
      `Migration blocked by data quality issues: duplicateEmails=${dataQuality.duplicateEmails.length}, emptyEmails=${dataQuality.emptyOrWhitespaceEmailIds.length}, nullEmails=${dataQuality.nullEmailCount}. Resolve before executing.`,
    );
  }

  let droppedLegacyIndex = false;
  try {
    if (currentEmailIndex) {
      await collection.dropIndex(TARGET_INDEX_NAME);
      droppedLegacyIndex = true;
    }

    await collection.createIndex(TARGET_INDEX_KEY, {
      name: TARGET_INDEX_NAME,
      unique: true,
      partialFilterExpression: TARGET_PARTIAL_FILTER,
    });

    const postIndexes = await collection.indexes();
    const verifiedIndex = postIndexes.find(
      (idx) => idx.name === TARGET_INDEX_NAME,
    );

    if (!isExpectedPartialEmailIndex(verifiedIndex)) {
      throw new Error(
        `Post-migration index verification failed. Observed: ${JSON.stringify(verifiedIndex)}`,
      );
    }

    logger.log(
      `[EXECUTE] Successfully migrated ${dbName}.${TARGET_COLLECTION}.${TARGET_INDEX_NAME} (operator=${operator}, reason=${reason}).`,
    );

    return {
      ...summary,
      status: "MIGRATED",
      executed: true,
      verifiedIndex,
    };
  } catch (err) {
    logger.error(
      `[EXECUTE] Migration failed: ${err.message}. ${
        droppedLegacyIndex
          ? `WARNING: Legacy ${TARGET_INDEX_NAME} was dropped before recreation failed. ` +
            `Do NOT blindly recreate the legacy non-partial index if >1 mobile-only user exists (it will fail with E11000 on null). ` +
            `Run checkRollbackCompatibility() or recreate the partial unique index: ` +
            `createIndex({ emailId: 1 }, { name: "${TARGET_INDEX_NAME}", unique: true, partialFilterExpression: { emailId: { $type: "string" } } }).`
          : "No index was dropped."
      }`,
    );
    throw err;
  }
}

export async function checkRollbackCompatibility(collection) {
  const quality = await inspectUsersDataQuality(collection);
  const nonEmailUsers = quality.missingEmailCount + quality.nullEmailCount;
  if (nonEmailUsers > 1) {
    return {
      compatible: false,
      nonEmailUsers,
      reason:
        `Rollback to legacy non-partial emailId_1 is unsafe: ${nonEmailUsers} users lack a string emailId, ` +
        `so creating a non-partial unique index would fail with E11000 on { emailId: null }. ` +
        `Keep the partial unique index or restore from backup before rolling back.`,
    };
  }
  return {
    compatible: true,
    nonEmailUsers,
    reason:
      "At most 1 user lacks emailId; legacy non-partial emailId_1 index can be recreated if required, though keeping the partial unique index is recommended.",
  };
}

function parseCliArgs(argv) {
  const args = { execute: false, operator: "", reason: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--execute") args.execute = true;
    else if (arg === "--operator" && argv[i + 1]) {
      args.operator = argv[i + 1];
      i += 1;
    } else if (arg === "--reason" && argv[i + 1]) {
      args.reason = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const cli = parseCliArgs(process.argv.slice(2));
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is required.");
    process.exit(1);
  }

  mongoose
    .connect(uri, { serverSelectionTimeoutMS: 5000 })
    .then(async () => {
      const result = await runEmailIndexMigration({
        db: mongoose.connection.db,
        execute: cli.execute,
        operator: cli.operator,
        reason: cli.reason,
      });
      console.log(JSON.stringify(result, null, 2));
      await mongoose.disconnect();
      process.exit(result.hasBlockers && cli.execute ? 1 : 0);
    })
    .catch(async (err) => {
      console.error("Migration error:", err.message);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    });
}
