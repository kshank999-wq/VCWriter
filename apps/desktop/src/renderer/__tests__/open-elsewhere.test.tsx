// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { createProjectFile, type ProjectFile } from '@vcwriter/domain';
import { useProject } from '../use-project';
import { ElsewhereNotice } from '../components/ElsewhereNotice';

/**
 * One project, open in one place (addendum 29 §12, from Ken: *if you're
 * working off of a Google Drive and you have multiple copies on different
 * computers … I want to make sure I'm not overwriting on one computer or
 * another the latest version*). The act, not the rule: does the second window
 * take a keystroke, and does it write?
 */
const OFFICE = { computer: 'OFFICE-PC', sameComputer: false, openedAt: '2026-12-07T09:00:00Z', beatAt: '2026-12-07T09:59:00Z' };

const host = (open: Record<string, unknown>, save: Record<string, unknown> = { ok: true, data: { contentHash: 'h2', written: true } }) => {
  const api = {
    openProjectAtPath: vi.fn(async () => open),
    saveProject: vi.fn(async () => save),
    claimProject: vi.fn(async () => ({ ok: true, data: { ...(open.data as object), heldBy: undefined } })),
    releaseProject: vi.fn(async () => ({ ok: true, data: true })),
    onProjectLost: vi.fn(() => () => undefined),
  };
  (window as unknown as { vcwriter: unknown }).vcwriter = api;
  return api;
};

afterEach(() => {
  cleanup();
  delete (window as unknown as { vcwriter?: unknown }).vcwriter;
});

const retitle = (title: string) => (file: ProjectFile) => ({ ...file, project: { ...file.project, title } });

describe('a project already open on another computer', () => {
  it('opens read-only, says where, takes no keystroke and writes nothing', async () => {
    const file = createProjectFile({ title: 'Villains', format: 'instructional' });
    const api = host({ ok: true, data: { path: '/drive/Villains.vcw', file, contentHash: 'h1', heldBy: OFFICE } });
    const seen = renderHook(() => useProject(true));
    await act(() => seen.result.current.openProjectAtPath('/drive/Villains.vcw'));

    expect(seen.result.current.elsewhere).toEqual({ why: 'held', heldBy: OFFICE });
    act(() => seen.result.current.update(retitle('Typed on the laptop')));
    expect(seen.result.current.file?.project.title).toBe('Villains');
    await act(() => seen.result.current.saveNow());
    expect(api.saveProject).not.toHaveBeenCalled();

    // Closed there: Check again, and it is this window's, from the latest.
    await act(() => seen.result.current.claim(false));
    expect(api.claimProject).toHaveBeenCalledWith({ path: '/drive/Villains.vcw', force: false });
    expect(seen.result.current.elsewhere).toBeNull();
    act(() => seen.result.current.update(retitle('Now it types')));
    expect(seen.result.current.file?.project.title).toBe('Now it types');
  });

  it('stops writing, and keeps what was typed, when a save finds the file changed elsewhere', async () => {
    const file = createProjectFile({ title: 'Villains', format: 'instructional' });
    const api = host(
      { ok: true, data: { path: '/drive/Villains.vcw', file, contentHash: 'h1' } },
      { ok: false, error: 'changed', code: 'changed' },
    );
    const seen = renderHook(() => useProject(true));
    await act(() => seen.result.current.openProjectAtPath('/drive/Villains.vcw'));
    act(() => seen.result.current.update(retitle('Written here')));
    await act(() => seen.result.current.saveNow());

    expect(seen.result.current.elsewhere).toEqual({ why: 'changed' });
    expect(seen.result.current.unsaved).toBe(true);
    expect(seen.result.current.error).toBeNull();
    expect(seen.result.current.file?.project.title).toBe('Written here');
    expect(seen.result.current.refused).toBe(0);
    act(() => seen.result.current.update(retitle('Refused')));
    await act(() => seen.result.current.saveNow());
    expect(api.saveProject).toHaveBeenCalledTimes(1);
    // Each refused edit is counted, so the bar saying why can flash (from Ken:
    // the first rename took, and none after it did).
    expect(seen.result.current.refused).toBe(1);
    act(() => seen.result.current.update(retitle('Refused again')));
    expect(seen.result.current.refused).toBe(2);

    render(<ElsewhereNotice elsewhere={seen.result.current.elsewhere} unsaved refused={2} onClaim={() => undefined} onSaveCopy={() => undefined} />);
    expect(screen.getByRole('alert').classList.contains('refused')).toBe(true);
  });
});

describe('the warning', () => {
  it('names the computer and offers Check again and Edit here anyway', async () => {
    const onClaim = vi.fn();
    render(<ElsewhereNotice elsewhere={{ why: 'held', heldBy: OFFICE }} unsaved={false} onClaim={onClaim} onSaveCopy={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toContain('OFFICE-PC');
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(onClaim).toHaveBeenCalledWith(false));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Edit here anyway' }));
    await waitFor(() => expect(onClaim).toHaveBeenCalledWith(true));
    expect(screen.queryByRole('button', { name: 'Save a copy' })).toBeNull();
  });

  /**
   * From Ken, December 2026: closed on the Mac, Check again on the PC said
   * nothing. Google Drive is slow to carry *closed* across, so Check again
   * says it is still open there and goes on looking by itself.
   */
  it('says when it is still open there, and opens by itself once the other computer lets go', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let open = true;
    (window as unknown as { vcwriter: unknown }).vcwriter = {
      projectHeldBy: vi.fn(async () => ({ ok: true, data: open ? OFFICE : null })),
    };
    const onClaim = vi.fn();
    render(<ElsewhereNotice elsewhere={{ why: 'held', heldBy: OFFICE }} unsaved={false} path="/drive/Villains.vcw" onClaim={onClaim} onSaveCopy={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Still open there/));
    expect(onClaim).not.toHaveBeenCalled();
    open = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    await waitFor(() => expect(onClaim).toHaveBeenCalledWith(false));
    vi.useRealTimers();
  });

  it('after a save elsewhere, offers the latest and a copy of what was written here', () => {
    const onClaim = vi.fn();
    const onSaveCopy = vi.fn();
    render(<ElsewhereNotice elsewhere={{ why: 'changed' }} unsaved onClaim={onClaim} onSaveCopy={onSaveCopy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save a copy' }));
    expect(onSaveCopy).toHaveBeenCalled();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Open the latest' }));
    expect(onClaim).not.toHaveBeenCalled();
  });
});
