import fs from 'node:fs';

const NEWLINE_BYTE = 0x0a;
const CHUNK_BYTES = 4 * 1024 * 1024;
const HEAD_BYTES = 128;

/**
 * Yields each line of a JSONL file as a string, but only the lines whose first
 * HEAD_BYTES pass `isWantedHead`. A rejected line is never decoded or buffered,
 * which matters because transcripts hold multi-megabyte rows we do not read.
 */
export function* readWantedLines(filePath, isWantedHead, { chunkBytes = CHUNK_BYTES } = {}) {
  const fileDescriptor = fs.openSync(filePath, 'r');
  const chunk = Buffer.allocUnsafe(chunkBytes);
  let unfinishedPieces = [];
  let isSkippingUnfinishedLine = false;

  try {
    for (;;) {
      const bytesRead = fs.readSync(fileDescriptor, chunk, 0, chunkBytes, null);
      if (bytesRead === 0) break;
      const view = chunk.subarray(0, bytesRead);
      let cursor = 0;

      while (cursor < bytesRead) {
        const newlineAt = view.indexOf(NEWLINE_BYTE, cursor);
        const lineIsComplete = newlineAt !== -1;
        const pieceEnd = lineIsComplete ? newlineAt : bytesRead;
        const piece = view.subarray(cursor, pieceEnd);
        cursor = lineIsComplete ? newlineAt + 1 : bytesRead;

        if (isSkippingUnfinishedLine) {
          if (lineIsComplete) isSkippingUnfinishedLine = false;
          continue;
        }

        const lineStartsInThisPiece = unfinishedPieces.length === 0;
        if (lineStartsInThisPiece) {
          const headIsDecidable = lineIsComplete || piece.length >= HEAD_BYTES;
          if (headIsDecidable && !isWantedHead(headOf(piece))) {
            isSkippingUnfinishedLine = !lineIsComplete;
            continue;
          }
          if (lineIsComplete) {
            if (piece.length > 0) yield piece.toString('utf8');
            continue;
          }
        }

        unfinishedPieces.push(Buffer.from(piece));
        if (!lineIsComplete) continue;

        const wholeLine = Buffer.concat(unfinishedPieces);
        unfinishedPieces = [];
        if (isWantedHead(headOf(wholeLine))) yield wholeLine.toString('utf8');
      }
    }

    if (unfinishedPieces.length > 0) {
      const lastLine = Buffer.concat(unfinishedPieces);
      if (isWantedHead(headOf(lastLine))) yield lastLine.toString('utf8');
    }
  } finally {
    fs.closeSync(fileDescriptor);
  }
}

function headOf(lineBytes) {
  return lineBytes.latin1Slice(0, Math.min(lineBytes.length, HEAD_BYTES));
}
