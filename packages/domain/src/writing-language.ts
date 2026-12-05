import { nowIso } from './entities/common.js';
import type { ProjectFile } from './project-file.js';

/**
 * **The language a project is written in** (addendum 49 §9). English unless
 * the project says otherwise: every project made before the choice existed
 * was written in English.
 */
export type WritingLanguage = 'en' | 'es';

export const WRITING_LANGUAGES: readonly { id: WritingLanguage; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
];

export const writingLanguageOf = (file: ProjectFile): WritingLanguage => file.settings.writingLanguage ?? 'en';

/**
 * Say which language the work is in. The manuscript is untouched; the last
 * Edit Check's findings go, being in the other language's rules, and the
 * writer's decisions with them.
 */
export const setWritingLanguage = (file: ProjectFile, language: WritingLanguage): ProjectFile => {
  if (writingLanguageOf(file) === language) return file;
  return {
    ...file,
    settings: { ...file.settings, writingLanguage: language, editorReview: {} },
    project: { ...file.project, updatedAt: nowIso() },
  };
};
