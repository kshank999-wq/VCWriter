import { app, Menu, shell, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';

/**
 * The native application menu (addendum 02 §13).
 *
 * The menus themselves are described once, in the renderer, and the shape of
 * that description is mirrored here: this process builds the real menu from
 * it and sends the command name back to the window that was focused when the
 * item was chosen. Nothing about what a command *does* is known here.
 *
 * macOS needs this for a second reason. An Electron application with no menu
 * loses ⌘C, ⌘V and ⌘A entirely, because on a Mac those live on the menu and
 * nowhere else — so the standard editing roles are added whether or not the
 * renderer asks for them.
 */

export interface MenuSpec {
  id: string;
  label: string;
  items: ({ command: string; label: string; accelerator?: string; checkable?: boolean } | null)[];
}

const isMac = process.platform === 'darwin';

/**
 * The platform's own items in the writer's language (addendum 49): Undo, Cut,
 * Quit and the rest are Electron's roles, and a role keeps its behaviour with
 * a label of our own. Absent words stay as Electron says them.
 */
export type RoleLabels = Partial<
  Record<
    | 'edit' | 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'pasteAndMatchStyle' | 'delete' | 'selectAll'
    | 'about' | 'preferences' | 'services' | 'hide' | 'hideOthers' | 'unhide' | 'quit' | 'help',
    string
  >
>;

export const applyApplicationMenu = (
  spec: readonly MenuSpec[],
  checked: readonly string[],
  send: (command: string) => void,
  labels: RoleLabels = {},
): void => {
  const ticked = new Set(checked);
  const named = <T extends object>(item: T, key: keyof RoleLabels): T => (labels[key] ? { ...item, label: labels[key] } : item);

  const fromSpec: (MenuItemConstructorOptions & { id: string })[] = spec.map((menu) => ({
    id: menu.id,
    label: menu.label,
    submenu: menu.items.map((item) =>
      item === null
        ? { type: 'separator' as const }
        : {
            label: item.label,
            ...(item.accelerator ? { accelerator: item.accelerator } : {}),
            ...(item.checkable ? { type: 'checkbox' as const, checked: ticked.has(item.command) } : {}),
            click: () => send(item.command),
          },
    ),
  }));

  /**
   * The clipboard and undo, as roles rather than commands. These are the
   * window manager's to handle — the renderer has no idea what is selected
   * in which text box — and on a Mac they do not work at all without being
   * on the menu.
   */
  const editing: MenuItemConstructorOptions = {
    label: labels.edit ?? 'Edit',
    submenu: [
      named({ role: 'undo' as const }, 'undo'),
      named({ role: 'redo' as const }, 'redo'),
      { type: 'separator' },
      named({ role: 'cut' as const }, 'cut'),
      named({ role: 'copy' as const }, 'copy'),
      named({ role: 'paste' as const }, 'paste'),
      ...(isMac ? [named({ role: 'pasteAndMatchStyle' as const }, 'pasteAndMatchStyle')] : []),
      named({ role: 'delete' as const }, 'delete'),
      named({ role: 'selectAll' as const }, 'selectAll'),
    ],
  };

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              named({ role: 'about' as const }, 'about'),
              { type: 'separator' as const },
              { label: labels.preferences ?? 'Preferences…', accelerator: 'Cmd+,', click: () => send('file.preferences') },
              { type: 'separator' as const },
              named({ role: 'services' as const }, 'services'),
              { type: 'separator' as const },
              named({ role: 'hide' as const }, 'hide'),
              named({ role: 'hideOthers' as const }, 'hideOthers'),
              named({ role: 'unhide' as const }, 'unhide'),
              { type: 'separator' as const },
              named({ role: 'quit' as const }, 'quit'),
            ],
          } as MenuItemConstructorOptions,
        ]
      : []),
    // File first, then the platform's editing roles, then the rest of ours.
    // Found by id, not by name: in Spanish the File menu is *Archivo*.
    ...fromSpec.filter((menu) => menu.id === 'file'),
    editing,
    ...fromSpec.filter((menu) => menu.id !== 'file' && menu.id !== 'help'),
    {
      role: 'help',
      ...(labels.help ? { label: labels.help } : {}),
      submenu: [
        ...(fromSpec.find((menu) => menu.id === 'help')?.submenu as MenuItemConstructorOptions[]) ?? [],
        { type: 'separator' },
        { label: 'vc-writer.com', click: () => void shell.openExternal('https://vc-writer.com') },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

/** Sends a command to a window, if there still is one. */
export const commandSender =
  (getWindow: () => BrowserWindow | null) =>
  (command: string): void => {
    const window = getWindow();
    if (window && !window.isDestroyed()) window.webContents.send('menu:command', command);
  };
