import { describe, expect, it } from 'vitest';
import {
  autoType,
  cueSuggestions,
  cycleType,
  defaultElementType,
  elementTypesFor,
  onEnter,
  onTab,
  retype,
  styleShortcuts,
  typeOnEnter,
} from '../editing.js';
import { renderPrintDocumentHtml, printedPageCount, suggestedExportFileName } from '../print-html.js';
import { createProjectFile } from '../project-file.js';
import { setTitlePage, updateBeat } from '../mutations.js';
import { newId } from '../ids.js';
import type { ManuscriptElement, ManuscriptElementType } from '../entities/manuscript.js';
import type { ManuscriptElementId } from '../ids.js';

const element = (type: ManuscriptElementType, text: string): ManuscriptElement => ({
  id: newId<ManuscriptElementId>(),
  type,
  text,
  characterId: null,
  attributes: {},
});

describe('element flow while writing', () => {
  it('follows the screenplay convention on Return', () => {
    expect(typeOnEnter('screenplay', 'scene_heading')).toBe('action');
    expect(typeOnEnter('screenplay', 'action')).toBe('action');
    expect(typeOnEnter('screenplay', 'character')).toBe('dialogue');
    expect(typeOnEnter('screenplay', 'parenthetical')).toBe('dialogue');
    expect(typeOnEnter('screenplay', 'dialogue')).toBe('action');
    expect(typeOnEnter('screenplay', 'transition')).toBe('scene_heading');
  });

  it('keeps prose in paragraphs on Return', () => {
    expect(typeOnEnter('novel', 'paragraph')).toBe('paragraph');
    expect(typeOnEnter('novel', 'heading')).toBe('paragraph');
    expect(defaultElementType('novel')).toBe('paragraph');
  });

  it('cycles forward and backward through the element ring on Tab', () => {
    expect(cycleType('screenplay', 'action')).toBe('character');
    expect(cycleType('screenplay', 'character')).toBe('parenthetical');
    expect(cycleType('screenplay', 'action', -1)).toBe('scene_heading');
    // The ring is closed in both directions.
    expect(cycleType('screenplay', 'shot')).toBe('slug_line');
    expect(cycleType('screenplay', 'slug_line')).toBe('scene_heading');
    expect(cycleType('screenplay', 'scene_heading', -1)).toBe('slug_line');
  });

  it('moves between styles on Tab and Return the way Final Draft does', () => {
    // Tab re-types the line you are on, following Final Draft's table.
    expect(onTab('screenplay', 'scene_heading')).toEqual({ type: 'action', newLine: false });
    expect(onTab('screenplay', 'action')).toEqual({ type: 'character', newLine: false });
    // Beside a name, Tab asks which voice this is rather than moving on; the
    // Tab after that walks to the parenthetical (addendum 02 §19).
    expect(onTab('screenplay', 'character')).toEqual({ type: 'character', newLine: false, extensions: true });
    expect(onTab('screenplay', 'character', { extensionOffered: true })).toEqual({
      type: 'parenthetical',
      newLine: false,
    });
    expect(onTab('screenplay', 'character', { empty: true })).toEqual({ type: 'parenthetical', newLine: false });
    expect(onTab('screenplay', 'parenthetical')).toEqual({ type: 'dialogue', newLine: false });
    // A parenthetical is what Tab in dialogue is always reaching for.
    expect(onTab('screenplay', 'dialogue')).toEqual({ type: 'parenthetical', newLine: false });
    expect(onTab('screenplay', 'transition')).toEqual({ type: 'scene_heading', newLine: false });
    // Shift+Tab walks back through the styles.
    expect(onTab('screenplay', 'character', { direction: -1 })).toEqual({ type: 'action', newLine: false });

    // Return starts the next line in the style that continues the work.
    expect(onEnter('screenplay', 'character', false)).toEqual({ type: 'dialogue', newLine: true });
    expect(onEnter('screenplay', 'dialogue', false)).toEqual({ type: 'action', newLine: true });
    expect(onEnter('screenplay', 'parenthetical', true)).toEqual({ type: 'dialogue', newLine: false });
    expect(onEnter('screenplay', 'transition', false)).toEqual({ type: 'scene_heading', newLine: true });

    // Prose keeps Return in the paragraph and walks its styles on Tab.
    expect(onEnter('novel', 'paragraph', false)).toEqual({ type: 'paragraph', newLine: true });
    expect(onTab('novel', 'paragraph')).toEqual({ type: 'heading', newLine: false });
  });

  it('types a line as what it turns out to be', () => {
    expect(autoType('screenplay', 'action', 'INT. OFFICE - DAY')).toBe('scene_heading');
    expect(autoType('screenplay', 'action', 'ext kitchen')).toBe('scene_heading');
    expect(autoType('screenplay', 'action', 'CUT TO:')).toBe('transition');
    // Only a whole line is a transition, and only action is ever re-typed.
    expect(autoType('screenplay', 'action', 'He cuts to the chase.')).toBeNull();
    expect(autoType('screenplay', 'dialogue', 'INT. OFFICE - DAY')).toBeNull();
    // Shot detection is off by default: writers use these words in action.
    expect(autoType('screenplay', 'action', 'ANGLE ON the door')).toBeNull();
    expect(autoType('screenplay', 'action', 'ANGLE ON the door', { detectShots: true })).toBe('shot');
    expect(autoType('novel', 'paragraph', 'INT. OFFICE - DAY')).toBeNull();
  });

  it('offers the cue that is most likely to speak next', () => {
    // Mike just spoke, so Celeste is offered first and Mike last.
    expect(cueSuggestions(['Mike', 'Celeste', 'Ruth'], ['CELESTE', 'MIKE'])).toEqual(['CELESTE', 'RUTH', 'MIKE']);
    // With nobody having spoken yet, the order the cast was handed over in
    // stands: the headings decide it, not the alphabet.
    expect(cueSuggestions(['Mike', 'Celeste'], [])).toEqual(['MIKE', 'CELESTE']);
  });

  it('binds the paragraph styles to the number keys', () => {
    expect(styleShortcuts('screenplay')['3']).toBe('character');
    expect(styleShortcuts('screenplay')['5']).toBe('dialogue');
    expect(styleShortcuts('novel')['1']).toBe('heading');
  });

  it('offers the element set that belongs to the format', () => {
    expect(elementTypesFor('screenplay')).toContain('parenthetical');
    expect(elementTypesFor('novel')).toContain('paragraph');
    expect(elementTypesFor('novel')).not.toContain('parenthetical');
  });
});

describe('printable document', () => {
  const script = (title = 'Lighthouse') => {
    let file = createProjectFile({ title, format: 'screenplay', author: 'K. Shank' });
    return updateBeat(file, file.beats[0]!.id, {
      title: 'She confronts him',
      manuscript: {
        elements: [
          element('scene_heading', 'INT. LIGHTHOUSE - NIGHT'),
          element('action', 'Rain hammers the glass.'),
        ],
      },
    });
  };

  it('opens with a title page carrying the title and author', () => {
    const html = renderPrintDocumentHtml(script());
    expect(html).toContain('class="page title-page"');
    expect(html).toContain('Lighthouse');
    expect(html).toContain('K. Shank');
    expect(printedPageCount(script())).toBe(2);
  });

  it('carries what the writer put on the title page, and nothing they did not', () => {
    const file = setTitlePage(script(), {
      source: 'Based on the novel',
      sourceAuthor: 'A. Author',
      episode: 'Episode 4 — The Lamp',
      draftDate: '12 March 2026',
      revision: 'Second draft',
      notes: 'Final production draft\nomitted scenes included',
      contact: 'The Agency\nlondon@example.com',
    });
    const html = renderPrintDocumentHtml(file);

    expect(html).toContain('Based on the novel');
    expect(html).toContain('A. Author');
    expect(html).toContain('Episode 4 — The Lamp');
    // Several lines in one field print as several lines.
    expect(html).toContain('The Agency<br />london@example.com');
    expect(html).toContain('Final production draft<br />omitted scenes included');
    // The title and the name were never typed here, so they are the project's.
    expect(html).toContain('Lighthouse');
    expect(html).toContain('K. Shank');
  });

  it('sets “Written” and “by” on lines of their own, above the name', () => {
    const html = renderPrintDocumentHtml(
      setTitlePage(script(), { source: 'an original story', sourceAuthor: 'Daniel Wallace' }),
    );
    // The words belong to the page, so the field holds only the name.
    expect(html).toContain('<p class="byline">Written</p><p class="by">by</p><p class="author">K. Shank</p>');
    // The same shape again for what it was written from.
    expect(html).toContain('<p class="by">by</p><p class="source-author">Daniel Wallace</p>');
  });

  it('does not print “by” twice when the source was typed with one', () => {
    const html = renderPrintDocumentHtml(setTitlePage(script(), { source: 'based on the novel by' }));
    expect(html).toContain('based on the novel</p>');
    expect(html).not.toContain('based on the novel by');
  });

  it('sets the title four times the manuscript’s size, in bold', () => {
    const html = renderPrintDocumentHtml(script());
    // 12pt is the manuscript; the title is 48pt.
    expect(html).toContain('.title-block h1 { font-size: 48pt; font-weight: bold;');
  });

  it('puts the title in the top half and everything else below the middle', () => {
    const html = renderPrintDocumentHtml(script());
    // A page is 11in with an inch of padding, so half of it is 4.5in down.
    expect(html).toContain('.title-page .title-block {\n    height: 4.5in;');
    // Which means a logotype falls halfway between the top and the middle.
    expect(html).toContain('justify-content: center;');
  });

  it('leaves the source alone when nobody is named under it', () => {
    const html = renderPrintDocumentHtml(setTitlePage(script(), { source: 'an original story' }));
    expect(html).toContain('an original story');
    // No dangling "by" over a source author who was never given. The credit
    // still has its own, because the project has an author.
    expect(html).not.toContain('class="source-author"');
    // The source line closes the credit block; no "by" follows it.
    expect(html).toContain('<p class="based-on">an original story</p></div>');
  });

  it('prints a logotype in place of the title, not as well as it', () => {
    const art = 'data:image/png;base64,iVBORw0KGgo=';
    const html = renderPrintDocumentHtml(setTitlePage(script(), { titleImage: art }));

    expect(html).toContain(`src="${art}"`);
    // The graphic *is* the title; setting it in Courier underneath would be
    // saying the same thing twice.
    expect(html).not.toContain('<h1>Lighthouse</h1>');
    // It still carries a name, for a reader who cannot see the picture.
    expect(html).toContain('alt="Lighthouse"');
  });

  it('draws no foot on a title page nobody has filled in', () => {
    const html = renderPrintDocumentHtml(script());
    expect(html).toContain('class="page title-page"');
    // An empty line printed for a contact nobody entered is worse than none.
    // The stylesheet always defines the class; what must be absent is the div.
    expect(html).not.toContain('class="title-foot"');
    // The words the page supplies, on lines of their own.
    expect(html).toContain('<p class="byline">Written</p><p class="by">by</p>');
  });

  it('takes the writer’s title over the project’s when they differ', () => {
    const html = renderPrintDocumentHtml(setTitlePage(script(), { title: 'THE KEEPER', author: 'K. S.' }));
    expect(html).toContain('THE KEEPER');
    expect(html).toContain('K. S.');
  });

  it('can be produced without a title page', () => {
    const html = renderPrintDocumentHtml(script(), { includeTitlePage: false });
    // The stylesheet always defines .title-page; what must be absent is the page itself.
    expect(html).not.toContain('class="page title-page"');
    expect(printedPageCount(script(), { includeTitlePage: false })).toBe(1);
  });

  it('leaves the internal beat title out of the manuscript', () => {
    expect(renderPrintDocumentHtml(script())).not.toContain('She confronts him');
    expect(renderPrintDocumentHtml(script(), { includeBeatTitles: true })).toContain('[She confronts him]');
  });

  it('escapes manuscript text rather than letting it become markup', () => {
    let file = createProjectFile({ title: '<script>alert(1)</script>', format: 'screenplay' });
    file = updateBeat(file, file.beats[0]!.id, {
      manuscript: { elements: [element('action', 'He types <b>bold</b> & waits.')] },
    });

    const html = renderPrintDocumentHtml(file);
    expect(html).toContain('&lt;b&gt;bold&lt;/b&gt; &amp; waits.');
    expect(html).not.toContain('<b>bold</b>');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('carries a watermark when a draft goes out for notes', () => {
    expect(renderPrintDocumentHtml(script(), { watermark: 'DRAFT' })).toContain('>DRAFT<');
  });

  it('suggests a file name from the project title', () => {
    expect(suggestedExportFileName(script('The Keeper: Part One'))).toBe('The Keeper Part One.pdf');
    expect(suggestedExportFileName(script('///'))).toBe('Untitled.pdf');
  });
});


describe('a parenthetical wears its parentheses', () => {
  it('opens an empty one with the caret between the brackets', () => {
    const made = retype('', 'character', 'parenthetical');
    expect(made.text).toBe('()');
    expect(made.caret).toBe(1);
  });

  it('wraps what is already on the line, and leaves the caret after the words', () => {
    const made = retype('whispering', 'dialogue', 'parenthetical');
    expect(made.text).toBe('(whispering)');
    expect(made.caret).toBe(11);
  });

  it('does not stack brackets on a line that already has them', () => {
    expect(retype('(whispering)', 'dialogue', 'parenthetical').text).toBe('(whispering)');
    expect(retype('(whispering', 'parenthetical', 'parenthetical').text).toBe('(whispering)');
    expect(retype('whispering)', 'parenthetical', 'parenthetical').text).toBe('(whispering)');
    expect(retype('  ((whispering))  ', 'dialogue', 'parenthetical').text).toBe('(whispering)');
  });

  it('takes a bracket off wherever it is, not only at the ends', () => {
    // From Ken, dictating: he said *parenthetical*, which made an empty one,
    // then *lifted the gun*, whose words were joined on after the brackets —
    // and the page read `() lifted the gun)`. The old rule stripped from the
    // outside in a loop that could not clear a bracket which had become the
    // **first** character, so it came back with the stray one still in it and
    // was wrapped again.
    expect(retype('() lifted the gun', 'parenthetical', 'parenthetical').text).toBe('(lifted the gun)');
    expect(retype('(to Mara) quietly', 'parenthetical', 'parenthetical').text).toBe('(to Mara quietly)');

    // Idempotent by construction, which is what re-typing a parenthetical as a
    // parenthetical needs: running it twice cannot grow a bracket.
    const once = retype('() lifted the gun', 'parenthetical', 'parenthetical').text;
    expect(retype(once, 'parenthetical', 'parenthetical').text).toBe(once);
  });

  it('takes them off again when the line is re-typed as something else', () => {
    // What the writer wrote was the word, not the punctuation.
    expect(retype('(whispering)', 'parenthetical', 'dialogue').text).toBe('whispering');
    expect(retype('()', 'parenthetical', 'action').text).toBe('');
  });

  it('leaves every other line exactly as it is', () => {
    const made = retype('She opens the door.', 'action', 'dialogue');
    expect(made.text).toBe('She opens the door.');
    expect(made.caret).toBe('She opens the door.'.length);
    // Including brackets that are part of the sentence.
    expect(retype('A beat (a long one).', 'action', 'action').text).toBe('A beat (a long one).');
  });
});
