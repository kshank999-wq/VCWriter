// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { addBeat, addUnit, beatsForUnit, createProjectFile, unitsInStoryOrder, type ProjectFile } from '@vcwriter/domain';
import { MasterTimeline } from '../components/MasterTimeline';

/**
 * **Renamed where it stands** (from Ken, December 2026: *you should be able to
 * double click it and rename it … it should be the same for all the beats and
 * all the scenes*). A double-click on a name edits it on the track; a
 * double-click beside it still opens the scene or the beat.
 */
afterEach(cleanup);

let latest: ProjectFile | null = null;
const openUnit = vi.fn();
const openBeat = vi.fn();

function Track({ start }: { start: ProjectFile }) {
  const [file, setFile] = useState(start);
  latest = file;
  return (
    <MasterTimeline
      file={file}
      selectedBeatId={null}
      onSelectBeat={() => undefined}
      onUpdate={(mutate) => setFile((current) => mutate(current))}
      pixelsPerPage={160}
      onZoom={() => undefined}
      inspectorOpen={false}
      onToggleInspector={() => undefined}
      onAddScene={() => undefined}
      onAddBeat={() => undefined}
      onAddTrack={() => undefined}
      onAddAct={() => undefined}
      onOpenTrack={() => undefined}
      onOpenUnit={openUnit}
      onOpenBeat={openBeat}
    />
  );
}

const script = (): ProjectFile => {
  let file = createProjectFile({ title: 'Spirits', format: 'screenplay' });
  const made = addUnit(file, { trackId: file.tracks[0]!.id });
  file = made.file;
  file = addBeat(file, { unitId: made.unit.id }).file;
  return file;
};

describe('renaming on the track', () => {
  it('renames any scene and any beat by double-clicking its name, untitled ones included', () => {
    render(<Track start={script()} />);
    const untitledScenes = () => screen.getAllByText('Untitled scene');
    fireEvent.doubleClick(untitledScenes()[0]!);
    const sceneBox = screen.getByRole('textbox', { name: 'Scene name' });
    fireEvent.change(sceneBox, { target: { value: 'The Kitchen' } });
    fireEvent.keyDown(sceneBox, { key: 'Enter' });
    const second = unitsInStoryOrder(latest!)[1]!;
    expect(second.title).toBe('The Kitchen');
    expect(openUnit).not.toHaveBeenCalled();

    fireEvent.doubleClick(screen.getAllByText('Untitled beat')[0]!);
    const beatBox = screen.getByRole('textbox', { name: 'Beat name' });
    fireEvent.change(beatBox, { target: { value: 'She hears it' } });
    fireEvent.blur(beatBox);
    expect(beatsForUnit(latest!, unitsInStoryOrder(latest!)[1]!.id)[0]!.title).toBe('She hears it');
    expect(openBeat).not.toHaveBeenCalled();
  });

  it('leaves the name as it was on Escape', () => {
    render(<Track start={script()} />);
    fireEvent.doubleClick(screen.getAllByText('Untitled scene')[0]!);
    const box = screen.getByRole('textbox', { name: 'Scene name' });
    fireEvent.change(box, { target: { value: 'Never mind' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(unitsInStoryOrder(latest!).map((unit) => unit.title)).not.toContain('Never mind');
  });
});
