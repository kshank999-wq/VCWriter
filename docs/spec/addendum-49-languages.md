# Addendum 49 — VC Writer in other languages

From Ken, 4 December 2026: *create international language packs for
international sales … start with Spanish.*

## How it works

- **The English phrase is its own key** (`renderer/i18n`): `t('Save as…')`.
  The code stays readable in English, a phrase with no translation yet shows
  in English rather than as a key, and a language pack is one table from the
  English phrase to its own (`i18n/es.ts`). `{name}` in a phrase is filled
  from the values passed.
- `N_('…')` marks a phrase written down before a language is chosen (a
  constant: the page bar's names, the colour schemes, the save states); the
  screen that shows it says `t(phrase)`. `i18n/terms.ts` lists the domain's
  words the same way: format names and descriptions, the nouns (Scene,
  Chapter, Section…), the voices' accents.
- **The language** is a preference, `vcwriter.language`: *Same as this
  computer* (the default, English where VC Writer does not have the
  computer's) or a language chosen in **Preferences → Language**. It takes
  effect at once: `useLanguage()` re-renders what it touches, and the menus are
  rebuilt.
- The Mac's own menu items (Undo, Cut, Quit…) are Electron roles; the renderer
  hands their labels over with the menus (`RoleLabels`). The main process
  finds the File and Help menus by id, not by name.
- The spell checker follows the language on Windows (`spelling:language`): its
  dictionary first, US English beside it for borrowed words. A Mac checks each
  word in its own language by itself.
- **Checks** (`i18n.test.ts`): every phrase the code marks has a Spanish
  entry; every `{placeholder}` of the English is in the Spanish and none is
  added; nothing is empty; the menus keep their ids and commands in Spanish.
  `pnpm typecheck` does not check the pack — the test does, so a new
  `t('…')` without Spanish fails the suite.

## Spanish

Neutral Spanish for Spain and Latin America: *tú*, *equipo* for the
computer. Writing terms as Spanish-speaking writers use them: *guion*,
*escena*, *beat* (kept, as the industry does), *manuscrito*, *tramas* for the
plot tracks. Rooms: Investigación, Escultor de historias, Esquema,
Maquetación, Clasificador de notas; Read back is *Escuchar*. A first pass by
machine; a native-speaking writer should review it before launch.

## Done (pass 1, 4 December 2026)

The menu bar (and the Mac's), the page bar and the rooms on it, the title bar,
the section headers, the format on the bar, the start screen, Preferences
(with Language), the update window and bar, and Read aloud.

## Still English

- Every other screen: the workspace's panels and dialogs, the rooms, the
  editors, Layout, the Document workspace and its ribbon, Account. They are
  translated a pass at a time, module by module; each pass adds its phrases
  to `es.ts`, and the test holds it complete.
- The writing tools that are English underneath: grammar, Edit Check,
  AutoCorrect (said so in Spanish under Preferences), the thesaurus.
- **Dictation**: the speech model is Whisper base **English** (`.en`);
  Spanish needs the multilingual model and a language token.
- The natural voices are English; the model has Spanish voices to add.
- The main process's own messages (errors from saving, updating), the website,
  the phone app and the emails.
