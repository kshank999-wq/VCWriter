// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  addItem,
  createOutline,
  createProjectFile,
  keepLinked,
  passagesOf,
  promoteAll,
  addResearchItem,
  fileNoteUnder,
  findOutline,
  type BeatId,
  type OutlineItemId,
  type ProjectFile,
} from '@vcwriter/domain';
import { BeatWriter } from '../components/BeatWriter';
import { MasterPanel } from '../components/MasterPanel';
import { MasterTimeline } from '../components/MasterTimeline';

/**
 * A book's passages (from Ken, 15 November): rows below a subsection print
 * under it with no heading, and are listed in the subsection's screen to
 * rename, open and add to.
 */

afterEach(cleanup);

const book = (deeper = false): ProjectFile => {
  let file: ProjectFile = createProjectFile({ title: 'Villains', format: 'instructional' });
  const starters = new Set(file.units.map((one) => one.id as string));
  file = { ...file, units: [], beats: file.beats.filter((one) => !starters.has(one.unitId as string)) };
  const made = createOutline(file, { name: 'Outline' });
  file = made.file;
  const id = made.outline.id;
  const rows: Record<string, OutlineItemId> = {};
  const add = (key: string, kind: string, title: string, parent?: string) => {
    const r = addItem(file, id, { kind, title, ...(parent ? { parentId: rows[parent]! } : {}) });
    file = r.file;
    rows[key] = r.itemId!;
  };
  add('s1', 'scene', 'Publishers');
  add('b1', 'beat', 'Big boys', 's1');
  add('bb1', 'beat', 'Major houses', 'b1');
  add('bb2', 'beat', 'Major studios', 'b1');
  if (deeper) add('bbb', 'beat', 'Brain surgeon', 'bb2');
  add('b2', 'beat', 'Independents', 's1');
  return promoteAll(file, id).file;
};

const beatTitled = (file: ProjectFile, title: string) => file.beats.find((beat) => beat.title === title)!;

function Writer({ initial, title }: { initial: ProjectFile; title: string }) {
  const [file, setFile] = useState(initial);
  const [open, setOpen] = useState<BeatId>(beatTitled(initial, title).id);
  const beat = file.beats.find((one) => one.id === open)!;
  return (
    <>
      <span data-testid="open">{beat.title}</span>
      <span data-testid="passages">{passagesOf(file, beatTitled(file, 'Big boys').id).map((one) => one.title).join('|')}</span>
      <BeatWriter file={file} beat={beat} onUpdate={(mutate) => setFile((current) => keepLinked(current, mutate(current)))} onOpenBeat={setOpen} />
    </>
  );
}

describe('passages of a subsection', () => {
  it('print in the manuscript under a bold heading of their own, with no number', () => {
    const file = book();
    render(
      <MasterPanel
        file={file}
        selectedBeatId={null}
        onSelectBeat={() => undefined}
        onUpdate={() => undefined}
        focusMode={false}
        focusTitleBeatId={null}
        onTitleFocused={() => undefined}
        dictationShortcut={null}
      />,
    );
    const headings = [...document.querySelectorAll('.book-heading.subsection')].map((node) => node.textContent ?? '');
    expect(headings.some((text) => text.includes('Big Boys'))).toBe(true);
    expect(headings.some((text) => text.includes('Independents'))).toBe(true);
    // From Ken, 6 December: a passage's name prints as a bold heading, never numbered.
    const passageHeads = [...document.querySelectorAll('.book-heading.passage')].map((node) => node.textContent ?? '');
    expect(passageHeads.some((text) => text.includes('Major Houses'))).toBe(true);
    expect(passageHeads.some((text) => /\d/.test(text.replace(/Heading (on|off)/, '')))).toBe(false);
    expect(screen.queryByDisplayValue('Major houses')).toBeNull();
  });

  it('are listed beside the subsection’s page, to open, rename and add to', () => {
    render(<Writer initial={book()} title="Big boys" />);
    // The notes start folded (from Ken, 21 November): opened as a writer opens them.
    fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    expect(screen.getByRole('heading', { name: 'Passages' })).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue('Major houses'), { target: { value: 'The Big Five' } });
    expect(screen.getByTestId('passages').textContent).toBe('The Big Five|Major studios');
    // Reordered from the list, and the page follows.
    fireEvent.click(screen.getByRole('button', { name: 'Move The Big Five down' }));
    expect(screen.getByTestId('passages').textContent).toBe('Major studios|The Big Five');
    expect((screen.getByRole('button', { name: 'Move The Big Five down' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Move The Big Five up' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Passage' }));
    expect(screen.getByTestId('passages').textContent).toBe('The Big Five|Major studios|New passage');

    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]!);
    expect(screen.getByTestId('open').textContent).toBe('The Big Five');
    expect(screen.getByText(/A passage of/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Back to the subsection/ }));
    expect(screen.getByTestId('open').textContent).toBe('Big boys');
  });
});

describe('the track folds a subsection out to its passages (from Ken, 6 December)', () => {
  it('opens level by level, like the outline', () => {
    window.localStorage.clear();
    const file = book(true);
    const opened: string[] = [];
    render(
      <MasterTimeline
        file={file}
        selectedBeatId={null}
        onSelectBeat={() => undefined}
        onOpenBeat={(id) => opened.push(id as string)}
        onUpdate={() => undefined}
        pixelsPerPage={120}
        onZoom={() => undefined}
        inspectorOpen
        onToggleInspector={() => undefined}
        onAddScene={() => undefined}
        onAddBeat={() => undefined}
        onAddTrack={() => undefined}
        onAddAct={() => undefined}
        onOpenTrack={() => undefined}
      />,
    );
    expect(screen.queryByText('Major houses')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show the 3 passages of Big boys/ }));
    expect(screen.getByText('Major houses')).toBeTruthy();
    expect(screen.getByText('Major studios')).toBeTruthy();
    expect(screen.queryByText('Brain surgeon')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show what is under Major studios/ }));
    expect(screen.getByText('Brain surgeon')).toBeTruthy();
    fireEvent.doubleClick(screen.getByText('Brain surgeon'));
    expect(opened).toEqual([beatTitled(file, 'Brain surgeon').id]);
  });
});

describe('notes dropped on a passage (from Ken, 6 December)', () => {
  it('show beside its subsection, saying which passage, and drag onto the page', () => {
    let file = book();
    file = addResearchItem(file, { categoryId: file.researchCategories[0]!.id, title: 'Advance money', body: 'They pay you up front.' });
    const noteId = file.researchItems.at(-1)!.id;
    const outline = file.outlines![0]!;
    const houses = findOutline(file, outline.id)!.items.find((one) => one.title === 'Major houses')!;
    file = fileNoteUnder(file, noteId, { kind: 'plan', itemId: houses.id });
    render(<Writer initial={file} title="Big boys" />);
    fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    expect(screen.getByText('From the passage Major houses')).toBeTruthy();
    const store = new Map<string, string>();
    const dataTransfer = {
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? '',
      get types() {
        return [...store.keys()];
      },
      effectAllowed: 'copy',
      dropEffect: 'copy',
    };
    fireEvent.dragStart(screen.getByText('Advance money').closest('button')!, { dataTransfer });
    fireEvent.drop(document.querySelector('.writer-sheet')!, { dataTransfer });
    expect(screen.getAllByDisplayValue('They pay you up front.').length).toBeGreaterThan(0);
  });
});
