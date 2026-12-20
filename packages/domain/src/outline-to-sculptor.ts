import { addNode, boardsOf, createBoard, findBoard } from './sculptor.js';
import { outlineChildren } from './outline.js';
import type { Outline, OutlineItem } from './entities/outline.js';
import type { ProjectFile } from './project-file.js';
import type { BoardId, OutlineItemId, SculptorNodeId } from './ids.js';

/**
 * **Send to the Sculptor** (from Ken, December 2026: *the outliner should have
 * the ability to send to sculptor*).
 *
 * The chosen rows, each with everything under it, become cards on the
 * project's first board (one is made if there is none), in the outline's
 * shape: a row's children are its card's children. A chapter is a frame, a
 * scene a scene card, a beat a beat card, a character a character card, and
 * the rest notes that keep their outline kind as their subtype.
 *
 * The cards are the plan's, not bindings: a scene or beat on the track is
 * spoken for by its outline row, and the project's rule is one plan item per
 * scene (`claimedInScript`). Sending again does not make a card twice: a card
 * of the same kind and title under the same parent stands in, and the rows
 * under it land under it. A row inside another chosen row goes with that row.
 */

const CARD_KIND: Record<string, string> = {
  chapter: 'frame',
  scene: 'scene',
  beat: 'beat',
  character: 'character',
};

export interface SentToSculptor {
  file: ProjectFile;
  boardId: BoardId;
  /** Cards made. */
  made: number;
  /** Rows whose card was on the board already, and were not made again. */
  already: number;
}

export const sendRowsToSculptor = (file: ProjectFile, outline: Outline, rowIds: readonly OutlineItemId[]): SentToSculptor => {
  let current = file;
  let board = boardsOf(current)[0];
  if (!board) {
    const created = createBoard(current);
    current = created.file;
    board = created.board;
  }
  const boardId = board.id;

  const byId = new Map(outline.items.map((row) => [row.id as string, row]));
  const chosen = new Set(rowIds.map((id) => id as string));
  const insideChosen = (row: OutlineItem): boolean => {
    for (let at = row.parentId; at; at = byId.get(at as string)?.parentId ?? null) {
      if (chosen.has(at as string)) return true;
    }
    return false;
  };
  // In the outline's reading order, so the cards come out in it.
  const order: OutlineItem[] = [];
  const walk = (parentId: OutlineItemId | null): void => {
    for (const row of outlineChildren(outline, parentId)) {
      order.push(row);
      walk(row.id);
    }
  };
  walk(null);
  const tops = order.filter((row) => chosen.has(row.id as string) && !insideChosen(row));

  let made = 0;
  let already = 0;
  const existingCard = (row: OutlineItem, kind: string, parentId: SculptorNodeId | null): SculptorNodeId | null => {
    const title = row.title.trim();
    if (!title) return null;
    const now = findBoard(current, boardId);
    const node = now?.nodes.find((one) => one.parentId === parentId && one.kind === kind && one.title.trim() === title);
    return node ? node.id : null;
  };

  const place = (row: OutlineItem, parentId: SculptorNodeId | null): void => {
    const kind = CARD_KIND[row.kind] ?? 'note';
    let nodeId = existingCard(row, kind, parentId);
    if (nodeId) {
      already += 1;
    } else {
      const added = addNode(current, boardId, {
        parentId,
        kind,
        title: row.title,
        note: row.body,
        ...(kind === 'note' && row.kind !== 'note' ? { subtype: row.kind } : {}),
      });
      if (!added.nodeId) return;
      current = added.file;
      nodeId = added.nodeId;
      made += 1;
    }
    for (const child of outlineChildren(outline, row.id)) place(child, nodeId);
  };
  for (const row of tops) place(row, null);
  return { file: current, boardId, made, already };
};
