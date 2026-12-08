import mongoose from 'mongoose';
import {
  checkRollbackCompatibility,
  runEmailIndexMigration,
} from '../../scripts/migrate-email-partial-index.js';
import { connectTestDB, clearTestDB, closeTestDB } from '../setup/testDatabase.js';

describe('MongoDB Email Partial Unique Index Migration', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    const db = mongoose.connection.db;
    const cols = await db.listCollections({ name: 'users' }).toArray();
    if (cols.length) {
      await db.collection('users').drop().catch(() => {});
    }
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  it('runs dry-run without modifying legacy index, detects duplicates, executes migration, and is idempotent', async () => {
    const db = mongoose.connection.db;
    const users = db.collection('users');

    // Simulate legacy non-partial unique emailId_1 index
    await users.createIndex({ emailId: 1 }, { name: 'emailId_1', unique: true });
    await users.insertOne({
      firstName: 'Alice',
      emailId: 'alice@example.com',
      phoneNumber: '+919876543210',
    });

    // 1. Dry-run must not drop or alter emailId_1
    const dryRun = await runEmailIndexMigration({ db, execute: false });
    expect(dryRun.status).toBe('DRY_RUN_COMPLETE');
    expect(dryRun.executed).toBe(false);
    const indexesAfterDry = await users.indexes();
    const legacyIdx = indexesAfterDry.find((i) => i.name === 'emailId_1');
    expect(legacyIdx.partialFilterExpression).toBeUndefined();

    // 2. Execution requires explicit operator and reason
    await expect(
      runEmailIndexMigration({ db, execute: true }),
    ).rejects.toThrow(/--operator/i);

    // 3. Execute migrates legacy emailId_1 to partial unique index
    const migrated = await runEmailIndexMigration({
      db,
      execute: true,
      operator: 'ci-test',
      reason: 'Verify partial unique emailId_1 migration',
    });
    expect(migrated.status).toBe('MIGRATED');
    expect(migrated.executed).toBe(true);
    expect(migrated.verifiedIndex.unique).toBe(true);
    expect(migrated.verifiedIndex.partialFilterExpression).toEqual({
      emailId: { $type: 'string' },
    });

    // Multiple mobile-only users without emailId can now be inserted
    await users.insertOne({ firstName: 'MobOne', phoneNumber: '+919111111111' });
    await users.insertOne({ firstName: 'MobTwo', phoneNumber: '+919222222222' });
    expect(await users.countDocuments()).toBe(3);

    // Rollback compatibility check detects that >1 mobile-only user blocks legacy non-partial index
    const rollbackCheck = await checkRollbackCompatibility(users);
    expect(rollbackCheck.compatible).toBe(false);
    expect(rollbackCheck.nonEmailUsers).toBe(2);

    // 4. Idempotency: re-running returns ALREADY_MIGRATED without touching indexes
    const rerun = await runEmailIndexMigration({
      db,
      execute: true,
      operator: 'ci-test',
      reason: 'Idempotency check',
    });
    expect(rerun.status).toBe('ALREADY_MIGRATED');
    expect(rerun.executed).toBe(false);
  });

  it('blocks migration execution when case-insensitive duplicate emails or null emails exist', async () => {
    const db = mongoose.connection.db;
    const users = db.collection('users');

    // No unique index yet; insert case-insensitive duplicate emails
    await users.insertMany([
      { firstName: 'DupOne', emailId: 'Dup@example.com' },
      { firstName: 'DupTwo', emailId: 'dup@example.com' },
    ]);

    const dryRun = await runEmailIndexMigration({ db, execute: false });
    expect(dryRun.hasBlockers).toBe(true);
    expect(dryRun.dataQuality.duplicateEmails.length).toBe(1);

    await expect(
      runEmailIndexMigration({
        db,
        execute: true,
        operator: 'ci-test',
        reason: 'Should block on duplicates',
      }),
    ).rejects.toThrow(/data quality issues/i);
  });
});
