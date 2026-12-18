/**
 * Transform an incoming replace operation against a prior operation.
 * When `incomingWinsTie` is true (e.g., local op shifted by server op at same offset),
 * equal-offset inserts shift `other`; otherwise `incoming` shifts right.
 */
export const transformReplaceOp = (incoming, prior, { incomingWinsTie = false } = {}) => {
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

  // Both pure inserts at identical offset
  if (pDelLen === 0 && length === 0 && iStart === pStart) {
    return {
      ...incoming,
      rangeOffset: incomingWinsTie ? offset : offset + pInsLen,
      rangeLength: 0,
      text,
    };
  }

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

  // Overlapping ranges
  if (iStart >= pStart && iEnd <= pEnd) {
    return {
      ...incoming,
      rangeOffset: pStart + pInsLen,
      rangeLength: 0,
      text,
    };
  }

  if (iStart < pStart && iEnd > pEnd) {
    return {
      ...incoming,
      rangeOffset: iStart,
      rangeLength: Math.max(0, length + pDelta),
      text,
    };
  }

  if (iStart < pStart) {
    return {
      ...incoming,
      rangeOffset: iStart,
      rangeLength: Math.max(0, pStart - iStart),
      text,
    };
  }

  return {
    ...incoming,
    rangeOffset: pStart + pInsLen,
    rangeLength: Math.max(0, iEnd - pEnd),
    text,
  };
};

/**
 * Client-side 3-state OT manager:
 * - synchronized: inFlightOp === null, pendingQueue === []
 * - awaitingAck: inFlightOp !== null, pendingQueue === []
 * - awaitingWithBuffer: inFlightOp !== null, pendingQueue.length > 0
 */
export class CollabOtClient {
  constructor(initialVersion = 0) {
    this.docVersion = Number(initialVersion) || 0;
    this.inFlightOp = null;
    this.pendingQueue = [];
  }

  reset(version = 0) {
    this.docVersion = Number(version) || 0;
    this.inFlightOp = null;
    this.pendingQueue = [];
  }

  onLocalEdit(op) {
    const normalized = {
      opId: op.opId,
      rangeOffset: Math.max(0, Number(op.rangeOffset) || 0),
      rangeLength: Math.max(0, Number(op.rangeLength) || 0),
      text: String(op.text ?? ""),
    };

    if (!this.inFlightOp) {
      this.inFlightOp = { ...normalized, baseVersion: this.docVersion };
      return { emitOp: this.inFlightOp };
    }

    this.pendingQueue.push(normalized);
    return { emitOp: null };
  }

  onServerAck(ackVersion) {
    if (typeof ackVersion === "number" && ackVersion > this.docVersion) {
      this.docVersion = ackVersion;
    }
    this.inFlightOp = null;

    if (this.pendingQueue.length > 0) {
      const next = this.pendingQueue.shift();
      this.inFlightOp = { ...next, baseVersion: this.docVersion };
      return { emitOp: this.inFlightOp };
    }
    return { emitOp: null };
  }

  onRemoteOp(remoteOp) {
    if (!remoteOp || typeof remoteOp.version !== "number") return null;
    if (remoteOp.version <= this.docVersion) {
      return null;
    }
    this.docVersion = remoteOp.version;

    // Server already ordered `remoteOp` before our unacked `inFlightOp`
    let transformedRemote = {
      ...remoteOp,
      rangeOffset: Math.max(0, Number(remoteOp.rangeOffset) || 0),
      rangeLength: Math.max(0, Number(remoteOp.rangeLength) || 0),
      text: String(remoteOp.text ?? ""),
    };

    if (this.inFlightOp) {
      const nextInFlight = transformReplaceOp(this.inFlightOp, transformedRemote, {
        incomingWinsTie: false,
      });
      transformedRemote = transformReplaceOp(transformedRemote, this.inFlightOp, {
        incomingWinsTie: true,
      });
      this.inFlightOp = nextInFlight;
    }

    if (this.pendingQueue.length > 0) {
      const updatedQueue = [];
      for (const buffered of this.pendingQueue) {
        const nextBuffered = transformReplaceOp(buffered, transformedRemote, {
          incomingWinsTie: false,
        });
        transformedRemote = transformReplaceOp(transformedRemote, buffered, {
          incomingWinsTie: true,
        });
        updatedQueue.push(nextBuffered);
      }
      this.pendingQueue = updatedQueue;
    }

    return transformedRemote;
  }

  getReconnectOp() {
    if (!this.inFlightOp) return null;
    return { ...this.inFlightOp };
  }
}

export default CollabOtClient;
