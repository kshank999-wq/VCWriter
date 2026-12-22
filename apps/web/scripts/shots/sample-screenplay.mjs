/**
 * **The screenplay sample, complete** (from Ken, December 2026: *I need a
 * completed project to work from* for the screenplay tutorials, *and the themes
 * and things that are linked within the script … along with showing it in the
 * outliner and the sculptor*).
 *
 * The whole of *Night of the Living Dead* (classics/night-full.mjs), every
 * scene titled and divided into named beats, three acts on the track, and
 * every module given something real to show, tied to the lines it is about:
 *
 * - characters with a role, a description and, for the three who change, an arc
 * - locations from the sluglines, and research notes, some filed and used
 * - setups paid off where they land, themes and motifs tagged on the lines
 *   that carry them, threads through the story, and story links between scenes
 * - the outline mirroring the track, every scene and beat bound, with plan
 *   notes and ideas under them
 * - a Sculptor map of acts, turning points and scenes, with the cast, places
 *   and themes placed from the library
 * - each scene's polarity, for the Editors' graph
 *
 * Names the help screenshots look for are kept (shot-list.mjs): the notes
 * *Setup: the cellar*, *Johnny has the car keys* and *The table legs*, the
 * outline's *The cemetery* and the Sculptor's *Barbra finds the farmhouse*.
 */
import {
  addArcPoint,
  addItem,
  addMarker,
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
  readFinalDraft,
  recordPayoff,
  relateMotifToTheme,
  setSceneGrid,
  splitBeatBefore,
  tagPassage,
  unitsInStoryOrder,
  updateBeat,
  updateCharacter,
  updateUnit,
} from '@vcwriter/domain';
import { NIGHT_FULL, nightFullLines } from './classics/night-full.mjs';

export function screenplaySample(fdx) {
  let file = buildProjectFromImport(readFinalDraft(fdx(nightFullLines())), {
    format: 'screenplay',
    title: 'Night of the Living Dead',
    author: 'George A. Romero & John A. Russo',
    fileCast: true,
    keepLocations: true,
  }).file;

  // ------------------------------------------------ scenes, beats and acts
  const units = unitsInStoryOrder(file);
  if (units.length !== NIGHT_FULL.length) throw new Error(`Expected ${NIGHT_FULL.length} scenes, the import made ${units.length}`);
  NIGHT_FULL.forEach((scene, index) => {
    const unit = units[index];
    file = updateUnit(file, unit.id, { title: scene.title });
    // The import makes one beat per scene; it is cut where each later beat's
    // first line begins, counted from the scene's own elements.
    const elements = beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements);
    const offset = elements[0]?.type === 'scene_heading' ? 1 : 0;
    let at = offset;
    const starts = scene.beats.map(([, lines]) => {
      const start = at;
      at += lines.length;
      return start;
    });
    if (at !== elements.length) throw new Error(`Scene "${scene.title}": ${elements.length} elements, ${at} expected`);
    for (const start of starts.slice(1)) file = splitBeatBefore(file, elements[start].id).file;
    beatsForUnit(file, unit.id).forEach((beat, beatIndex) => {
      const title = scene.beats[beatIndex]?.[0];
      if (title) file = updateBeat(file, beat.id, { title, status: 'written' });
    });
    if (scene.act) file = addMarker(file, { unitId: unit.id, title: scene.act, kind: 'act' }).file;
  });

  /** A beat by its title; a line in it by the words it contains. */
  const beat = (title) => {
    const found = file.beats.find((one) => one.title === title);
    if (!found) throw new Error(`No beat "${title}"`);
    return found;
  };
  const line = (beatTitle, words) => {
    const found = beat(beatTitle);
    const element = found.manuscript.elements.find((one) => one.text.includes(words));
    if (!element) throw new Error(`No line "${words}" in "${beatTitle}"`);
    return { beatId: found.id, elementId: element.id, quote: element.text };
  };
  const unit = (title) => file.units.find((one) => one.title === title);
  const beatRef = (title) => ({ type: 'beat', id: beat(title).id });

  // ------------------------------------------------------------- polarity
  const POLARITY = [
    ['Duty / resentment', 'neutral', 'neutral', 'flat', ''],
    ['Safety / danger', 'positive', 'double_negative', 'down', 'The man among the graves attacks'],
    ['Trapped / free', 'negative', 'positive', 'up', 'Barbra gets the car rolling'],
    ['Danger / refuge', 'negative', 'positive', 'up', 'Barbra gets inside the farmhouse'],
    ['Refuge / danger', 'positive', 'negative', 'down', 'The body at the top of the stairs'],
    ['Alone / not alone', 'negative', 'positive', 'up', 'Ben arrives'],
    ['Helpless / in control', 'negative', 'positive', 'up', 'Ben boards up the house'],
    ['Hope / grief', 'positive', 'negative', 'down', 'Barbra remembers Johnny'],
    ['Ignorance / knowledge', 'negative', 'negative', 'flat', 'The radio reports'],
    ['Trust / conflict', 'positive', 'negative', 'down', 'Harry has been in the cellar all along'],
    ['Family / division', 'negative', 'double_negative', 'down', 'Helen and Harry quarrel'],
    ['Despair / hope', 'negative', 'positive', 'up', 'Rescue stations'],
    ['Fear / method', 'negative', 'positive', 'up', 'They can be stopped'],
    ['Trapped / a way out', 'negative', 'positive', 'up', 'Gas for the truck'],
    ['Hope / disaster', 'positive', 'double_negative', 'down', 'The truck explodes'],
    ['Shelter / shut out', 'negative', 'positive', 'up', 'Ben gets back inside'],
    ['Horror', 'negative', 'double_negative', 'down', 'The dead at the wreck'],
    ['Holding / breaking', 'negative', 'double_negative', 'down', 'Ben shoots Harry'],
    ['Life / death', 'negative', 'double_negative', 'down', 'Karen turns'],
    ['Family / horror', 'negative', 'double_negative', 'down', 'Johnny among the dead'],
    ['Alive / alone', 'negative', 'negative', 'flat', 'Ben retreats to the cellar'],
    ['Threat / rescue', 'negative', 'positive', 'up', 'The posse is coming'],
    ['Waiting / hope', 'negative', 'positive', 'up', 'Ben climbs the stairs'],
    ['Rescue / death', 'positive', 'double_negative', 'down', 'Ben falls'],
  ];
  unitsInStoryOrder(file).forEach((one, index) => {
    const mark = POLARITY[index];
    if (!mark) return;
    const [value, polarityStart, polarityEnd, polarity, turn] = mark;
    file = setSceneGrid(file, one.id, { value, polarityStart, polarityEnd, polarity, turn });
  });

  // ------------------------------------------------------------ characters
  const person = (name) => file.characters.find((one) => one.name.toLowerCase() === name.toLowerCase());
  const CAST = [
    ['BEN', 'Lead', 'A practical man who takes charge the moment he walks in. He boards up the house, finds the rifle and keeps everyone alive through the night, and is shot at dawn by the men who came to save him.'],
    ['BARBRA', 'Lead', 'A young woman who sees her brother killed in the cemetery and spends most of the night in shock. She wakes in time to fight, and is taken by Johnny.'],
    ['HARRY', 'Antagonist', 'Harry Cooper hid in the cellar with his family while Barbra screamed upstairs. He insists the cellar is the safest place, and fights Ben for control of the house.'],
    ['HELEN', 'Supporting', 'Harry\'s wife, sick of his bluster, caring for their bitten daughter Karen in the cellar.'],
    ['TOM', 'Supporting', 'A young man from the neighbourhood who sides with Ben and plans the run for the gas pump.'],
    ['JUDY', 'Supporting', 'Tom\'s girlfriend. She will not let him go out to the truck alone.'],
    ['JOHNNY', 'Supporting', 'Barbra\'s brother. He teases her in the cemetery, is killed there, and comes back for her.'],
    ['SHERIFF McCLELLAN', 'Minor', 'Leads the posse sweeping the county, on television and at the farmhouse at dawn.'],
  ];
  for (const [name, role, description] of CAST) {
    const found = person(name);
    if (found) file = updateCharacter(file, found.id, { role, description });
  }
  const ARCS = [
    ['BEN', ['Arrives with nothing but a tire iron', 'Takes charge: boards up the house', 'Holds the house against Harry and the dead', 'Survives the night alone in the cellar', 'Shot by the posse at dawn']],
    ['BARBRA', ['Bored, dutiful, embarrassed by Johnny', 'Shattered by his death', 'Silent through most of the night', 'Wakes to fight at the door', 'Taken by Johnny']],
    ['HARRY', ['Hides in the cellar', 'Fights Ben for the house', 'Bars the door against Ben', 'Turns the rifle on him', 'Dies, and rises']],
  ];
  for (const [name, points] of ARCS) {
    const found = person(name);
    if (!found) continue;
    const begun = beginArc(file, found.id);
    file = begun.file;
    if (!begun.arc) continue;
    for (const text of points) file = addArcPoint(file, { arcId: begun.arc.id, text }).file;
  }

  // ------------------------------------------------------------- research
  const folders = file.researchCategories;
  const folder = (name) => folders.find((one) => one.name.toLowerCase().includes(name)) ?? folders[0];
  const note = (where, title, body) => {
    file = addResearchItem(file, { categoryId: folder(where).id, title, body });
    return file.researchItems[file.researchItems.length - 1];
  };
  note('location', 'The farmhouse', 'One house, one night. Everything happens inside it or at its windows. Ground floor boarded, an upstairs, and the cellar.');
  note('character', 'Ben', 'Takes charge and boards up the house. Clashes with Harry over upstairs or the cellar.');
  note('plot', 'Setup: the cellar', 'Harry insists the cellar is the safest place. Ben calls it a death trap, and ends the night down there.');
  note('idea', 'The news as a chorus', 'The radio and the television tell the house what is happening outside, and nobody in authority knows any more than the people inside.');
  note('idea', 'Dawn is not rescue', 'The posse arrives at dawn. The ending should feel like rescue right up until the shot.');
  const used = note('plot', 'The truck', 'Out of gas when Ben arrives. Filling it is the only way out, and it is what kills Tom and Judy.');
  file = markResearchUsed(file, { itemId: used.id, beatId: beat('Gas for the truck').id });

  // Notes filed on a scene, for the scene box and the writing screen (scene 4, *The farmhouse*).
  const farmhouse = unitsInStoryOrder(file)[3];
  [
    ['The radio on the mantel', 'Ben finds it while boarding up. It is how the house learns what is happening outside.'],
    ['The table legs', 'Ben breaks up the dining table for boards. Keep one leg in reach: it becomes a club later.'],
    ['Barbra in shock', 'She barely speaks once she is inside. Let her silence carry the scene.'],
  ].forEach(([title, body], index) => {
    const filed = note('plot', title, body);
    file = fileNoteUnder(file, filed.id, { kind: 'section', unitId: farmhouse.id });
    if (index === 0) file = markResearchUsed(file, { itemId: filed.id, beatId: beatsForUnit(file, farmhouse.id)[0].id });
  });

  // -------------------------------------------------- setups and payoffs
  const promise = (title, description, setups, payoff) => {
    file = addSetupPayoff(file, { title, description });
    const record = file.setupsPayoffs[file.setupsPayoffs.length - 1];
    for (const [beatTitle, words] of setups) {
      file = addSetupPoint(file, { setupPayoffId: record.id, description: words, location: beatRef(beatTitle), strength: 'written' });
    }
    if (payoff) file = recordPayoff(file, { setupPayoffId: record.id, description: payoff[1], location: beatRef(payoff[0]) });
  };
  promise('The cellar', 'Harry is sure the cellar is the safest place in the house; Ben calls it a death trap.',
    [['The Coopers come up from the cellar', 'The Coopers have been hiding in the cellar all along'], ['Upstairs or the cellar?', 'Harry: "The cellar is the safest place in the house"']],
    ['Ben retreats to the cellar', 'Ben survives the night in the cellar after all']);
  promise('"They\'re coming to get you, Barbra"', 'Johnny\'s joke in the cemetery comes true.',
    [['They\'re coming to get you, Barbra', 'Johnny teases Barbra among the graves']],
    ['Johnny among the dead', 'Johnny comes back for her']);
  promise('The car keys', 'Johnny pockets the keys at the grave; when he falls, Barbra cannot drive away.',
    [['At their father\'s grave', 'Johnny drops the keys into his coat pocket'], ['Johnny falls', 'The keys are still in his pocket']],
    ['No keys', 'No keys in the ignition']);
  promise('The rifle', 'Ben finds a rifle in the closet. Whoever holds it holds the house.',
    [['The rifle in the closet', 'Ben finds the rifle and a box of shells']],
    ['Ben shoots Harry', 'Harry turns it on Ben, and Ben takes it back']);
  promise('Karen\'s bite', 'Karen was bitten before the night began.',
    [['Karen is hurt', 'Harry: one of those things bit her'], ['Helen and Karen', 'Karen feverish under a coat in the cellar']],
    ['Karen turns', 'Karen sits up and bends over her father']);
  promise('Fire', 'Fire drives the dead back: Ben\'s burning chair, the bottles from the window.',
    [['The burning chair', 'The dead fall back from the burning chair'], ['Molotov cocktails', 'Bottles of kerosene for the yard']],
    ['The bonfire', 'At dawn the posse burns the dead, and Ben with them']);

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
  const tag = (kind, ownerId, beatTitle, words, noteText = '') => {
    const at = line(beatTitle, words);
    file = tagPassage(file, { kind, ownerId: ownerId, beatId: at.beatId, elementId: at.elementId, quote: at.quote, note: noteText }).file;
  };
  const inside = theme('The danger is inside the house too', 'The people in the farmhouse are as great a threat to one another as the dead outside.');
  const authority = theme('Nobody is coming to save you', 'The radio, the television and the posse know less than the people in the house, and the rescue, when it comes, kills Ben.');
  const family = theme('Family turns', 'Johnny comes back for Barbra; Karen kills her mother. The people closest to you are the ones who come for you.');
  const boards = motif('Boards over the windows', 'The house sealed a board at a time, and broken a board at a time.', 'visual');
  const fire = motif('Fire', 'The burning chair, the bottles, the truck, the bonfire at dawn.', 'visual');
  const broadcast = motif('The voice on the air', 'The radio and the television, telling the house what is happening and getting it wrong.', 'sound');
  const cellar = motif('The cellar', 'Safest place or death trap: the argument the whole night turns on.', 'location');
  file = relateMotifToTheme(file, inside.id, cellar.id);
  file = relateMotifToTheme(file, inside.id, boards.id);
  file = relateMotifToTheme(file, authority.id, broadcast.id);
  file = relateMotifToTheme(file, authority.id, fire.id);
  tag('theme', inside.id, 'The Coopers come up from the cellar', 'You heard her screaming', 'They listened, and stayed hidden');
  tag('theme', inside.id, 'Upstairs or the cellar?', 'I\'m the boss up here');
  tag('theme', inside.id, 'Harry will not open the door', 'Open the door!');
  tag('theme', inside.id, 'Harry takes the rifle', 'turns it on him');
  tag('theme', authority.id, 'The Venus probe', 'The government has not confirmed it');
  tag('theme', authority.id, 'Beat \'em or burn \'em', 'They go up pretty easy');
  tag('theme', authority.id, 'Ben falls', 'another one for the fire', 'The rescue is what kills him');
  tag('theme', family.id, 'They\'re coming to get you, Barbra', 'They\'re coming to get you, Barbra.');
  tag('theme', family.id, 'Johnny among the dead', 'Among the faces at the door is Johnny');
  tag('theme', family.id, 'Helen', 'sees what her daughter is doing');
  tag('motif', boards.id, 'Ben boards up the house', 'tears the legs off the dining table');
  tag('motif', boards.id, 'The dead break through the boards', 'Hands smash through the window boards');
  tag('motif', fire.id, 'The burning chair', 'sets it alight');
  tag('motif', fire.id, 'Fire from the window', 'Bottles of fire fall into the yard');
  tag('motif', fire.id, 'The truck explodes', 'The truck explodes');
  tag('motif', fire.id, 'The bonfire', 'set it alight');
  tag('motif', broadcast.id, 'The radio reports', 'Stay in your homes');
  tag('motif', broadcast.id, 'Rescue stations', 'Rescue stations have been set up');
  tag('motif', cellar.id, 'Upstairs or the cellar?', 'The cellar is the safest place in the house');
  tag('motif', cellar.id, 'Ben retreats to the cellar', 'shuts himself in the cellar after all');

  // ------------------------------------------------------------- threads
  const thread = (name, description, moments) => {
    const made = addThread(file, { name, description, relationship: 'sequence' });
    file = made.file;
    for (const [beatTitle, words, noteText] of moments) {
      const at = line(beatTitle, words);
      file = addMoment(file, made.thread.id, { beatId: at.beatId, elementId: at.elementId, note: noteText }).file;
    }
  };
  thread('The way out', 'The truck, the gas and the pump: the only plan for leaving the house.', [
    ['The truck out of gas', 'its tank empty', 'Ben\'s truck is out of gas'],
    ['Gas for the truck', 'There\'s a gas pump out by the barn', 'Tom knows where the pump key is'],
    ['The pump', 'Flame races across the ground', 'The torch catches the spilled gas'],
    ['The truck explodes', 'The truck explodes', 'The way out is gone'],
  ]);
  thread('The news', 'What the house learns from outside, and when.', [
    ['The radio reports', 'Reports are coming in', 'Killings across the eastern states'],
    ['Rescue stations', 'Rescue stations', 'Somewhere to go, if they can get there'],
    ['The Venus probe', 'radiation', 'A reason, unconfirmed'],
    ['Beat \'em or burn \'em', 'They go up pretty easy', 'How to stop them'],
  ]);

  // ---------------------------------------------------------- story links
  const sceneRef = (title) => ({ type: 'unit', id: unit(title).id });
  file = linkEntities(file, { from: sceneRef('The cemetery'), to: sceneRef('Johnny comes back'), type: 'causes', label: 'Johnny returns' });
  file = linkEntities(file, { from: sceneRef('The plan'), to: sceneRef('The run for the pump'), type: 'causes', label: 'The plan' });
  file = linkEntities(file, { from: sceneRef('The run for the pump'), to: sceneRef('Locked out'), type: 'causes', label: 'Harry bars the door' });
  file = linkEntities(file, { from: sceneRef('The posse on the news'), to: sceneRef('The posse'), type: 'establishes', label: 'The posse' });

  // ------------------------------------------------------------- outline
  // The outline mirrors the track: every scene and beat bound, in its order.
  const made = createOutline(file, { name: 'Outline' });
  file = alignOutlineToScript(adoptScriptIntoOutline(made.file));
  const outline = () => file.outlines.find((one) => one.id === made.outline.id);
  const rowFor = (title) => outline().items.find((one) => one.title === title);
  const plan = (under, kind, title) => {
    const parent = rowFor(under);
    if (parent) file = addItem(file, made.outline.id, { parentId: parent.id, kind, title }).file;
  };
  plan('The cemetery', 'note', 'Keep the man in the back of the frame first');
  plan('The cemetery', 'character', 'Johnny');
  plan('Boarding up', 'idea', 'The house as a fortress, built board by board');
  plan('The cellar door', 'note', 'The argument the whole film turns on');
  plan('The cellar door', 'character', 'Harry Cooper');
  plan('The run for the pump', 'idea', 'Every plan to leave makes it worse');
  plan('Another one for the fire', 'note', 'Play the posse as rescue until the shot');
  // Notes dropped on the cemetery in Research's outline column.
  for (const [title, body] of [
    ['Johnny has the car keys', 'They are in his pocket when he falls. Barbra cannot drive away.'],
    ['The man among the graves', 'Slow, but he never stops coming. Keep him in the back of the frame first.'],
  ]) {
    const filed = note('plot', title, body);
    const row = rowFor('The cemetery');
    if (row) file = fileNoteUnder(file, filed.id, { kind: 'plan', itemId: row.id });
  }

  // ------------------------------------------------------ the story map
  const board = createBoard(file, { name: 'Night of the Living Dead' });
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
  const actOne = card({ kind: 'frame', title: 'Act One: The cemetery' });
  const attack = card({ parentId: actOne, kind: 'plot_point', title: 'Johnny is attacked' });
  card({ parentId: attack, kind: 'scene', title: 'The cemetery' });
  card({ parentId: attack, kind: 'scene', title: 'The car' });
  const refuge = card({ parentId: actOne, kind: 'plot_point', title: 'Barbra finds the farmhouse' });
  card({ parentId: refuge, kind: 'scene', title: 'Inside the house' });
  card({ parentId: refuge, kind: 'scene', title: 'Ben arrives' });
  card({ parentId: refuge, kind: 'scene', title: 'Boarding up' });
  const actTwo = card({ kind: 'frame', title: 'Act Two: Under siege' });
  const cellarFight = card({ parentId: actTwo, kind: 'plot_point', title: 'The Coopers come up from the cellar' });
  card({ parentId: cellarFight, kind: 'scene', title: 'The cellar door' });
  const radio = card({ parentId: actTwo, kind: 'plot_point', title: 'The news: the dead are walking' });
  card({ parentId: radio, kind: 'scene', title: 'The television' });
  const pump = card({ parentId: actTwo, kind: 'plot_point', title: 'The run for the pump fails' });
  card({ parentId: pump, kind: 'scene', title: 'The run for the pump' });
  card({ parentId: pump, kind: 'scene', title: 'Locked out' });
  const actThree = card({ kind: 'frame', title: 'Act Three: The night' });
  const breach = card({ parentId: actThree, kind: 'plot_point', title: 'The house falls' });
  card({ parentId: breach, kind: 'scene', title: 'The siege' });
  card({ parentId: breach, kind: 'scene', title: 'Johnny comes back' });
  const dawn = card({ parentId: actThree, kind: 'plot_point', title: 'Dawn' });
  card({ parentId: dawn, kind: 'scene', title: 'Another one for the fire' });
  const castFrame = card({ kind: 'frame', title: 'Cast' });
  for (const name of ['BEN', 'BARBRA', 'HARRY', 'HELEN', 'TOM', 'JUDY', 'JOHNNY']) {
    const found = person(name);
    if (found) place('character', found.id, castFrame);
  }
  const placesFrame = card({ kind: 'frame', title: 'Places' });
  // The places the import wrote up from the sluglines, in Research ▸ Locations.
  const locationsFolder = file.researchCategories.find((one) => one.name === 'Locations');
  for (const name of ['CEMETERY', 'FARMHOUSE', 'FARMHOUSE - CELLAR', 'FARMHOUSE - YARD']) {
    const found = file.researchItems.find((one) => one.categoryId === locationsFolder?.id && one.title === name);
    if (found) place('research', found.id, placesFrame);
  }
  const themesFrame = card({ kind: 'frame', title: 'Themes' });
  const insideCard = place('theme', inside.id, themesFrame);
  place('theme', authority.id, themesFrame);
  place('theme', family.id, themesFrame);
  const link = (a, b, type) => {
    if (a && b) file = linkNodes(file, board.board.id, a, b, type ? { type } : {}).file;
  };
  link(attack, refuge, 'causes');
  link(refuge, cellarFight, 'causes');
  link(radio, pump, 'causes');
  link(pump, breach, 'causes');
  link(breach, dawn, 'causes');
  link(insideCard, cellarFight);

  return file;
}
