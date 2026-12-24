/**
 * **The short-story sample, complete** (from Ken, December 2026: *do the same
 * for the short story sample* — a finished project for tutorials).
 *
 * *Tales of Mystery*: Poe's *The Tell-Tale Heart*, *The Cask of Amontillado*
 * and *The Masque of the Red Death*, each whole, in Poe's own words (Project
 * Gutenberg eBook #2148, classics/poe-tales.txt), as one collection.
 *
 * The import makes each paragraph a passage; here they are gathered into
 * named passages at the turns of each tale, and each tale divided into
 * sections, so the track reads story ▸ section ▸ passage. On that: the cast,
 * setups paid off within each tale, themes and motifs that run across all
 * three tagged on the sentences that carry them, threads, story links between
 * the tales, research notes and places, the outline in the collection's shape
 * with a fourth tale planned, and a Sculptor map of the three tales.
 */
import {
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
  buildProjectFromImport,
  createBoard,
  createOutline,
  fileNoteUnder,
  joinBeats,
  linkEntities,
  linkNodes,
  markResearchUsed,
  placeSource,
  recordPayoff,
  relateMotifToTheme,
  splitUnitBefore,
  tagPassage,
  textToProse,
  unitsInStoryOrder,
  updateBeat,
  updateCharacter,
  updateUnit,
} from '@vcwriter/domain';

/**
 * Each tale's sections, each section's passages: [title, the opening words of
 * the paragraph it starts at]. The first passage of a tale starts the tale.
 */
const TALES = [
  ['The Tell-Tale Heart', [
    ['Not mad', [['Hear how calmly', 'True!—nervous'], ['The eye of a vulture', 'It is impossible to say how'], ['Seven nights at the door', 'Now this is the point.']]],
    ['The eighth night', [['The lantern', 'Upon the eighth night'], ['The groan of mortal terror', 'Presently I heard a slight groan'], ['The open eye', 'It was open—wide, wide open'], ['The beating of the heart', 'And have I not told you']]],
    ['Beneath the floorboards', [['Under the planks', 'If still you think me mad'], ['Four o\'clock, and a knock', 'When I had made an end'], ['The officers sit and chat', 'I smiled,—for what had I to fear?'], ['The hideous heart', 'No doubt I now grew'], ['Villains!', '“Villains!” I shrieked']]],
  ]],
  ['The Cask of Amontillado', [
    ['A thousand injuries', [['A thousand injuries', 'The thousand injuries of Fortunato'], ['Fortunato\'s weak point', 'He had a weak point'], ['Carnival', 'It was about dusk, one evening'], ['Luchesi', '“As you are engaged, I am on my way to Luchesi'], ['To your vaults', '“Come, let us go.”']]],
    ['The vaults', [['Down into the catacombs', 'Thus speaking, Fortunato possessed himself'], ['The nitre, and the cough', '“The pipe,” said he.'], ['To the buried that repose around us', 'Here I knocked off the neck'], ['Nemo me impune lacessit', '“These vaults,” he said'], ['The sign of the masons', 'I broke and reached him a flagon']]],
    ['The last tier', [['The niche', 'At the most remote end of the crypt'], ['Chained to the granite', '“Pass your hand,” I said'], ['Tier upon tier', 'As I said these words I busied myself'], ['A very good joke', 'It was now midnight'], ['For the love of God', '“_For the love of God, Montressor!_”'], ['In pace requiescat', 'But to these words I hearkened in vain']]],
  ]],
  ['The Masque of the Red Death', [
    ['The abbey sealed', [['The Red Death', 'The “Red Death” had long devastated'], ['Prince Prospero\'s abbey', 'But the Prince Prospero was happy']]],
    ['Seven rooms', [['The masquerade', 'It was toward the close of the fifth'], ['Seven chambers', 'It was a voluptuous scene'], ['The ebony clock', 'It was in this apartment, also'], ['A gay and magnificent revel', 'But, in spite of these things'], ['Dreams', 'He had directed, in great part'], ['The velvet room', 'But these other apartments were densely crowded']]],
    ['The masked figure', [['The masked figure', 'In an assembly of phantasms'], ['Who dares?', 'When the eyes of Prince Prospero fell'], ['Through the seven rooms', 'It was in the eastern or blue chamber'], ['The chase', 'It was in the blue room where stood'], ['The Red Death has come', 'And now was acknowledged']]],
  ]],
];

const flat = (text) => text.replace(/\s+/g, ' ').trim();

export function shortStorySample(text) {
  let file = buildProjectFromImport(textToProse(text), { format: 'short_story', title: 'Tales of Mystery', author: 'Edgar Allan Poe', stories: 'many' }).file;

  // ------------------------------------- passages gathered, tales sectioned
  const tales = unitsInStoryOrder(file);
  if (tales.length !== TALES.length) throw new Error(`Expected ${TALES.length} tales, the import made ${tales.length}`);
  const opensWith = (beat, opening) => flat(beat.manuscript.elements[0]?.text ?? '').startsWith(opening);
  TALES.forEach(([tale, sections], taleIndex) => {
    const unitId = tales[taleIndex].id;
    const passages = sections.flatMap(([, list]) => list);
    // Gather: each named passage takes every paragraph up to the next.
    const beats = beatsForUnit(file, unitId);
    const starts = passages.map(([name, opening]) => {
      const at = beats.findIndex((beat) => opensWith(beat, opening));
      if (at < 0) throw new Error(`${tale}: no paragraph starting "${opening}" for "${name}"`);
      return at;
    });
    if (starts[0] !== 0) throw new Error(`${tale}: the first passage must start the tale`);
    const runs = starts.map((start, index) => beats.slice(start, starts[index + 1] ?? beats.length).map((beat) => beat.id));
    runs.forEach((run, index) => {
      if (run.length > 1) {
        const joined = joinBeats(file, run);
        if (typeof joined === 'string') throw new Error(`${tale}: ${joined}`);
        file = joined;
      }
      file = updateBeat(file, run[0], { title: passages[index][0], status: 'written' });
    });
    // Section: the tale's own unit is its first section; each later one is cut off at its first passage.
    file = updateUnit(file, unitId, { title: sections[0][0] });
    for (const [title, list] of sections.slice(1)) {
      const first = file.beats.find((beat) => beat.title === list[0][0]);
      const made = splitUnitBefore(file, first.manuscript.elements[0].id);
      file = updateUnit(made.file, made.unitId, { title });
    }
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
  const section = (title) => file.units.find((one) => one.title === title);

  // ------------------------------------------------------------ characters
  const CAST = [
    ['The narrator', 'Lead', 'The Tell-Tale Heart. He insists he is not mad, and proves it by telling, calmly, how he murdered the old man for his eye.'],
    ['The old man', 'Supporting', 'The Tell-Tale Heart. He has done the narrator no wrong. He has a pale blue eye, with a film over it.'],
    ['The officers', 'Minor', 'The Tell-Tale Heart. Three police officers who come at four in the morning about a shriek, and sit and chat.'],
    ['Montresor', 'Lead', 'The Cask of Amontillado. He has borne a thousand injuries from Fortunato, and vowed revenge for an insult he never names.'],
    ['Fortunato', 'Supporting', 'The Cask of Amontillado. A connoisseur of wine, proud of it, and drunk on carnival night.'],
    ['Prince Prospero', 'Lead', 'The Masque of the Red Death. He seals himself and a thousand courtiers in his abbey while the plague rages outside.'],
    ['The masked figure', 'Antagonist', 'The Masque of the Red Death. A guest dressed as a corpse of the Red Death, who is not wearing a costume.'],
  ];
  for (const [name, role, description] of CAST) {
    file = addCharacter(file, { name, description });
    file = updateCharacter(file, file.characters[file.characters.length - 1].id, { role });
  }

  // ------------------------------------------------------------- research
  const folders = file.researchCategories;
  const folder = (name) => folders.find((one) => one.name.toLowerCase().includes(name)) ?? folders[0];
  const note = (where, title, body) => {
    file = addResearchItem(file, { categoryId: folder(where).id, title, body });
    return file.researchItems[file.researchItems.length - 1];
  };
  const places = [
    note('location', 'The old man\'s house', 'Dark, shuttered, the old man\'s chamber at the top of the stairs. The floorboards of that room.'),
    note('location', 'The Montresor catacombs', 'The family vaults under the palazzo: nitre on the walls, bones piled to the vault overhead, the niche at the far end.'),
    note('location', 'Prospero\'s abbey', 'A castellated abbey, its gates welded shut. Seven rooms in a winding line, the last black, with blood-red windows.'),
  ];
  note('character', 'The narrator', 'Insists he is not mad. The more calmly he says it, the less we believe him.');
  note('character', 'Montresor', 'Never says what Fortunato\'s insult was.');
  note('idea', 'First person, and unreliable', 'Two of the three tales are told by their murderers. Let the reader hear what the teller does not.');
  note('idea', 'One house, one night', 'Each tale is shut into a single building: a chamber, a vault, an abbey.');
  const used = note('plot', 'The trowel', 'Montresor shows it as the "sign" of the masons. Fortunato takes it for a joke.');
  file = markResearchUsed(file, { itemId: used.id, beatId: passage('The sign of the masons').id });
  const rooms = section('Seven rooms');
  [
    ['The seven colours', 'Blue, purple, green, orange, white, violet, and black with scarlet panes.'],
    ['The clock\'s chime', 'Every hour the musicians stop to listen, and the dancers fall still.'],
  ].forEach(([title, body], index) => {
    const filed = note('plot', title, body);
    file = fileNoteUnder(file, filed.id, { kind: 'section', unitId: rooms.id });
    if (index === 1) file = markResearchUsed(file, { itemId: filed.id, beatId: passage('The ebony clock').id });
  });

  // -------------------------------------------------- setups and payoffs
  const promise = (title, description, setups, payoff) => {
    file = addSetupPayoff(file, { title, description });
    const record = file.setupsPayoffs[file.setupsPayoffs.length - 1];
    for (const [where, said] of setups) file = addSetupPoint(file, { setupPayoffId: record.id, description: said, location: passageRef(where), strength: 'written' });
    if (payoff) file = recordPayoff(file, { setupPayoffId: record.id, description: payoff[1], location: passageRef(payoff[0]) });
  };
  promise('The vulture eye', 'The old man\'s pale blue eye is the whole reason.',
    [['The eye of a vulture', 'He had the eye of a vulture']],
    ['The open eye', 'Wide open, and he grows furious']);
  promise('The heartbeat', 'The narrator hears the old man\'s heart beat louder and louder.',
    [['The beating of the heart', 'A low, dull, quick sound'], ['The hideous heart', 'The noise grows, and the officers smile']],
    ['Villains!', '"It is the beating of his hideous heart!"']);
  promise('The trowel', 'The mason\'s sign.',
    [['The sign of the masons', 'Montresor produces a trowel from under his cloak']],
    ['Tier upon tier', 'He walls up the niche with it']);
  promise('Nemo me impune lacessit', 'The Montresor motto: no one attacks me with impunity.',
    [['Nemo me impune lacessit', 'The arms and the motto']],
    ['In pace requiescat', 'Fifty years, and no one has disturbed the bones']);
  promise('The ebony clock', 'The clock in the black room, whose chime stops the revel every hour.',
    [['The ebony clock', 'The giant clock of ebony'], ['Who dares?', 'Midnight strikes']],
    ['The Red Death has come', 'The life of the ebony clock goes out with the last of the revellers']);
  promise('The seventh room', 'The black chamber with blood-coloured panes, where nobody will go.',
    [['Seven chambers', 'The seventh apartment, black velvet and scarlet glass']],
    ['The chase', 'Prospero follows the figure into the black room, and falls']);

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
  const guilt = theme('The mind betrays itself', 'The narrator\'s calm gives him away; the sound he hears is his own guilt.');
  const revenge = theme('Revenge', 'Montresor\'s revenge must be taken with impunity, and the avenger must make himself known.');
  const death = theme('No one escapes death', 'Walls, gates and riches keep nothing out.');
  const heart = motif('Hearts and heartbeats', 'The heart under the floor; Fortunato\'s heart; the dancers\' hearts at the chime.', 'sound');
  const clocks = motif('Clocks and time', 'The watch\'s minute hand, the hour at the door, the ebony clock.', 'object');
  const walls = motif('Walls and enclosures', 'The floorboards, the niche, the welded gates of the abbey.', 'location');
  const masks = motif('Masks and motley', 'Carnival motley and a mask of black silk; the masquerade; the figure in the mask of a corpse.', 'visual');
  file = relateMotifToTheme(file, guilt.id, heart.id);
  file = relateMotifToTheme(file, death.id, clocks.id);
  file = relateMotifToTheme(file, death.id, walls.id);
  file = relateMotifToTheme(file, revenge.id, walls.id);
  file = relateMotifToTheme(file, death.id, masks.id);
  tag('theme', guilt, 'Hear how calmly', 'how calmly I can tell you the whole story', 'Calm, and that is what gives him away');
  tag('theme', guilt, 'The hideous heart', 'louder', 'The sound grows inside him');
  tag('theme', guilt, 'Villains!', 'the beating of his hideous heart');
  tag('theme', revenge, 'A thousand injuries', 'I vowed revenge');
  tag('theme', revenge, 'A thousand injuries', 'with impunity');
  tag('theme', revenge, 'In pace requiescat', 'In pace requiescat');
  tag('theme', death, 'Prince Prospero\'s abbey', 'welded the bolts', 'Shutting the plague out');
  tag('theme', death, 'The Red Death has come', 'held illimitable dominion over all');
  tag('motif', heart, 'The beating of the heart', 'the beating of the old man’s heart');
  tag('motif', heart, 'Villains!', 'hideous heart');
  tag('motif', clocks, 'The lantern', 'A watch’s minute hand');
  tag('motif', clocks, 'The ebony clock', 'clock of ebony');
  tag('motif', clocks, 'The Red Death has come', 'ebony clock went out');
  tag('motif', walls, 'Under the planks', 'planks');
  tag('motif', walls, 'Tier upon tier', 'tier');
  tag('motif', walls, 'Prince Prospero\'s abbey', 'gates of iron');
  tag('motif', masks, 'Carnival', 'motley');
  tag('motif', masks, 'The masked figure', 'mask');

  // ------------------------------------------------------------- threads
  const thread = (name, description, moments) => {
    const made = addThread(file, { name, description, relationship: 'sequence' });
    file = made.file;
    for (const [where, phrase, said] of moments) {
      const at = words(where, phrase);
      file = addMoment(file, made.thread.id, { beatId: at.beatId, elementId: at.elementId, note: said }).file;
    }
  };
  thread('Down into the vaults', 'Montresor leads Fortunato deeper, one step at a time.', [
    ['To your vaults', 'vaults', 'Fortunato insists on going'],
    ['Down into the catacombs', 'catacombs', 'The long winding staircase'],
    ['The nitre, and the cough', 'Nitre', 'A chance to turn back, refused'],
    ['The niche', 'crypt', 'The last, most remote crypt'],
    ['Tier upon tier', 'tier', 'The wall goes up'],
  ]);
  thread('Through the seven rooms', 'The masked figure\'s path from the blue room to the black.', [
    ['Who dares?', 'Who dares', 'Prospero sees the figure'],
    ['Through the seven rooms', 'blue', 'It passes through the rooms'],
    ['The chase', 'velvet', 'Prospero follows it into the black room'],
    ['The Red Death has come', 'Red Death', 'And the Red Death holds dominion'],
  ]);

  // ---------------------------------------------------------- story links
  const sectionRef = (title) => ({ type: 'unit', id: section(title).id });
  file = linkEntities(file, { from: sectionRef('The eighth night'), to: sectionRef('Beneath the floorboards'), type: 'causes', label: 'The body under the floor' });
  file = linkEntities(file, { from: sectionRef('Beneath the floorboards'), to: sectionRef('The last tier'), type: 'relates_to', label: 'A body walled into the house' });
  file = linkEntities(file, { from: sectionRef('A thousand injuries'), to: sectionRef('The last tier'), type: 'causes', label: 'The revenge' });
  file = linkEntities(file, { from: sectionRef('The abbey sealed'), to: sectionRef('The masked figure'), type: 'causes', label: 'Shut in with it' });

  // ------------------------------------------------------------- outline
  // A row for each tale first, so the sections nest under their tale.
  const made = createOutline(file, { name: 'Outline' });
  file = made.file;
  const outlineId = made.outline.id;
  const add = (input) => {
    const added = addItem(file, outlineId, input);
    file = added.file;
    return added.itemId;
  };
  for (const [tale] of TALES) {
    const row = add({ kind: 'chapter', title: tale });
    // Tied to the tale's story marker, as Add to track ties the row it makes:
    // the tale is on the track already, so the row is green, not a plan.
    const marker = file.markers.find((one) => one.title === tale);
    file = {
      ...file,
      outlines: file.outlines.map((one) =>
        one.id === outlineId ? { ...one, items: one.items.map((item) => (item.id === row ? { ...item, boundMarkerId: marker.id } : item)) } : one,
      ),
    };
  }
  file = alignOutlineToScript(adoptScriptIntoOutline(file));
  const rowFor = (title) => file.outlines.find((one) => one.id === outlineId).items.find((one) => one.title === title);
  const planUnder = (under, kind, title) => {
    const parent = rowFor(under);
    if (parent) add({ parentId: parent.id, kind, title });
  };
  planUnder('Not mad', 'note', 'He tells it to prove he is sane: let every sentence prove the opposite');
  planUnder('The last tier', 'idea', 'Fifty years later: the confession, to whom?');
  planUnder('Seven rooms', 'note', 'East to west, blue to black: the rooms are a life');
  // A fourth tale, planned and not yet on the track.
  const usher = add({ kind: 'chapter', title: 'The Fall of the House of Usher' });
  for (const [name, beats] of [
    ['The house in the tarn', ['The letter from Roderick', 'The fissure in the wall']],
    ['Madeline', ['Buried alive in the vault']],
    ['The fall', ['She comes back', 'The house sinks into the tarn']],
  ]) {
    const row = add({ parentId: usher, kind: 'scene', title: name });
    for (const beatTitle of beats) add({ parentId: row, kind: 'beat', title: beatTitle });
  }
  for (const [title, body] of [
    ['The Amontillado', 'There is no cask. Montresor never had one.'],
    ['Carnival night', 'Everyone masked and drunk: nobody will remember seeing them leave together.'],
  ]) {
    const filed = note('plot', title, body);
    const row = rowFor('A thousand injuries');
    if (row) file = fileNoteUnder(file, filed.id, { kind: 'plan', itemId: row.id });
  }

  // ------------------------------------------------------ the story map
  const board = createBoard(file, { name: 'Tales of Mystery' });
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
  const heartFrame = card({ kind: 'frame', title: 'The Tell-Tale Heart' });
  const murder = card({ parentId: heartFrame, kind: 'plot_point', title: 'The murder' });
  card({ parentId: murder, kind: 'scene', title: 'The eighth night' });
  const confession = card({ parentId: heartFrame, kind: 'plot_point', title: 'The confession' });
  card({ parentId: confession, kind: 'scene', title: 'Beneath the floorboards' });
  const caskFrame = card({ kind: 'frame', title: 'The Cask of Amontillado' });
  const lure = card({ parentId: caskFrame, kind: 'plot_point', title: 'The lure' });
  card({ parentId: lure, kind: 'scene', title: 'A thousand injuries' });
  card({ parentId: lure, kind: 'scene', title: 'The vaults' });
  const walled = card({ parentId: caskFrame, kind: 'plot_point', title: 'Walled in' });
  card({ parentId: walled, kind: 'scene', title: 'The last tier' });
  const masqueFrame = card({ kind: 'frame', title: 'The Masque of the Red Death' });
  const sealed = card({ parentId: masqueFrame, kind: 'plot_point', title: 'The abbey sealed' });
  card({ parentId: sealed, kind: 'scene', title: 'Seven rooms' });
  const arrives = card({ parentId: masqueFrame, kind: 'plot_point', title: 'The Red Death arrives' });
  card({ parentId: arrives, kind: 'scene', title: 'The masked figure' });
  const castFrame = card({ kind: 'frame', title: 'Cast' });
  for (const one of file.characters) place('character', one.id, castFrame);
  const placesFrame = card({ kind: 'frame', title: 'Places' });
  for (const one of places) place('research', one.id, placesFrame);
  const themesFrame = card({ kind: 'frame', title: 'Themes' });
  const guiltCard = place('theme', guilt.id, themesFrame);
  const revengeCard = place('theme', revenge.id, themesFrame);
  const deathCard = place('theme', death.id, themesFrame);
  const link = (a, b, type) => {
    if (a && b) file = linkNodes(file, board.board.id, a, b, type ? { type } : {}).file;
  };
  link(murder, confession, 'causes');
  link(lure, walled, 'causes');
  link(sealed, arrives, 'causes');
  link(guiltCard, confession);
  link(revengeCard, walled);
  link(deathCard, arrives);

  return file;
}
