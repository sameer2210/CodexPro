import CollabRoom from "../models/collabRoom.model.js";
import logger from "../utils/logger.js";

const MAX_OP_HISTORY = 200;
const MAX_DOC_LENGTH = 200_000;
const PERSIST_DEBOUNCE_MS = 1500;

/**
 * Transform an incoming replace operation against a prior committed operation.
 * Op format: { rangeOffset: number, rangeLength: number, text: string }
 */
export const transformReplaceOp = (incoming, prior) => {
  let offset = Math.max(0, Number(incoming.rangeOffset) || 0);
  let length = Math.max(0, Number(incoming.rangeLength) || 0);
  const text = String(incoming.text ?? "");

  const pStart = Math.max(0, Number(prior.rangeOffset) || 0);
  const pDelLen = Math.max(0, Number(prior.rangeLength) || 0);
  const pEnd = pStart + pDelLen;
  const pInsLen = String(prior.text ?? "").length;
  const pDelta = pInsLen - pDelLen;

  const iStart = offset;
  const iEnd = offset + length;

  // Incoming strictly before prior
  if (iEnd <= pStart) {
    return { ...incoming, rangeOffset: offset, rangeLength: length, text };
  }

  // Incoming strictly after prior
  if (iStart >= pEnd) {
    return {
      ...incoming,
      rangeOffset: Math.max(0, offset + pDelta),
      rangeLength: length,
      text,
    };
  }

  // Overlapping ranges: adjust relative to prior replacement boundary
  if (iStart >= pStart && iEnd <= pEnd) {
    // Incoming range was completely inside prior deleted span
    return {
      ...incoming,
      rangeOffset: pStart + pInsLen,
      rangeLength: 0,
      text,
    };
  }

  if (iStart < pStart && iEnd > pEnd) {
    // Incoming spans across prior
    return {
      ...incoming,
      rangeOffset: iStart,
      rangeLength: Math.max(0, length + pDelta),
      text,
    };
  }

  if (iStart < pStart) {
    // Incoming starts before prior and ends inside prior
    return {
      ...incoming,
      rangeOffset: iStart,
      rangeLength: Math.max(0, pStart - iStart),
      text,
    };
  }

  // Incoming starts inside prior and ends after prior
  const newStart = pStart + pInsLen;
  const remainingAfterPrior = Math.max(0, iEnd - pEnd);
  return {
    ...incoming,
    rangeOffset: newStart,
    rangeLength: remainingAfterPrior,
    text,
  };
};

export const applyReplaceOp = (docText, op) => {
  const safeOffset = Math.min(docText.length, Math.max(0, Number(op.rangeOffset) || 0));
  const safeLength = Math.min(
    docText.length - safeOffset,
    Math.max(0, Number(op.rangeLength) || 0),
  );
  const insertText = String(op.text ?? "");
  const next =
    docText.slice(0, safeOffset) +
    insertText +
    docText.slice(safeOffset + safeLength);
  if (next.length > MAX_DOC_LENGTH) {
    throw new Error("Document size limit exceeded");
  }
  return next;
};

class CollabDocumentManager {
  constructor() {
    // roomId -> { code, docVersion, language, opLog: [], persistTimer, dirty }
    this.docs = new Map();
  }

  async getOrLoad(roomId) {
    const key = String(roomId);
    if (this.docs.has(key)) {
      return this.docs.get(key);
    }
    const room = await CollabRoom.findById(key)
      .select("code docVersion language status")
      .lean();
    if (!room) return null;

    const state = {
      code: room.code || "",
      docVersion: Number(room.docVersion) || 0,
      language: room.language || "javascript",
      opLog: [],
      persistTimer: null,
      dirty: false,
    };
    this.docs.set(key, state);
    return state;
  }

  schedulePersist(roomId) {
    const key = String(roomId);
    const state = this.docs.get(key);
    if (!state) return;
    state.dirty = true;

    if (state.persistTimer) return;
    state.persistTimer = setTimeout(() => {
      state.persistTimer = null;
      void this.flush(key);
    }, PERSIST_DEBOUNCE_MS);
  }

  async flush(roomId) {
    const key = String(roomId);
    const state = this.docs.get(key);
    if (!state || !state.dirty) return;

    state.dirty = false;
    try {
      await CollabRoom.updateOne(
        { _id: key },
        {
          $set: {
            code: state.code,
            docVersion: state.docVersion,
            language: state.language,
          },
        },
      );
    } catch (err) {
      // Restore dirty flag and schedule retry on transient persistence failure
      state.dirty = true;
      logger.error({ err, roomId: key }, "Failed to persist CollabRoom state");
      this.schedulePersist(key);
    }
  }

  async applyClientOp(roomId, payload) {
    const state = await this.getOrLoad(roomId);
    if (!state) return { error: "Room not found" };

    const baseVersion = Number(payload?.baseVersion);
    if (!Number.isInteger(baseVersion) || baseVersion < 0) {
      return { resync: true, code: state.code, docVersion: state.docVersion, language: state.language };
    }

    if (baseVersion > state.docVersion) {
      return { resync: true, code: state.code, docVersion: state.docVersion, language: state.language };
    }

    const earliestBufferedVersion =
      state.opLog.length > 0 ? state.opLog[0].version - 1 : state.docVersion;

    if (baseVersion < earliestBufferedVersion) {
      return { resync: true, code: state.code, docVersion: state.docVersion, language: state.language };
    }

    let op = {
      opId: String(payload.opId || ""),
      rangeOffset: Math.max(0, Number(payload.rangeOffset) || 0),
      rangeLength: Math.max(0, Number(payload.rangeLength) || 0),
      text: String(payload.text ?? ""),
    };

    // Deduplicate opId if already committed
    if (op.opId && state.opLog.some((entry) => entry.opId === op.opId)) {
      return {
        duplicate: true,
        docVersion: state.docVersion,
      };
    }

    for (const prior of state.opLog) {
      if (prior.version > baseVersion) {
        op = transformReplaceOp(op, prior);
      }
    }

    state.code = applyReplaceOp(state.code, op);
    state.docVersion += 1;

    const committed = {
      version: state.docVersion,
      opId: op.opId,
      rangeOffset: op.rangeOffset,
      rangeLength: op.rangeLength,
      text: op.text,
    };

    state.opLog.push(committed);
    if (state.opLog.length > MAX_OP_HISTORY) {
      state.opLog.shift();
    }

    this.schedulePersist(roomId);
    return {
      committed,
      docVersion: state.docVersion,
    };
  }

  async setLanguage(roomId, language) {
    const allowed = ["javascript", "typescript", "python", "cpp", "java"];
    if (!allowed.includes(language)) return null;
    const state = await this.getOrLoad(roomId);
    if (!state) return null;
    state.language = language;
    this.schedulePersist(roomId);
    return state;
  }

  async closeRoom(roomId) {
    const key = String(roomId);
    const state = this.docs.get(key);
    if (state?.persistTimer) {
      clearTimeout(state.persistTimer);
      state.persistTimer = null;
    }
    await this.flush(key);
    this.docs.delete(key);
  }
}

export const collabDocumentManager = new CollabDocumentManager();
export default collabDocumentManager;
