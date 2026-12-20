import { describe, expect, it } from 'vitest';
import {
  addItem,
  adoptScriptIntoOutline,
  alignOutlineToScript,
  boardsOf,
  childrenOf,
  createOutline,
  createProjectFile,
  findOutline,
  keepLinked,
  promoteAll,
  rootsOf,
  sendRowsToSculptor,
  type OutlineItemId,
  type ProjectFile,
} from '../index.js';

describe('a script’s outline mirrors its track', () => {
  it('takes in the opening scene and beat of a new screenplay', () => {
    let file: ProjectFile = createProjectFile({ title: 'Spirits', format: 'screenplay' });
    const made = createOutline(file);
    file = alignOutlineToScript(adoptScriptIntoOutline(made.file));
    const rows = findOutline(file, made.outline.id)!.items;
    expect(rows.map((row) => [row.kind, row.title])).toEqual([
      ['scene', 'Opening Scene'],
      ['beat', 'Opening beat'],
    ]);
    expect(rows.every((row) => row.boundUnitId || row.boundBeatId)).toBe(true);
  });

  it('leaves a new book’s untouched starting chapter out, as before', () => {
    const made = createOutline(createProjectFile({ title: 'The Bell', format: 'novel' }));
    expect(adoptScriptIntoOutline(made.file)).toBe(made.file);
  });
});

describe('send to the Sculptor', () => {
  const planned = () => {
    let file: ProjectFile = createProjectFile({ title: 'Blackout', format: 'screenplay' });
    const made = createOutline(file);
    file = made.file;
    const id = made.outline.id;
    const add = (kind: string, title: string, parentId?: OutlineItemId) => {
      const r = addItem(file, id, { kind, title, ...(parentId ? { parentId } : {}) });
      file = r.file;
      return r.itemId as OutlineItemId;
    };
    const one = add('scene', 'Warehouse');
    add('beat', 'Mara enters', one);
    add('idea', 'The case is empty', one);
    const two = add('scene', 'Rooftop');
    return { file, id, one, two };
  };

  it('makes the chosen rows cards in the outline’s shape, on a board made for them', () => {
    const { file, id, one, two } = planned();
    const sent = sendRowsToSculptor(file, findOutline(file, id)!, [two, one]);
    expect(sent.made).toBe(4);
    const board = boardsOf(sent.file)[0]!;
    const tops = rootsOf(board);
    expect(tops.map((node) => [node.kind, node.title])).toEqual([
      ['scene', 'Warehouse'],
      ['scene', 'Rooftop'],
    ]);
    expect(childrenOf(board, tops[0]!.id).map((node) => [node.kind, node.subtype, node.title])).toEqual([
      ['beat', '', 'Mara enters'],
      ['note', 'idea', 'The case is empty'],
    ]);
  });

  it('does not make a card twice when the rows are sent again', () => {
    const { file, id, one } = planned();
    const onTrack = keepLinked(file, promoteAll(file, id).file);
    const first = sendRowsToSculptor(onTrack, findOutline(onTrack, id)!, [one]);
    expect(first.made).toBe(3);
    const again = sendRowsToSculptor(first.file, findOutline(first.file, id)!, [one]);
    expect(again.made).toBe(0);
    expect(again.already).toBe(3);
    expect(boardsOf(again.file)[0]!.nodes).toHaveLength(3);
  });
});
