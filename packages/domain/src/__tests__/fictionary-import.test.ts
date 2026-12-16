import { describe, expect, it } from 'vitest';
import {
  FICTIONARY_MARKS,
  buildProjectFromImport,
  docxToProse,
  formatForKind,
  marksForKind,
  placedMarkers,
  readDocx,
  sceneBeatsFrom,
  splitForKind,
  sortByOrderKey,
  type DocxParts,
  type ManuscriptElement,
} from '../index.js';

/**
 * Importing from Fictionary (from Ken, 16 December: *I need another importer
 * from a software called Fictionary … divide everything up into chapters, and
 * then the person can divide up the beats themselves*).
 *
 * Fictionary exports a Word manuscript, divided as its import asks one to be:
 * chapters opening on *Chapter* or a Heading 1, *Prologue* on its own line,
 * and scenes parted by a break line such as `* * *`. This is that manuscript,
 * written by hand the way Word writes it.
 */
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const para = (text: string, style?: string, align?: string): string =>
  `<w:p>${style || align ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${align ? `<w:jc w:val="${align}"/>` : ''}</w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const styles = `<?xml version="1.0" encoding="UTF-8"?><w:styles ${W}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`;

const exported = (): DocxParts => ({
  document: `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${[
    para('Prologue'),
    para('The fire started in the east wing.'),
    para('Chapter 1', 'Heading1'),
    para('Maeve woke to the smell of smoke.'),
    para('* * *', undefined, 'center'),
    para('By noon the house was gone.'),
    para('Chapter 2: The Inquest'),
    para('Nobody would say who had the key.'),
    para('1'),
    para('Epilogue'),
    para('Years later she went back.'),
  ].join('')}<w:sectPr/></w:body></w:document>`,
  styles,
});

describe('a manuscript exported from Fictionary', () => {
  it('comes in as a novel divided into its prologue, chapters and epilogue, each one beat', () => {
    expect(formatForKind('fictionary')).toBe('novel');
    expect(splitForKind('fictionary', 'novel')).toBe('chapter');
    const marks = marksForKind('fictionary');
    expect(marks).toEqual(FICTIONARY_MARKS);

    const script = docxToProse(readDocx(exported()), { title: 'The Fire', marks });
    expect(script.scenes.map((scene) => scene.heading)).toEqual(['Prologue', 'Chapter 1', 'Chapter 2: The Inquest', 'Epilogue']);

    const { file } = buildProjectFromImport(script, { format: 'novel', passages: splitForKind('fictionary', 'novel') });
    expect(file.units).toHaveLength(4);
    expect(file.beats).toHaveLength(4);
    // The scene break stays in the words, where the writer divides.
    const chapterOne = file.beats.find((beat) => beat.manuscript.elements.some((element) => element.text.includes('smoke')))!;
    expect(chapterOne.manuscript.elements.map((element) => element.type)).toEqual(['paragraph', 'scene_break', 'paragraph']);
  });

  it('prints the prologue and epilogue by name, and numbers the chapters as though they were not there', () => {
    const script = docxToProse(readDocx(exported()), { marks: FICTIONARY_MARKS });
    const { file } = buildProjectFromImport(script, { format: 'novel' });
    const placed = placedMarkers(file);
    expect(placed.map((one) => [one.marker.title, one.label])).toEqual([
      ['Prologue', ''],
      ['', 'Chapter 1'],
      ['The Inquest', 'Chapter 2'],
      ['Epilogue', ''],
    ]);
  });

  it('does not take a numeral on its own for a chapter, as Fictionary does not', () => {
    const script = docxToProse(readDocx(exported()), { marks: FICTIONARY_MARKS });
    expect(script.scenes.map((scene) => scene.heading)).not.toContain('1');
  });

  it('can come in a beat per scene instead, the break kept at the end of the scene before it', () => {
    const script = docxToProse(readDocx(exported()), { marks: FICTIONARY_MARKS });
    const { file } = buildProjectFromImport(script, { format: 'novel', passages: 'scene' });
    const unit = file.units.find((one) => file.beats.some((beat) => beat.unitId === one.id && beat.manuscript.elements.some((element) => element.text.includes('smoke'))))!;
    const beats = sortByOrderKey(file.beats.filter((beat) => beat.unitId === unit.id));
    expect(beats.map((beat) => beat.manuscript.elements.map((element) => element.type))).toEqual([
      ['paragraph', 'scene_break'],
      ['paragraph'],
    ]);
  });
});

describe('a beat per scene', () => {
  const p = (text: string): ManuscriptElement => ({ type: 'paragraph', text }) as ManuscriptElement;
  const brk = { type: 'scene_break', text: '' } as ManuscriptElement;
  it('gives a break that opens or closes a chapter to the scene beside it', () => {
    expect(sceneBeatsFrom([brk, p('a'), brk, p('b'), brk]).map((beat) => beat.elements.length)).toEqual([3, 2]);
    expect(sceneBeatsFrom([]).length).toBe(1);
  });
});
