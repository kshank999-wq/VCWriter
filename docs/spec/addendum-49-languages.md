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

## §9 Writing in Spanish (5 December 2026)

From Ken: *we need everything, including the spellcheck and the edit
functions, to edit in Spanish.*

**The language a book is written in is the project's**, not the program's:
`settings.writingLanguage` (`en` | `es`, absent is English), read through
`writingLanguageOf`. A new project takes the language VC Writer is in; the
Edit Check's bar and Project home both have **Written in** to change it.
Changing it clears the last check, whose findings were the other
language's. The menus keep following Preferences, so a writer can keep the
program in English and write a novel in Spanish.

What follows the writing language:

- **Spelling.** The bundled Spanish Hunspell dictionary (`dictionary-es`
  4.0.0, the LibreOffice dictionary; MPL-1.1 of its three licences), read
  the first time a Spanish project opens. It serves the right-click menu, the
  red underline (Windows: the system's Spanish dictionary is selected; the
  Mac checks each word in its own language) and the Edit Check, where it
  takes Harper's place: Harper reads English only. As in English, a
  capitalised unknown word is asked about as a possible name, and one in
  speech as the character's own.
- **The Edit Check's rules** (`edit-rules-es.ts`): the opening ¿ and ¡,
  dialogue opened with a raya and incises between rayas, the full stop
  after « », the accent on an interrogative (*¿qué*, *¿por qué*), *a el* and
  *de el*, *dequeísmo*, the impersonal *haber*, *he echo*, *haber si*, *va
  haber*, *más mejor*, *detrás mío*, pleonasms, *sólo*; Spanish qualifiers,
  wordy phrases, clichés, the passive with *ser*, a general verb with a
  *-mente* adverb, three *-mente* adverbs in a sentence; point of view and
  tense by subject pronoun or name; a screenplay's INT./EXT., time of day
  and capitals. Messages are in Spanish, being about Spanish prose. Speech
  (quotes, and what the rayas give a speaker) is the character's: only the
  mechanical rules read it. Of the Daily Editor's checks only the script's
  shape comes through, said in Spanish; its English checks are left out.
- **The AI check and the scene read** are told the book is Spanish and answer
  in Spanish; the rewrite guard knows Spanish cues and « ».
- **The thesaurus**: OpenThesaurus's Tesauro Español (LibreOffice
  `th_es_v2`, LGPL-2.1), one line a word like the English, found from a form
  by rough Spanish stems (*caminó* → *caminar*). WordNet's stronger verbs
  are English and are not offered for a Spanish book.

Not yet Spanish: AutoCorrect's list, dictation and the natural voices (below).

## §10 Pass 6: Layout, the Note Sorter, the page dialogs (5 December 2026)

Layout, Book settings, the title, copyright, chapter, cast and back-matter
pages, the Note Sorter, Find, Scene, Marker, Import, New episode and eBook
export are in Spanish.

- **A sentence keeps its markup.** Help text that italicises a word or names
  a value mid-sentence is one phrase, not fragments:
  `tr('… belong to <0>that</0> page', { 0: (s) => <em>{s}</em> })`
  (`i18n/rich.tsx`). The translation moves `<0>…</0>` and `{name}` where its
  own word order puts them; the test holds every run and value present.
- **A name the domain made** — *Half title*, *Chapter 3*, a trim's note — is
  said with `td()`: the pack's word where it has one, the word with its number
  for a numbered division, and a title the writer typed as it is. The domain
  words are listed in `i18n/terms.ts`.
- The running heads' summary under the two selects is built in the renderer
  for a language other than English, from the same words the tops print.

## §11 Pass 7: the Character Creator and the story panels (5 December 2026)

The Character Creator (overview, traits and moments, arc, relationships),
the Character map and review, the beat's right-click menu and its dialogs
(index, glossary, appendix, setup and payoff, theme or motif, link, figure),
Themes and motifs, Setups and payoffs, Locations, Links, the Story Grid, the
Narrative map with its states, resources and playthrough, the A/V sheet,
Reports, Read back, Script options, Graphics, the Index and the episode list
are in Spanish. The Creator's counts and summaries, which the domain says in
English, are built in the renderer from the same counts.

## §12 Pass 8: the rest of the renderer (5 December 2026)

The remaining 83 files: the Document workspace and its ribbon, the
References panel and citation dialogs, Page setup, the back-matter, title,
chapter and designed-page dialogs, Reports, Import, Activation, the phone
inbox and transfer, the Graveyard, and the long tail. About 1,160 phrases.

- Sentences assembled from template strings are whole `t()` sentences with
  named values, so Spanish can reorder them. Where the English made a
  sentence from a fragment plus a tail ("{n} citations have" … "lost their
  source"), each count is now its own whole sentence.
- Labels in module-level tables (ribbon tabs and margin presets, script
  format presets, import wording, title-page parts) are marked with `N_()`
  and translated where they are drawn.
- Values that only look like words stay out of `t()`: CSS classes, storage
  and preference keys, SVG paths, select values, selectors. A selector that
  finds a field by its label builds the label with the same `t()` call.

## §13 Language packs (6 December 2026)

From Ken: *for like Pakistani and Chinese and all that, can we have packs
for those things?* Yes: a language other than English and Spanish is a
**pack**, a file of data and nothing else, added without a new release.

- **The format** (`packages/domain/src/language-pack.ts`): `{format: 1, id,
  name, englishName, locale, direction: ltr|rtl, version, translators,
  phrases}`. The English phrase is the key, as everywhere in the renderer.
  Ids are language tags: `fr`, `pt-BR`, `zh-Hans`, `ur`. English is never a
  pack.
- **Read before use, whoever made it.** A phrase whose blanks (`{count}`) or
  marked runs (`<0>…</0>`) differ from its English is dropped and the English
  shows; a blank value is "not translated yet", not a fault. A pack carries
  no code, so loading one cannot run anything or break a screen.
- **Where packs live.** The desktop keeps them in
  `userData/language-packs/<id>.json` (`main/language-packs.ts`); the browser
  preview keeps them in its own storage. The installed packs are read before
  the first screen is drawn, so a writer who chose one opens in it.
- **Spanish stays built in.** A Spanish pack from vc-writer.com replaces it
  only when its version is newer, so corrections reach writers without an
  installer, and a stale download never hides a later program's Spanish.
  Removing it brings the built-in Spanish back.
- **vc-writer.com publishes** `/language-packs/index.json` (the catalog) and
  one file per pack. Today that is Spanish, written from `es.ts` by
  `WRITE_PACKS=1 npx vitest run language-packs`, and the same test fails
  when the published Spanish and the program's drift apart.
- **Preferences ▸ Language** lists the installed packs (with Remove), the
  site's (Download, Update, or Up to date, with how much of the program each
  covers), **Load a pack from a file…**, and **Export phrases for
  translation…**: every phrase, with the chosen language's filled in, in the
  pack's own shape, so a translator fills it in and loads it back.
- **The writing language is separate.** A pack translates the program; it
  brings no spelling dictionary or Edit Check rules, so a new project made
  while the program is in French is written in English (§9) until said
  otherwise.
- **Right to left.** A pack says its direction and the page's `dir` follows
  it. The layout has not been gone over for right-to-left: Urdu and Arabic
  need that pass, and Nastaliq or Naskh fonts, before a pack is offered.
  Chinese and Japanese need CJK fonts and their own word counts (characters,
  not spaces). Every pack needs a native speaker's review before it is
  published.

## §14 The messages: main process and domain (6 December 2026)

From Ken: *translate those messages too* — the sentences that were still
English after §12 because the renderer does not write them.

- **The domain** says a sentence to the writer through `tx('… {name} …',
  {name})` (`packages/domain/src/say.ts`), with named blanks instead of
  spliced strings, one whole sentence per plural form. `tx()` is English
  until a host plugs in a translator with `setTranslator()`; the renderer and
  the main process do, so the server and the tests stay English and pure.
  Module tables are marked `N_()` and said with `tx()`.
- **Left English on purpose:** what is stored in a project (default names),
  what prints or exports in the book (it follows the book's language, §9),
  identifiers, text sent to the AI or a server, and developer messages.
- **The main process** has its own `t()` (`main/i18n.ts`) over the same
  tables: the built-in Spanish, or an installed pack. The renderer tells it
  the language at start and on every change, and again after a pack is
  added or removed. Every error crossing the bridge goes through `fail()`,
  which translates it, and turns the system's codes (`ENOENT`, `EACCES`,
  `ENOSPC`, `EBUSY`, `EROFS`) into sentences a writer can act on. The
  right-click spelling menu and the save and open dialogs' titles follow too.
- The completeness test now reads the main process and the domain as well
  as the renderer, so a new `tx()` or `t()` without Spanish fails it.
- **Still English:** messages that come from Supabase or the website's API as
  they are (the website is English), and the voice and dictation workers'
  internal faults.

## Still English

- Every screen of the renderer is now in `es.ts`, and the test holds it
  complete. A user's own words (sample project content, names they typed)
  stay as typed.
- Sentences the domain writes in full (a page's offer, a blank's note, Edit
  Check's findings on an English book) are still English.
- AutoCorrect's list is English (said so in Spanish under Preferences).
- **Dictation**: the speech model is Whisper base **English** (`.en`);
  Spanish needs the multilingual model and a language token.
- The natural voices are English; the model has Spanish voices to add.
- The main process's own messages (errors from saving, updating), the website,
  the phone app and the emails.
