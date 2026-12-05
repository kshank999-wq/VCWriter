import { N_ } from './index';

/**
 * **Words that come from the domain** (addendum 49): the formats' names and
 * descriptions, their nouns (Scene, Chapter, Section…), and the voices'
 * accents. The domain says them in English, as the project file stores them;
 * the screen says `t(word)`. Listed here so the completeness test knows a
 * language pack must carry them.
 */
export const DOMAIN_TERMS: readonly string[] = [
  // Formats, and what each is for (startableFormatCards).
  N_('Screenplay'),
  N_('Scenes and beats, industry formatting'),
  N_('Series or episodic'),
  N_('Scenes and beats, episodes across a series'),
  N_('Novel'),
  N_('Chapters and passages, manuscript formatting'),
  N_('Instructional book'),
  N_('Sections and subsections, academic, reference and nonfiction'),
  N_('Stage play'),
  N_('Scenes and beats'),
  N_('Short stories and collections'),
  N_('Sections and passages, one story, or a collection set as a book'),
  N_('Short form'),
  N_('Scenes and beats, commercials, web video, social'),
  N_('Document'),
  N_('A word processor: letters, reports, essays and notes, filed into your other projects'),
  N_('Video game'),
  // Each format's nouns (nounsFor).
  N_('Scene'),
  N_('Scenes'),
  N_('Beat'),
  N_('Beats'),
  N_('Act'),
  N_('Acts'),
  N_('Script'),
  N_('Episode'),
  N_('Episodes'),
  N_('Chapter'),
  N_('Chapters'),
  N_('Passage'),
  N_('Passages'),
  N_('Manuscript'),
  N_('Section'),
  N_('Sections'),
  N_('Subsection'),
  N_('Subsections'),
  N_('Book'),
  N_('Story'),
  N_('Stories'),
  N_('Collection'),
  N_('Paragraph'),
  N_('Paragraphs'),
  // Where projects go (describeProjectFolder).
  N_('Any folder will do, including one a cloud drive keeps in step — iCloud Drive, Dropbox, OneDrive. The file is named from the title, and nothing already in the folder is replaced.'),
  N_('This browser keeps projects in its own storage rather than in folders. Choosing where they go is the desktop application’s.'),
  // The natural voices.
  N_('American'),
  N_('British'),
  N_('female'),
  N_('male'),
  // How the Outliner's rows are named (the domain's OUTLINE_CASE_WORDS).
  N_('As typed'),
  N_('Title Case'),
  N_('Sentence case'),
  // The Story Sculptor's card types and link types (domain sculptor-types).
  N_('Frame'),
  N_('Plot point'),
  N_('Scene'),
  N_('Action'),
  N_('Beat'),
  N_('Custom'),
  N_('Related to'),
  N_('Causes'),
  N_('Appears in'),
  N_('Sets up / pays off'),
  N_('Conflict'),
  N_('Influences'),
];
