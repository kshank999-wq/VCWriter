/**
 * **The novel sample, complete** (from Ken, December 2026: *do the same for the
 * novel sample* as for the screenplay — a finished project for tutorials).
 *
 * *Great Expectations*, the whole of the First Stage of Pip's Expectations,
 * chapters I–XIX, Dickens's own text (Project Gutenberg eBook #1400,
 * classics/great-expectations-first-stage.txt). It is the book's own first
 * part, and ends where Dickens ended it: *the mists had all solemnly risen
 * now, and the world lay spread before me.* The Second and Third Stages are
 * planned in the outline, not written, which is the truth of a book in
 * progress and shows what a plan looks like beside the writing.
 *
 * Every chapter is titled and divided into named passages where the story
 * turns, each passage starting at a paragraph found by its opening words. On
 * that: the cast with roles, descriptions and arcs; setups, some paid off in
 * the First Stage and some left open for later; themes and motifs tagged on
 * the sentences that carry them; threads through the chapters; story links;
 * research notes, filed and used; the outline mirroring the track with the
 * later stages planned; and a Sculptor map of the three stages with the cast,
 * places and themes placed from the library.
 */
import {
  addArcPoint,
  addCharacter,
  addItem,
  addMoment,
  addMotif,
  addNode,
  addResearchItem,
  addSetupPayoff,
  addSetupPoint,
  addThread,
  addTheme,
  adoptScriptIntoOutline,
  alignOutlineToScript,
  beatsForUnit,
  beginArc,
  buildProjectFromImport,
  createBoard,
  createOutline,
  fileNoteUnder,
  linkEntities,
  linkNodes,
  markResearchUsed,
  placeSource,
  recordPayoff,
  relateMotifToTheme,
  splitBeatBefore,
  tagPassage,
  textToProse,
  unitsInStoryOrder,
  updateBeat,
  updateCharacter,
  updateUnit,
} from '@vcwriter/domain';

/**
 * Each chapter's title and passages: [title, the opening words of the
 * paragraph the passage starts at]. The first passage starts the chapter.
 */
const CHAPTERS = [
  ['The convict in the churchyard', [['On the graves at dusk'], ['File and wittles', '“You bring me, to-morrow morning'], ['Home across the marshes', 'When he came to the']]],
  ['Brought up by hand', [['Mrs. Joe and Tickler'], ['Bread and butter', 'My sister had a trenchant'], ['Tar-water and the guns', 'Some medical beast had revived'], ['Stealing the pie', 'If I slept at all']]],
  ['The convict in the mist', [['A rimy morning'], ['The second convict', 'And yet this man was'], ['The pie, eaten like a dog', 'I was soon at the']]],
  ['Christmas dinner', [['Waiting for the constable'], ['Church, and the company', 'Mr. Wopsle, the clerk at'], ['Pumblechook improves the occasion', 'We dined on these occasions'], ['Brandy and tar-water', 'I couldn’t keep my eyes'], ['The pork pie, and the soldiers', 'My sister went out to']]],
  ['The hunt on the marshes', [['The sergeant and the handcuffs'], ['Out with the soldiers', 'Now that we were out'], ['The two convicts in the ditch', 'It was a run indeed'], ['Back to the hulks', 'After an hour or so']]],
  ['Home again', [['Carried home on Joe\'s back']]],
  ['Learning my letters', [['The evening school'], ['Joe\'s story', '“Well, Pip,” said Joe, taking'], ['Sent for by Miss Havisham', 'The sound of her iron']]],
  ['Satis House', [['Breakfast with Pumblechook'], ['Estella at the gate', 'My young conductress locked the'], ['Miss Havisham in her room', 'She was dressed in rich'], ['Beggar my neighbour', 'It was then I began'], ['The brewery yard', 'Behind the furthest end of']]],
  ['Lies about Satis House', [['The black velvet coach'], ['Pip tells Joe the truth', 'Now, when I saw Joe']]],
  ['The stranger with the file', [['Biddy\'s lessons'], ['The Three Jolly Bargemen', 'It being Saturday night, I'], ['Two one-pound notes', 'I had sadly broken sleep']]],
  ['Miss Havisham\'s relations', [['The relations in waiting'], ['A burly man on the stairs', 'He was a burly man'], ['The bride-cake', 'I crossed the staircase landing,'], ['The pale young gentleman', 'It is not much to']]],
  ['Pushing the chair', [['Afraid of the fight'], ['Round and round the rooms', 'On the broad landing between'], ['Councils at home', 'Meanwhile, councils went on in']]],
  ['Bound apprentice', [['Joe at Satis House'], ['Twenty-five guineas', '“This is wery liberal on'], ['At the Town Hall', 'The Justices were sitting in']]],
  ['Ashamed of home', [['Home had never been a very pleasant place']]],
  ['Orlick', [['On the Battery with Joe'], ['Orlick and Joe fight', 'Now, Joe kept a journeyman'], ['A birthday at Satis House', 'When I came down again,'], ['Trouble at the forge', 'It was a very dark']]],
  ['Mrs. Joe struck down', [['The leg-iron'], ['Orlick, or the convict?', 'Now, as to Orlick; he'], ['The slate', 'It may have been about']]],
  ['Biddy', [['The dull round'], ['Biddy in the kitchen', 'Imperceptibly I became conscious of'], ['On the marshes with Biddy', 'I said to Biddy we']]],
  ['Great expectations', [['The murder at the Jolly Bargemen'], ['Mr. Jaggers', 'The stranger did not recognise'], ['The terms', '“I should think not! Now you'], ['Joe will not be paid', 'Joe laid his hand upon'], ['The last nights at home', 'I took it upon myself']]],
  ['Leaving for London', [['The morning after'], ['New clothes at Trabb\'s', '“Hold that noise,” said Mr.'], ['Pumblechook\'s toast', 'Mr. Pumblechook helped me to'], ['Farewell to Miss Havisham', 'So, Tuesday, Wednesday, and Thursday,'], ['The mists were rising', 'I was to leave our']]],
];

const flat = (text) => text.replace(/\s+/g, ' ').trim();

export function novelSample(text) {
  let file = buildProjectFromImport(textToProse(text), { format: 'novel', title: 'Great Expectations', author: 'Charles Dickens' }).file;

  // ------------------------------------------- chapters and their passages
  const units = unitsInStoryOrder(file);
  if (units.length !== CHAPTERS.length) throw new Error(`Expected ${CHAPTERS.length} chapters, the import made ${units.length}`);
  CHAPTERS.forEach(([title, passages], index) => {
    const unit = units[index];
    file = updateUnit(file, unit.id, { title });
    const elements = beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements);
    let from = 0;
    for (const [passage, opening] of passages.slice(1)) {
      const at = elements.findIndex((element, place) => place > from && flat(element.text).startsWith(opening));
      if (at < 0) throw new Error(`Chapter "${title}": no paragraph starting "${opening}" for "${passage}"`);
      file = splitBeatBefore(file, elements[at].id).file;
      from = at;
    }
    beatsForUnit(file, unit.id).forEach((beat, beatIndex) => {
      const name = passages[beatIndex]?.[0];
      if (name) file = updateBeat(file, beat.id, { title: name, status: 'written' });
    });
  });

  const passage = (title) => {
    const found = file.beats.find((one) => one.title === title);
    if (!found) throw new Error(`No passage "${title}"`);
    return found;
  };
  const words = (passageTitle, phrase) => {
    const found = passage(passageTitle);
    const element = found.manuscript.elements.find((one) => flat(one.text).includes(phrase));
    if (!element) throw new Error(`No "${phrase}" in "${passageTitle}"`);
    const whole = flat(element.text);
    const start = Math.max(0, whole.indexOf(phrase) - 40);
    return { beatId: found.id, elementId: element.id, quote: whole.slice(start, start + 200) };
  };
  const passageRef = (title) => ({ type: 'beat', id: passage(title).id });
  const chapter = (title) => file.units.find((one) => one.title === title);

  // ------------------------------------------------------------ characters
  const CAST = [
    ['Pip', 'Lead', 'Philip Pirrip, an orphan brought up "by hand" by his sister on the Kent marshes. Apprenticed to Joe, ashamed of home once he has seen Satis House, and lifted out of it by great expectations from an unknown benefactor.'],
    ['Joe Gargery', 'Lead', 'The village blacksmith, Pip\'s brother-in-law and only friend: gentle, slow to speak, and the best man in the book.'],
    ['Mrs. Joe', 'Supporting', 'Pip\'s sister, who brought him up by hand and never lets him forget it. Struck down at the forge, and changed by it.'],
    ['The convict', 'Supporting', 'The escaped convict who seizes Pip in the churchyard and lies for him when he is taken. His name, Magwitch, is not given until much later.'],
    ['The second convict', 'Minor', 'The other escaped convict on the marshes, with the bruised face, whom Pip\'s convict hates above everything.'],
    ['Miss Havisham', 'Supporting', 'A rich, strange woman who has lived in her wedding dress since the day she was jilted, every clock in Satis House stopped at twenty minutes to nine.'],
    ['Estella', 'Supporting', 'Miss Havisham\'s adopted daughter, proud and beautiful, brought up to break men\'s hearts. She calls Pip common, and he never gets over it.'],
    ['Uncle Pumblechook', 'Minor', 'Joe\'s pompous uncle, a corn-chandler, who takes the credit for everything.'],
    ['Biddy', 'Supporting', 'The girl at the evening school who teaches Pip, keeps house after Mrs. Joe is struck down, and sees him clearly.'],
    ['Orlick', 'Antagonist', 'Joe\'s surly journeyman, who hates Pip and quarrels with Mrs. Joe.'],
    ['Mr. Jaggers', 'Supporting', 'The London lawyer, a burly man smelling of scented soap, who brings Pip the news of his expectations.'],
    ['The pale young gentleman', 'Minor', 'The boy who challenges Pip to fight in Miss Havisham\'s garden, and loses cheerfully.'],
    ['Mr. Wopsle', 'Minor', 'The church clerk, who would be a clergyman, and reads aloud at every chance.'],
  ];
  for (const [name, role, description] of CAST) {
    file = addCharacter(file, { name, description });
    const made = file.characters[file.characters.length - 1];
    file = updateCharacter(file, made.id, { role });
  }
  const person = (name) => file.characters.find((one) => one.name === name);
  const ARCS = [
    ['Pip', ['Terrified boy in the churchyard', 'Happy enough at the forge, with Joe', 'Called common at Satis House, and ashamed', 'Bound apprentice, and miserable', 'Told of great expectations', 'Leaves for London, and looks back too late']],
    ['Joe Gargery', ['Pip\'s ally against Mrs. Joe', 'Stands by Pip at Satis House', 'Will not take money for losing him', 'Lets him go']],
    ['Mrs. Joe', ['Rules the house with Tickler', 'Rages over Pip\'s apprenticeship', 'Struck down at the forge', 'Gentle, and wordless']],
  ];
  for (const [name, points] of ARCS) {
    const begun = beginArc(file, person(name).id);
    file = begun.file;
    for (const text of points) file = addArcPoint(file, { arcId: begun.arc.id, text }).file;
  }

  // ------------------------------------------------------------- research
  const folders = file.researchCategories;
  const folder = (name) => folders.find((one) => one.name.toLowerCase().includes(name)) ?? folders[0];
  const note = (where, title, body) => {
    file = addResearchItem(file, { categoryId: folder(where).id, title, body });
    return file.researchItems[file.researchItems.length - 1];
  };
  const PLACES = [
    ['The marshes', 'Ours was the marsh country, down by the river, within, as the river wound, twenty miles of the sea. Flat, wet and grey, with the prison ships off the shore.'],
    ['The churchyard', 'Where Pip\'s parents and five little brothers lie, and where the convict seizes him.'],
    ['The forge', 'Joe\'s forge, beside the house: the warm, safe place, until Pip is ashamed of it.'],
    ['Satis House', 'Miss Havisham\'s house in the town: the brewery yard, the barred windows, the rotting bride-cake, every clock stopped.'],
    ['Little Britain', 'Mr. Jaggers\'s office in London, where the Second Stage begins.'],
  ];
  const places = PLACES.map(([title, body]) => note('location', title, body));
  note('character', 'Pip', 'Philip Pirrip, an orphan, brought up by hand by his sister, Mrs. Joe Gargery.');
  note('plot', 'Setup: the file and the wittles', 'What the convict demands of Pip in the churchyard. Pays off when the stranger stirs his rum with Joe\'s file at the Jolly Bargemen.');
  note('idea', 'Who is the benefactor?', 'Pip is sure it is Miss Havisham. Let every chapter of the First Stage make that easy to believe, and leave the convict in plain sight.');
  note('idea', 'Pip looks back', 'Told by the older Pip: let his regret show through the boy\'s excitement.');
  const used = note('plot', 'The two one-pound notes', 'The stranger at the Jolly Bargemen sends Pip two fat sweltering one-pound notes. Joe takes them back, and Mrs. Joe keeps them in the parlour teapot.');
  file = markResearchUsed(file, { itemId: used.id, beatId: passage('Two one-pound notes').id });
  const satis = chapter('Satis House');
  [
    ['The stopped clocks', 'Every clock in the house stopped at twenty minutes to nine, the moment she heard.'],
    ['Coarse hands', 'Estella mocks Pip\'s coarse hands and thick boots. He looks at them for the rest of the book.'],
  ].forEach(([title, body], index) => {
    const filed = note('plot', title, body);
    file = fileNoteUnder(file, filed.id, { kind: 'section', unitId: satis.id });
    if (index === 0) file = markResearchUsed(file, { itemId: filed.id, beatId: passage('Miss Havisham in her room').id });
  });

  // -------------------------------------------------- setups and payoffs
  const promise = (title, description, setups, payoff) => {
    file = addSetupPayoff(file, { title, description });
    const record = file.setupsPayoffs[file.setupsPayoffs.length - 1];
    for (const [where, said] of setups) file = addSetupPoint(file, { setupPayoffId: record.id, description: said, location: passageRef(where), strength: 'written' });
    if (payoff) file = recordPayoff(file, { setupPayoffId: record.id, description: payoff[1], location: passageRef(payoff[0]) });
  };
  promise('The file', 'The file Pip steals from Joe\'s bench for the convict.',
    [['File and wittles', 'The convict demands a file and wittles'], ['Stealing the pie', 'Pip takes the file from Joe\'s tools']],
    ['The Three Jolly Bargemen', 'A stranger stirs his rum with Joe\'s file']);
  promise('The leg-iron', 'The iron the convict filed off on the marshes.',
    [['The pie, eaten like a dog', 'The convict files at his iron like a madman']],
    ['The leg-iron', 'The weapon that struck Mrs. Joe was a convict\'s leg-iron, filed asunder']);
  promise('The burly man on the stairs', 'A stranger on Miss Havisham\'s stairs who tells Pip to behave himself.',
    [['A burly man on the stairs', 'A burly man with a large hand stops Pip on the stairs']],
    ['Mr. Jaggers', 'Pip knows him at once: the gentleman from the stairs']);
  promise('Pip\'s benefactor', 'Who is paying for Pip\'s expectations? He believes it is Miss Havisham. It pays off in the Third Stage.',
    [['Two one-pound notes', 'The convict\'s friend sends Pip two one-pound notes'], ['The terms', 'The benefactor\'s name is not to be asked']]);
  promise('The pale young gentleman', 'The boy Pip fights in the garden comes back in London.',
    [['The pale young gentleman', 'He challenges Pip to fight, and loses']]);

  // -------------------------------------------------- themes and motifs
  const theme = (name, description) => {
    const made = addTheme(file, { name, description });
    file = made.file;
    return made.theme;
  };
  const motif = (name, description, motifType) => {
    const made = addMotif(file, { name, description, motifType });
    file = made.file;
    return made.motif;
  };
  const tag = (kind, owner, passageTitle, phrase, noteText = '') => {
    const at = words(passageTitle, phrase);
    file = tagPassage(file, { kind, ownerId: owner.id, beatId: at.beatId, elementId: at.elementId, quote: at.quote, note: noteText }).file;
  };
  const shame = theme('Shame and class', 'Pip learns at Satis House to be ashamed of the forge, of Joe, and of himself.');
  const guilt = theme('Guilt and the convict', 'The theft in the churchyard follows Pip through the First Stage: the file, the leg-iron, the stranger, the notes.');
  const expectations = theme('Expectations', 'What Pip expects of life, and what is expected of him, and how far the two are apart.');
  const marshes = motif('The marshes and the mist', 'The flat country Pip comes from, and the mists that rise when he leaves it.', 'location');
  const clocks = motif('Stopped clocks', 'Satis House, stopped at twenty minutes to nine.', 'object');
  const hands = motif('Coarse hands', 'Estella\'s contempt for Pip\'s hands, and Pip\'s for himself.', 'gesture');
  const file_ = motif('The file', 'Joe\'s file, stolen for the convict, and seen again at the Jolly Bargemen.', 'object');
  file = relateMotifToTheme(file, shame.id, hands.id);
  file = relateMotifToTheme(file, guilt.id, file_.id);
  file = relateMotifToTheme(file, guilt.id, marshes.id);
  file = relateMotifToTheme(file, expectations.id, clocks.id);
  tag('theme', shame, 'Beggar my neighbour', 'coarse hands', 'Estella\'s word for him');
  tag('theme', shame, 'The brewery yard', 'common', 'He looks at his boots and his hands');
  tag('theme', shame, 'Home had never been a very pleasant place', 'ashamed of home', 'The whole chapter is this');
  tag('theme', guilt, 'Stealing the pie', 'pork pie');
  tag('theme', guilt, 'The Three Jolly Bargemen', 'file', 'The stolen file comes back');
  tag('theme', guilt, 'The leg-iron', 'leg-iron');
  tag('theme', expectations, 'Mr. Jaggers', 'great expectations', 'The words of the title');
  tag('theme', expectations, 'The mists were rising', 'the world lay spread before me');
  tag('motif', marshes, 'On the graves at dusk', 'Ours was the marsh country');
  tag('motif', marshes, 'A rimy morning', 'The mist was heavier yet');
  tag('motif', marshes, 'The mists were rising', 'the mists had all solemnly risen now');
  tag('motif', clocks, 'Miss Havisham in her room', 'twenty minutes to nine');
  tag('motif', hands, 'Beggar my neighbour', 'coarse hands');
  tag('motif', file_, 'File and wittles', 'file');
  tag('motif', file_, 'The Three Jolly Bargemen', 'file');

  // ------------------------------------------------------------- threads
  const thread = (name, description, moments) => {
    const made = addThread(file, { name, description, relationship: 'sequence' });
    file = made.file;
    for (const [where, phrase, said] of moments) {
      const at = words(where, phrase);
      file = addMoment(file, made.thread.id, { beatId: at.beatId, elementId: at.elementId, note: said }).file;
    }
  };
  thread('The convict', 'Every time the churchyard comes back to Pip in the First Stage.', [
    ['File and wittles', 'file', 'The demand'],
    ['The pie, eaten like a dog', 'pie', 'Pip feeds him'],
    ['The two convicts in the ditch', 'convict', 'Taken, and he lies for Pip'],
    ['The Three Jolly Bargemen', 'file', 'The stranger with Joe\'s file'],
    ['The leg-iron', 'leg-iron', 'The iron that struck Mrs. Joe'],
  ]);
  thread('Satis House', 'Pip\'s visits to Miss Havisham and Estella.', [
    ['Estella at the gate', 'conductress', 'First sight of Estella'],
    ['Miss Havisham in her room', 'Havisham', 'The bride in her room'],
    ['Round and round the rooms', 'Havisham', 'Pushing the chair'],
    ['Farewell to Miss Havisham', 'Havisham', 'Goodbye, in his new clothes'],
  ]);

  // ---------------------------------------------------------- story links
  const chapterRef = (title) => ({ type: 'unit', id: chapter(title).id });
  file = linkEntities(file, { from: chapterRef('Brought up by hand'), to: chapterRef('The stranger with the file'), type: 'pays_off', label: 'The file comes back' });
  file = linkEntities(file, { from: chapterRef('The convict in the mist'), to: chapterRef('Mrs. Joe struck down'), type: 'causes', label: 'The leg-iron' });
  file = linkEntities(file, { from: chapterRef('Miss Havisham\'s relations'), to: chapterRef('Great expectations'), type: 'establishes', label: 'Mr. Jaggers' });
  file = linkEntities(file, { from: chapterRef('Satis House'), to: chapterRef('Ashamed of home'), type: 'causes', label: 'Shame' });

  // ------------------------------------------------------------- outline
  const made = createOutline(file, { name: 'Outline' });
  file = alignOutlineToScript(adoptScriptIntoOutline(made.file));
  const outlineId = made.outline.id;
  const rowFor = (title) => file.outlines.find((one) => one.id === outlineId).items.find((one) => one.title === title);
  const add = (input) => {
    const added = addItem(file, outlineId, input);
    file = added.file;
    return added.itemId;
  };
  const planUnder = (under, kind, title) => {
    const parent = rowFor(under);
    if (parent) add({ parentId: parent.id, kind, title });
  };
  planUnder('The convict in the churchyard', 'note', 'Open on the tombstones: Pip knows his parents only from their lettering');
  planUnder('Satis House', 'character', 'Estella');
  planUnder('Satis House', 'idea', 'Everything in the room stopped at the moment she was jilted');
  planUnder('Great expectations', 'note', 'The benefactor\'s name is not to be asked: keep the reader as sure as Pip');
  // The Second and Third Stages, planned: rows not yet on the track.
  const STAGES = [
    ['The Second Stage: London', [
      ['Little Britain', ['Mr. Jaggers\'s office', 'Wemmick and Walworth']],
      ['Barnard\'s Inn', ['Herbert Pocket: the pale young gentleman again']],
      ['Estella in London', ['Pip escorts her to Richmond']],
      ['Joe in London', ['Joe visits, and Pip is ashamed of him']],
    ]],
    ['The Third Stage: The convict returns', [
      ['The stranger on the stairs', ['Magwitch: "I\'m your second father"']],
      ['Miss Havisham\'s fire', ['She begs forgiveness', 'The wedding dress burns']],
      ['On the river', ['The escape fails', 'Compeyson drowns']],
      ['The mists again', ['Pip comes home to Joe and Biddy', 'Estella in the ruined garden']],
    ]],
  ];
  for (const [stage, chapters] of STAGES) {
    add({ kind: 'note', title: stage });
    for (const [name, beats] of chapters) {
      const row = add({ kind: 'scene', title: name });
      for (const beatTitle of beats) add({ parentId: row, kind: 'beat', title: beatTitle });
    }
  }
  for (const [title, body] of [
    ['The prison ships', 'The hulks off the marshes, where both convicts are taken back.'],
    ['Joe\'s silence about the pie', 'Joe never asks Pip about the pie. Pip never tells him. It weighs on him for years.'],
  ]) {
    const filed = note('plot', title, body);
    const row = rowFor('The hunt on the marshes');
    if (row) file = fileNoteUnder(file, filed.id, { kind: 'plan', itemId: row.id });
  }

  // ------------------------------------------------------ the story map
  const board = createBoard(file, { name: 'Great Expectations' });
  file = board.file;
  const card = (input) => {
    const added = addNode(file, board.board.id, input);
    file = added.file;
    return added.nodeId;
  };
  const place = (kind, id, parentId) => {
    const placed = placeSource(file, board.board.id, { kind, id }, parentId);
    file = placed.file;
    return placed.nodeId;
  };
  const first = card({ kind: 'frame', title: 'The First Stage: The forge' });
  const churchyard = card({ parentId: first, kind: 'plot_point', title: 'The convict in the churchyard' });
  card({ parentId: churchyard, kind: 'scene', title: 'The convict in the churchyard' });
  card({ parentId: churchyard, kind: 'scene', title: 'The hunt on the marshes' });
  const satisCard = card({ parentId: first, kind: 'plot_point', title: 'Pip goes to Satis House' });
  card({ parentId: satisCard, kind: 'scene', title: 'Satis House' });
  card({ parentId: satisCard, kind: 'scene', title: 'Ashamed of home' });
  const struck = card({ parentId: first, kind: 'plot_point', title: 'Mrs. Joe is struck down' });
  card({ parentId: struck, kind: 'scene', title: 'Mrs. Joe struck down' });
  const news = card({ parentId: first, kind: 'plot_point', title: 'Great expectations' });
  card({ parentId: news, kind: 'scene', title: 'Great expectations' });
  card({ parentId: news, kind: 'scene', title: 'Leaving for London' });
  const second = card({ kind: 'frame', title: 'The Second Stage: London' });
  const london = card({ parentId: second, kind: 'plot_point', title: 'A gentleman in London' });
  const third = card({ kind: 'frame', title: 'The Third Stage: The convict returns' });
  const returns = card({ parentId: third, kind: 'plot_point', title: 'The benefactor revealed' });
  const castFrame = card({ kind: 'frame', title: 'Cast' });
  for (const name of ['Pip', 'Joe Gargery', 'Mrs. Joe', 'The convict', 'Miss Havisham', 'Estella', 'Biddy', 'Mr. Jaggers']) place('character', person(name).id, castFrame);
  const placesFrame = card({ kind: 'frame', title: 'Places' });
  for (const one of places) place('research', one.id, placesFrame);
  const themesFrame = card({ kind: 'frame', title: 'Themes' });
  const guiltCard = place('theme', guilt.id, themesFrame);
  place('theme', shame.id, themesFrame);
  place('theme', expectations.id, themesFrame);
  const link = (a, b, type) => {
    if (a && b) file = linkNodes(file, board.board.id, a, b, type ? { type } : {}).file;
  };
  link(churchyard, satisCard, 'causes');
  link(satisCard, news, 'causes');
  link(news, london, 'causes');
  link(london, returns, 'causes');
  link(churchyard, returns, 'causes');
  link(guiltCard, churchyard);

  return file;
}
