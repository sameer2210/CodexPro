import { describe, expect, it } from "vitest";
import CollabOtClient, { transformReplaceOp } from "./collabOtClient";

const applyText = (doc, op) =>
  doc.slice(0, op.rangeOffset) +
  (op.text || "") +
  doc.slice(op.rangeOffset + op.rangeLength);

describe("CollabOtClient Convergence & State Machine", () => {
  it("converges on concurrent inserts at identical offset with multiple buffered local ops", () => {
    // Initial document: "" at version 0
    const clientA = new CollabOtClient(0);
    let docA = "";

    // Client A types "A" at 0 (sent in-flight) and "C" at 1 (buffered in pendingQueue)
    const e1 = clientA.onLocalEdit({ opId: "a1", rangeOffset: 0, rangeLength: 0, text: "A" });
    docA = applyText(docA, e1.emitOp);
    expect(e1.emitOp).toBeTruthy();

    const e2 = clientA.onLocalEdit({ opId: "a2", rangeOffset: 1, rangeLength: 0, text: "C" });
    docA = applyText(docA, { rangeOffset: 1, rangeLength: 0, text: "C" });
    expect(e2.emitOp).toBeNull(); // buffered while a1 is in-flight
    expect(docA).toBe("AC");

    // Server committed Client B's insert "B" at 0 first (version 1)
    const remoteForA = clientA.onRemoteOp({
      version: 1,
      opId: "b1",
      rangeOffset: 0,
      rangeLength: 0,
      text: "B",
    });
    docA = applyText(docA, remoteForA);
    expect(docA).toBe("BAC");

    // Server then commits A's in-flight op a1 (transformed against b1 -> offset 1, version 2)
    const afterAck1 = clientA.onServerAck(2);
    expect(afterAck1.emitOp).toBeTruthy();
    expect(afterAck1.emitOp.baseVersion).toBe(2);
    expect(afterAck1.emitOp.rangeOffset).toBe(2); // shifted after "BA"
    expect(afterAck1.emitOp.text).toBe("C");

    // Server commits a2 at offset 2 -> Server doc = "BAC"
    clientA.onServerAck(3);
    expect(docA).toBe("BAC");
  });

  it("ignores duplicate server versions and preserves reconnect in-flight op", () => {
    const client = new CollabOtClient(2);
    expect(client.onRemoteOp({ version: 2, rangeOffset: 0, rangeLength: 0, text: "x" })).toBeNull();

    const edit = client.onLocalEdit({ opId: "op-r", rangeOffset: 0, rangeLength: 0, text: "z" });
    expect(client.getReconnectOp()).toEqual(edit.emitOp);
  });

  it("transforms overlapping delete vs replace safely", () => {
    const opA = { rangeOffset: 2, rangeLength: 4, text: "" }; // delete chars 2..6
    const opB = { rangeOffset: 4, rangeLength: 3, text: "XY" }; // replace chars 4..7
    const transformed = transformReplaceOp(opB, opA);
    expect(transformed.rangeOffset).toBe(2);
    expect(transformed.rangeLength).toBe(1);
    expect(transformed.text).toBe("XY");
  });
});
