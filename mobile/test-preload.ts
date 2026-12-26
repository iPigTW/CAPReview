/**
 * Bun test preload:
 * 1. Stub bundled image/audio assets so asset requires resolve harmlessly.
 * 2. Hydrate the live curriculum/exam indexes from the canonical JSON files
 *    (the app itself loads the same datasets from the cloud bank at startup).
 */
import { plugin } from 'bun';

import curriculumRaw from './src/data/curriculum.json';
import examsRaw from './src/data/exams.json';
import {
  hydrateCurriculum,
  hydrateExamBankForCore,
  setCustomQuestionRuntime,
  type RawSubject,
} from './src/lib/core';
import { hydrateExamBank, type ExamQuestion } from './src/lib/exams';

plugin({
  name: 'stub-bundled-images',
  setup(build) {
    build.onLoad({ filter: /\.(webp|png|jpe?g|gif|wav|mp3|m4a)$/i }, () => ({
      contents: 'module.exports = 0;',
      loader: 'js',
    }));
  },
});

hydrateCurriculum(curriculumRaw as unknown as RawSubject[]);
hydrateExamBank(examsRaw);
hydrateExamBankForCore((examsRaw as { questions: ExamQuestion[] }).questions);
setCustomQuestionRuntime([]);
