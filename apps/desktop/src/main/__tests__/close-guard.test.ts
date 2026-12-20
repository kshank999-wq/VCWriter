import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Closing VC Writer asks first (from Ken, December 2026). */

const showMessageBoxSync = vi.fn();
const quit = vi.fn();
vi.mock('electron', () => ({ app: { quit }, dialog: { showMessageBoxSync } }));
vi.mock('../i18n', () => ({ t: (english: string) => english }));

const fakeWindow = () => {
  let handler: ((event: { preventDefault(): void }) => void) | null = null;
  return {
    on: (name: string, listener: typeof handler) => {
      if (name === 'close') handler = listener;
    },
    close: () => {
      const event = { prevented: false, preventDefault() { this.prevented = true; } };
      handler?.(event);
      return event.prevented;
    },
  };
};

beforeEach(() => {
  vi.resetModules();
  showMessageBoxSync.mockReset();
  quit.mockReset();
});

describe('closing the workspace', () => {
  it('asks, with Cancel the default, and stays open on Cancel', async () => {
    const { guardClose } = await import('../close-guard');
    const window = fakeWindow();
    guardClose(window as never);
    showMessageBoxSync.mockReturnValue(1);
    expect(window.close()).toBe(true);
    const options = showMessageBoxSync.mock.calls[0]![1];
    expect(options).toMatchObject({ message: 'Close VC Writer?', buttons: ['Close VC Writer', 'Cancel'], defaultId: 1, cancelId: 1 });
  });

  it('closes on yes, and does not ask a second time', async () => {
    const { guardClose } = await import('../close-guard');
    const window = fakeWindow();
    guardClose(window as never);
    showMessageBoxSync.mockReturnValue(0);
    expect(window.close()).toBe(false);
    expect(window.close()).toBe(false);
    expect(showMessageBoxSync).toHaveBeenCalledTimes(1);
  });

  it('lets an update close the program without asking', async () => {
    const { allowClose, guardClose } = await import('../close-guard');
    const window = fakeWindow();
    guardClose(window as never);
    allowClose();
    expect(window.close()).toBe(false);
    expect(showMessageBoxSync).not.toHaveBeenCalled();
  });
});
