import { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, InputAccessoryView, Keyboard, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import {
  applyCorrection,
  captureKeyName,
  captureVocabulary,
  categoryChoices,
  parseCategoryChoices,
  NO_CATEGORY_CHOICES,
  type CategoryChoices,
  guidedQuestion,
  emptySitting,
  everything,
  hear,
  hearPause,
  startGuided,
  projectFailed,
  projectMade,
  projectNamed,
  readSpoken,
  readCategoryCommand,
  applyCategoryCommand,
  sayBack,
  type ProjectFormat,
  type Sitting,
} from '@vcwriter/domain';
import { getCategories, makeProject, putCategories, type ProjectSummary, type StoryChoice } from '../host/api';
import { StoryPicker } from './StoryPicker';
import { CategoryEditor } from './CategoryEditor';
import { file as fileNote, newClientCaptureId, pendingCaptures } from '../host/queue';
import { canHear, mayHear, readyToSpeak, startDictation, type DictationSession } from '../host/listen';
import { beep, hush, readAloud } from '../host/say';
import { colour, styles } from '../theme';

/**
 * Catching a thought (addendum 27 §7).
 *
 * **Every rule on this screen is the domain's**, which is the whole reason a
 * native app was two days' work rather than two months'. `hear` folds an
 * utterance into the walk, `readSpoken` reads one for the typed screen,
 * `captureVocabulary` says what may be said at this project, `speakBack` says
 * what to answer aloud — the same functions, the same tests, the same
 * behaviour as vc-writer.com. This file hears, speaks, draws and files, and
 * decides nothing.
 *
 * Addendum 09 §13's lesson is kept structurally: **`file` writes the note down
 * and sends it**, so there is no way to do half of it here the way the web app
 * once did.
 */
export function Capture({
  project,
  onProjects,
  onReview,
  onProjectMade,
  onSubscribe,
}: {
  project: ProjectSummary;
  onProjects(): void;
  onReview(): void;
  onProjectMade(made: ProjectSummary): void;
  /**
   * Offered only where the subscription will not let a note be sent (addendum
   * 27 §14.6). **Capture is never blocked**: the note is written to this phone
   * whatever the subscription says, because a notebook that refuses a thought
   * loses it. What is said is that it is waiting rather than gone.
   */
  onSubscribe?: (() => void) | undefined;
}) {
  const format = (project.format as ProjectFormat) ?? 'screenplay';
  const vocabulary = captureVocabulary(format);
  /**
   * **The writer's own categories** (§35): what they added and which of the
   * format's they hid, kept per project on this phone, and the list the chips
   * draw from.
   */
  const categoriesKey = `vcwriter-notes-categories:${project.id}`;
  /** Set while a change made here has not reached the account yet. */
  const pendingKey = `vcwriter-notes-categories-pending:${project.id}`;
  const [choices, setChoices] = useState<CategoryChoices>(NO_CATEGORY_CHOICES);
  const choicesRef = useRef<CategoryChoices>(NO_CATEGORY_CHOICES);
  const [editingCategories, setEditingCategories] = useState(false);
  /**
   * **Kept with the account, and on the phone** (from Ken, 16 November: *do the
   * phone categories by voice and sync*). The phone's own copy comes first,
   * so the list is there without signal; then the account's. A change this
   * phone has not managed to send yet wins and is sent; otherwise the
   * account's list is the list. A list made before syncing existed, with none
   * on the account yet, is sent up rather than lost.
   */
  const keep = (next: CategoryChoices) => {
    choicesRef.current = next;
    setChoices(next);
    walk.current = { ...walk.current, categories: next };
  };
  const send = (next: CategoryChoices) =>
    void putCategories(project.id, next).then((said) =>
      said.ok
        ? AsyncStorage.removeItem(pendingKey).catch(() => undefined)
        : AsyncStorage.setItem(pendingKey, '1').catch(() => undefined),
    );
  useEffect(() => {
    let live = true;
    keep(NO_CATEGORY_CHOICES);
    void (async () => {
      const local = parseCategoryChoices(await AsyncStorage.getItem(categoriesKey).catch(() => null));
      const pending = (await AsyncStorage.getItem(pendingKey).catch(() => null)) === '1';
      if (live) keep(local);
      const account = await getCategories(project.id);
      if (!live || !account.ok) return;
      const madeHere = local.own.length > 0 || local.hidden.length > 0;
      if (pending || (!account.data.kept && madeHere)) {
        send(local);
        return;
      }
      if (account.data.kept) {
        const theirs = { own: account.data.own, hidden: account.data.hidden };
        keep(theirs);
        void AsyncStorage.setItem(categoriesKey, JSON.stringify(theirs)).catch(() => undefined);
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);
  const changeChoices = (next: CategoryChoices) => {
    keep(next);
    void AsyncStorage.setItem(categoriesKey, JSON.stringify(next)).catch(() => undefined);
    void AsyncStorage.setItem(pendingKey, '1').catch(() => undefined);
    send(next);
  };
  const categories = categoryChoices(format, choices);
  /**
   * The story of a collection the notes are for (addendum 27 §23), chosen from
   * the list at the top of the screen and remembered per project, so a walk
   * back into the same collection is still on the same story. A ref beside it
   * for the recogniser's callbacks, which run outside a render.
   */
  const collection = format === 'short_story';
  const [story, setStory] = useState<StoryChoice | null>(null);
  const storyRef = useRef<StoryChoice | null>(null);
  const storyKey = `vcwriter-notes-story:${project.id}`;
  const chooseStory = (next: StoryChoice | null) => {
    storyRef.current = next;
    setStory(next);
    if (next) void AsyncStorage.setItem(storyKey, JSON.stringify(next)).catch(() => undefined);
  };
  useEffect(() => {
    if (!collection) return;
    void AsyncStorage.getItem(storyKey)
      .then((kept) => {
        if (kept && !storyRef.current) chooseStory(JSON.parse(kept) as StoryChoice);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  /** Typed capture. */
  const [category, setCategory] = useState<string>('idea');
  /**
   * **The note box's scroll bar** (§35, from Ken: *if you go past, it will now
   * have a scroll bar next to it, just like any other web page or app*). A
   * phone shows a text box's bar only while it moves, so this one is drawn,
   * and stays while there is more than fits.
   */
  const [noteScroll, setNoteScroll] = useState({ box: 0, content: 0, top: 0 });
  const [subjectName, setSubjectName] = useState('');
  const [text, setTextState] = useState('');
  /**
   * The words as they are **now**, for whatever runs after an await: a stop
   * commits the last dictated words through a callback, and Save and Read it
   * back read them in the same breath, before any render would hand them a
   * fresh `text`.
   */
  const textRef = useRef('');
  /** Set when typing took over a dictation: its last words are in the box already. */
  const typedOver = useRef(false);
  /**
   * **The boxes are the keyboard's while it writes** (addendum 27 §21, from
   * Ken: *when I use the dictate on the phone… and I speak in a title, then
   * when I stop the dictation, it repeats it*). iOS's own dictation writes into
   * the box and finishes by replacing what it wrote; a box whose `value` the
   * app hands back on every change gets the words a second time. So the boxes
   * keep their own text (`defaultValue`), and only a change the app makes —
   * our dictation, a correction, a save clearing them — redraws one, by a new
   * `key`.
   */
  const [bodyDrawn, setBodyDrawn] = useState(0);
  const [titleDrawn, setTitleDrawn] = useState(0);
  const setText = (next: string | ((current: string) => string)) => {
    textRef.current = typeof next === 'function' ? next(textRef.current) : next;
    setTextState(textRef.current);
    setBodyDrawn((n) => n + 1);
  };
  /** Words the writer typed or the keyboard dictated: already in the box. */
  const typedText = (typed: string) => {
    textRef.current = typed;
    setTextState(typed);
  };
  /** The title as it is now, for a phrase heard between renders. */
  const subjectRef = useRef('');
  const typedTitle = (name: string) => {
    subjectRef.current = name;
    setSubjectName(name);
  };
  const putTitle = (name: string) => {
    typedTitle(name);
    setTitleDrawn((n) => n + 1);
  };
  const [interim, setInterim] = useState('');
  /**
   * **Which box the Dictate button writes into** (addendum 27 §22, from Ken:
   * *when I use the dictate button, I'm trying to put a title. It jumps down to
   * the body portion*). The box last touched, or the one chosen beside the
   * button; a title heard moves it on to the note, as the hands-free walk does.
   */
  // **Title first** (addendum 27 §28, from Ken: *I'd like to just be able to
  // hit the dictate button and it defaults to where it's set to title first*):
  // a new note starts on its title, and a title heard moves it on to the note.
  const [into, setInto] = useState<'title' | 'body'>('title');
  const intoRef = useRef<'title' | 'body'>('title');
  const aim = (box: 'title' | 'body') => {
    intoRef.current = box;
    setInto(box);
  };
  const titleBox = useRef<TextInput>(null);
  const bodyBox = useRef<TextInput>(null);
  /** Whether the keyboard is up, for the tab that brings it back (§22). */
  const [keyboardUp, setKeyboardUp] = useState(false);
  /**
   * **The keyboard is down until it is asked for** (addendum 27 §24, from Ken:
   * *it's made mainly to dictate into… I want the keyboard by default to be
   * collapsed unless you click the bottom keyboard tab*). Touching a box puts
   * the cursor there and chooses where Dictate writes, and nothing more; only
   * the Keyboard tab sets this, and the keyboard going away clears it.
   */
  const [typing, setTyping] = useState(false);
  const showKeyboard = () => {
    const box = (intoRef.current === 'title' ? titleBox : bodyBox).current;
    setTyping(true);
    // A box already focused without its keyboard has to be focused again for
    // the keyboard to come, once the prop allowing it has landed.
    box?.blur();
    setTimeout(() => box?.focus(), 60);
  };
  const hideKeyboard = () => {
    setTyping(false);
    Keyboard.dismiss();
  };
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardUp(false);
      setTyping(false);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const [heard, setHeard] = useState<string | null>(null);
  const [undone, setUndone] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  /**
   * **Where the last Save got to**, drawn on the button itself (addendum 27
   * §18, from Ken: *it needs to change color or do something to let you know
   * it's saving. I'm not sure if it is saving or not*). The sentence used to
   * be at the foot of the screen, under the keyboard.
   */
  const [saving, setSaving] = useState<'idle' | 'saving' | 'sent' | 'waiting' | 'failed'>('idle');
  /** Notes on this phone that have not gone, and why the last one did not. */
  const [waiting, setWaiting] = useState<{ count: number; why: string | null }>({ count: 0, why: null });
  const countWaiting = async () => {
    try {
      const left = await pendingCaptures();
      setWaiting({ count: left.length, why: left.find((one) => one.lastError)?.lastError ?? null });
    } catch {
      // The count is a courtesy; a phone that cannot read its queue still saves.
    }
  };

  /** The walk. */
  const [handsFree, setHandsFree] = useState(false);
  const [listening, setListening] = useState(false);
  const [sitting, setSitting] = useState<Sitting>(emptySitting());
  const walk = useRef<Sitting>(emptySitting());
  const session = useRef<DictationSession | null>(null);
  const [hearable, setHearable] = useState<boolean | null>(null);

  /**
   * The project in hand, read from a **ref** wherever the recogniser reads it.
   *
   * A callback from the microphone runs outside a render, where the ref is the
   * one that is current and the closed-over state is whatever it was when the
   * sitting began — which on a walk is a project the writer may have changed
   * out loud since.
   */
  const chosen = useRef<ProjectSummary>(project);
  useEffect(() => {
    chosen.current = project;
  }, [project]);
  const formatNow = (): ProjectFormat => (chosen.current.format as ProjectFormat) ?? 'screenplay';

  useEffect(() => {
    void countWaiting();
    void canHear().then(setHearable);
    return () => {
      session.current?.stop();
      hush();
    };
  }, []);

  // A category said aloud still counts if it was hidden from the chips.
  const spokenHidden = vocabulary.find((one) => one.key === category);
  const picked =
    categories.find((one) => one.key === category) ??
    (spokenHidden ? { key: spokenHidden.key as string, name: spokenHidden.name, takesName: spokenHidden.takesName, own: false } : categories[0]);
  const chosenKey: string = picked?.key ?? 'idea';
  const takesName = picked?.takesName ?? false;

  // ------------------------------------------------------------- filing

  const put = async (note: {
    key: string | null;
    subjectName: string | null;
    text: string;
    group?: string | null;
    spoken: boolean;
  }): Promise<'sent' | 'waiting' | 'failed'> => {
    const words = note.text.trim();
    if (words.length === 0 && !note.subjectName) return 'failed';
    let why: string | null;
    try {
      why = await fileNote({
        clientCaptureId: newClientCaptureId(),
        projectId: chosen.current.id,
        rawText: words,
        source: note.spoken ? 'mobile_voice' : 'mobile_text',
        capturedAt: new Date().toISOString(),
        category: note.key,
        subjectName: note.subjectName,
        subcategory: note.group ?? null,
        storyId: collection ? (storyRef.current?.id ?? null) : null,
        syncedAt: null,
        lastError: null,
        attempts: 0,
      });
    } catch (error) {
      // Not even written to the phone: said, rather than a press that did nothing.
      setStatus(`Could not save on this phone: ${error instanceof Error ? error.message : String(error)}`);
      void countWaiting();
      return 'failed';
    }
    // **The reason, when it did not go** (addendum 27 §17). This said *it will
    // go when there is signal* whatever the reason was, and the reason on
    // Ken's phone was the server refusing a note — so *Save it* looked like it
    // worked and nothing ever arrived.
    setStatus(why ? `Saved on this phone, not sent yet: ${why}` : 'Saved and sent');
    void countWaiting();
    return why ? 'waiting' : 'sent';
  };

  /**
   * **Typing ends the dictation it is typed over**, and what is in the box is
   * what is kept — the guess included — once. The box used to show the words
   * plus the recogniser's guess, and every key pressed wrote both back as the
   * words with the guess drawn on the end again: Ken's backspace that kept
   * writing *erase all*.
   */
  const typingOver = () => {
    if (interim.length === 0 && !listening) return;
    typedOver.current = true;
    const was = session.current;
    session.current = null;
    setListening(false);
    setInterim('');
    void was?.stop();
  };

  /** Stop listening and wait for the last words to be committed. */
  const stopListening = async () => {
    const was = session.current;
    session.current = null;
    if (was) await was.stop();
    setListening(false);
  };

  const save = async () => {
    if (saving === 'saving') return;
    setSaving('saving');
    // **Stopped first**, so the dictated words are committed before they are
    // read: an iPhone holds them provisional until then, and Save used to
    // find the box empty and do nothing at all.
    await stopListening();
    const words = textRef.current.trim();
    if (words.length === 0 && !subjectName.trim()) {
      setStatus('Nothing to save yet. Dictate or type the note first.');
      setSaving('failed');
      return;
    }
    const went = await put({
      key: chosenKey,
      subjectName: subjectName.trim() || null,
      text: words,
      spoken: false,
    });
    setSaving(went);
    if (went === 'failed') return;
    setTimeout(() => setSaving((now) => (now === went ? 'idle' : now)), 4000);
    setText('');
    setInterim('');
    // The name goes with the note; the category stays, because somebody
    // catching three thoughts about one person should say it once.
    putTitle('');
    setUndone(null);
    setHeard(null);
    // The next note starts on its title, as the first did.
    aim('title');
  };

  /**
   * Read the note back: listening stopped and its words committed first, the
   * phone switched from recording to playback, and a sentence where there is
   * nothing yet rather than a press that does nothing.
   */
  /**
   * **Reset the note in hand** (addendum 27 §27, from Ken: *we need a way to
   * cancel the note… if you start writing a note and you have to go all the
   * way back out to the project screen and go back in*). Dictation stops
   * without keeping what it was hearing, and the title and note are emptied;
   * the kind and the story stay, as they do after a save. Asked first when
   * there is anything to lose.
   */
  const cancelNote = () => {
    const clear = () => {
      typedOver.current = true;
      const was = session.current;
      session.current = null;
      setListening(false);
      void was?.stop();
      setInterim('');
      setText('');
      putTitle('');
      setUndone(null);
      setHeard(null);
      setStatus(null);
      aim('title');
    };
    const anything = textRef.current.trim().length > 0 || subjectRef.current.trim().length > 0 || interim.length > 0;
    if (!anything) {
      clear();
      return;
    }
    Alert.alert('Reset this note?', 'The title and the note are cleared and nothing is saved.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: clear },
    ]);
  };

  const readBack = async (onDone?: () => void) => {
    await stopListening();
    const words = textRef.current.trim();
    if (words.length === 0 && !subjectName.trim()) {
      setStatus('Nothing to read back yet. Dictate or type the note first.');
      return;
    }
    readyToSpeak();
    readAloud(sayBack({ category: chosenKey, subjectName: subjectName.trim() || null, text: words }, format), setStatus, onDone);
  };

  // ------------------------------------------- listening for “dictate”

  /**
   * **Say “dictate”** (from Ken, December 2026: *instead of tapping the
   * dictate button … an option to be able to set it to where you say dictate,
   * maybe a little button that has a microphone … and then you can just work
   * hands-free from that screen*). The small microphone beside Dictate turns
   * it on: the screen listens for a few words and does what the buttons do —
   * “dictate” starts Dictate as a tap does, “stop dictating” stops it, “save
   * it” saves and “read it back” reads it back. Everything else on the screen
   * works as before.
   */
  const [wake, setWake] = useState(false);
  const wakeRef = useRef(false);
  const wakeSession = useRef<DictationSession | null>(null);
  const acting = useRef(false);

  const stopWake = async () => {
    const was = wakeSession.current;
    wakeSession.current = null;
    if (was) await was.stop();
  };

  const wordHeard = (said: string): 'dictate' | 'save' | 'read' | null => {
    const words = said.toLowerCase();
    if (/\bdictate\b/.test(words)) return 'dictate';
    if (/\bsave (it|the note|this|note)\b/.test(words)) return 'save';
    if (/\bread (it|this|the note) back\b/.test(words)) return 'read';
    return null;
  };

  const heardWhileWaiting = async (said: string) => {
    const action = wordHeard(said);
    if (!action || acting.current) return;
    acting.current = true;
    await stopWake();
    if (action === 'dictate') await toggleDictation();
    else if (action === 'save') {
      await save();
      setTimeout(() => latestListen.current(), 400);
    } else await readBack(() => setTimeout(() => latestListen.current(), 400));
    acting.current = false;
  };
  const latestHeard = useRef(heardWhileWaiting);
  latestHeard.current = heardWhileWaiting;

  /** Listen for the words, unless Dictate is listening already; restarted when it ends. */
  const listenForWord = () => {
    if (!wakeRef.current || wakeSession.current || session.current) return;
    wakeSession.current = startDictation({
      onFinal: (chunk) => void latestHeard.current(chunk),
      onInterim: (guess) => {
        if (wordHeard(guess)) void latestHeard.current(guess);
      },
      onError: (message) => setStatus(message),
      onEnd: () => {
        wakeSession.current = null;
        if (wakeRef.current && !session.current && !acting.current) setTimeout(() => latestListen.current(), 400);
      },
    });
  };
  const latestListen = useRef(listenForWord);
  latestListen.current = listenForWord;

  const toggleWake = async () => {
    if (wakeRef.current) {
      wakeRef.current = false;
      setWake(false);
      await stopWake();
      return;
    }
    if (!(await mayHear())) {
      setStatus('VC Writer Notes needs the microphone and speech to hear you.');
      return;
    }
    wakeRef.current = true;
    setWake(true);
    setStatus(null);
    listenForWord();
  };

  // Leaving the screen stops listening for the word.
  useEffect(
    () => () => {
      wakeRef.current = false;
      void wakeSession.current?.stop();
    },
    [],
  );

  // ------------------------------------------------- one utterance, typed

  const heardTyped = (chunk: string) => {
    // Into the title: the words are the title, and the next go to the note.
    if (intoRef.current === 'title') {
      const words = chunk.trim().replace(/[.!?]+$/, '');
      if (words.length === 0) return;
      putTitle(subjectRef.current ? `${subjectRef.current} ${words}` : words);
      aim('body');
      return;
    }
    // *New category Mara*, *delete category Mara* (from Ken, 16 November).
    const categoryCommand = readCategoryCommand(chunk);
    if (categoryCommand) {
      const done = applyCategoryCommand(formatNow(), choicesRef.current, categoryCommand);
      if (done.choices !== choicesRef.current) changeChoices(done.choices);
      setHeard(done.said);
      return;
    }
    const command = readSpoken(chunk, formatNow(), choicesRef.current);
    if (command.kind === 'category') {
      setCategory(command.category);
      if (command.subjectName) putTitle(command.subjectName);
      const said = captureKeyName(command.category, formatNow());
      setHeard(command.subjectName ? `${said} — ${command.subjectName}` : said);
      if (command.text.length > 0) append(command.text);
      return;
    }
    if (command.kind === 'correction') {
      const after = applyCorrection(textRef.current, command.text);
      setUndone(after.previous);
      setText(after.text);
      setHeard('Correction');
      return;
    }
    append(command.text);
  };

  const append = (chunk: string) => {
    const words = chunk.trim();
    if (words.length === 0) return;
    // After a space or a new line (§32) the words follow straight on.
    setText((current) => `${current}${current.length > 0 && !/\s$/.test(current) ? ' ' : ''}${words}`);
  };

  /**
   * **Enter** (addendum 27 §32, from Ken: *a little enter button… so you can
   * organize your notes a little bit better and just tap enter so you can
   * continue the note and make sections within the note*). A new line at the
   * end of the note, where the next words — dictated or typed — begin. On the
   * title, Enter moves on to the note, as Return does in a form.
   */
  const newLine = () => {
    if (intoRef.current === 'title') {
      aim('body');
      return;
    }
    setText((current) => (current.trim().length === 0 ? current : `${current.replace(/[ \t]+$/, '')}\n`));
  };

  // ------------------------------------------------------ one turn of a walk

  /** The few seconds of quiet that ask *are you done* (addendum 27 §18). */
  const PAUSE_MS = 3500;
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const clearPause = () => {
    if (pauseTimer.current) clearTimeout(pauseTimer.current);
    pauseTimer.current = null;
  };

  /**
   * Answer out loud **without hearing the answer** (addendum 27 §17–18). The
   * phone's own questions came back as words in Ken's note, so listening is
   * paused outright while it speaks, and resumed a moment after.
   */
  const speakOnWalk = (words: string) => {
    clearPause();
    session.current?.pause();
    setSpeaking(true);
    readAloud(words, setStatus, () => {
      setTimeout(() => {
        setSpeaking(false);
        session.current?.resume();
      }, 350);
    });
  };

  /** Somebody is talking: the question waits until they stop for a few seconds. */
  const heardSomething = () => {
    clearPause();
    if (walk.current.ask !== 'body' && walk.current.ask !== 'visual') return;
    pauseTimer.current = setTimeout(() => {
      const after = hearPause(walk.current);
      walk.current = after;
      setSitting(after);
      if (after.speak) speakOnWalk(after.speak);
    }, PAUSE_MS);
  };

  const heardHandsFree = (chunk: string) => {
    const before = walk.current;
    const after = hear({ ...before, categories: choicesRef.current }, chunk, formatNow());
    walk.current = after;
    setSitting(after);
    // A category made or deleted by voice is kept and synced like one from the gear.
    if (after.categoriesChanged && after.categories) changeChoices(after.categories);

    // Every note this phrase closed goes to the phone **and is sent** at once
    // (addendum 09 §13).
    for (const done of after.filed.slice(before.filed.length)) void put({ ...done, key: done.key, spoken: true });

    if (after.opened) beep('open');

    if (after.wants) {
      const found = projectNamed(after.wants, [{ id: chosen.current.id, name: chosen.current.title }]);
      speakOnWalk(found ? `${chosen.current.title}.` : `No project called ${after.wants}.`);
      return;
    }
    if (after.speak) speakOnWalk(after.speak);
    else heardSomething();

    if (after.makes) void startProject(after.makes);
  };

  const startProject = async (plan: { name: string; format: ProjectFormat }) => {
    const said = await makeProject({ title: plan.name, format: plan.format });
    if (!said.ok) {
      // A failure **keeps the plan**, so a retry is one word.
      walk.current = projectFailed(walk.current, plan, said.error);
      setSitting(walk.current);
      speakOnWalk(said.error);
      return;
    }
    walk.current = projectMade(walk.current, plan);
    setSitting(walk.current);
    chosen.current = said.data;
    onProjectMade(said.data);
    speakOnWalk(`${said.data.title}. Ready.`);
  };

  const toggleWalk = async () => {
    if (handsFree) {
      clearPause();
      hush();
      // The last words heard are filed with the rest, not dropped at the stop.
      await stopListening();
      setHandsFree(false);
      setSpeaking(false);
      // Whatever was still open is kept: a notebook that only kept what you
      // remembered to close is one you stop trusting after the first walk.
      const left = everything(walk.current);
      for (const open of left.slice(walk.current.filed.length)) void put({ ...open, spoken: true });
      walk.current = emptySitting();
      setSitting(emptySitting());
      setStatus(left.length === 1 ? '1 note saved' : `${left.length} notes saved`);
      return;
    }

    if (!(await mayHear())) {
      setStatus('VC Writer Notes needs the microphone and speech to hear you.');
      return;
    }
    // **A walk that asks** (addendum 27 §18): the first question is the kind.
    walk.current = { ...startGuided(formatNow()), categories: choicesRef.current };
    setSitting(walk.current);
    session.current = startDictation(
      {
        onFinal: (chunk) => {
          setInterim('');
          heardHandsFree(chunk);
        },
        onInterim: (guess) => {
          setInterim(guess);
          if (guess) heardSomething();
        },
        onError: (message) => {
          clearPause();
          setStatus(message);
          setHandsFree(false);
          setListening(false);
        },
        onEnd: () => {
          setInterim('');
          setListening(false);
        },
      },
      // A phrase that has stopped changing is what was said.
      { commitAfterMs: 1500 },
    );
    setHandsFree(true);
    setListening(true);
    setStatus(null);
    if (walk.current.speak) speakOnWalk(walk.current.speak);
  };

  const toggleDictation = async () => {
    if (listening) {
      await stopListening();
      return;
    }
    if (!(await mayHear())) {
      setStatus('VC Writer Notes needs the microphone and speech to hear you.');
      return;
    }
    typedOver.current = false;
    // The keyboard goes down while the phone listens (§22); the Keyboard tab
    // at the foot brings it back.
    hideKeyboard();
    session.current = startDictation({
      onFinal: (chunk) => {
        setInterim('');
        // Working by voice: “stop dictating” stops, and is not written down.
        if (wakeRef.current && /^\s*stop (dictating|dictation|listening)[\s.!]*$/i.test(chunk)) {
          void stopListening();
          return;
        }
        if (typedOver.current) return;
        heardTyped(chunk);
      },
      onInterim: setInterim,
      onError: (message) => {
        setStatus(message);
        setListening(false);
      },
      onEnd: () => {
        setInterim('');
        setListening(false);
        // Back to listening for “dictate”, if that is on.
        if (wakeRef.current) setTimeout(() => latestListen.current(), 500);
      },
    });
    setListening(true);
  };

  // ------------------------------------------------------------- the screen

  /** Turned on its side: the note on the left, the controls on the right (§26). */
  const { width, height } = useWindowDimensions();
  const wide = width > height;

  /**
   * **What a box starts with, read once per drawing** (§26). A `defaultValue`
   * that follows the words is handed to the native box on every change, as a
   * `value` is — the keyboard's dictation doubled the title through it. So it
   * is worked out only when the box is drawn again (its `key` changes), from
   * the words as they are then.
   */
  const titleKey = `title-${titleDrawn}-${into === 'title' ? interim : ''}`;
  const bodyKey = `body-${bodyDrawn}-${into === 'body' ? interim : ''}`;
  const titleSeed = useMemo(
    () => (into === 'title' && interim.length > 0 ? `${subjectRef.current}${subjectRef.current ? ' ' : ''}${interim}` : subjectRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [titleKey],
  );
  const bodySeed = useMemo(
    () => (into === 'body' && interim.length > 0 ? `${textRef.current}${textRef.current.length > 0 && !/\s$/.test(textRef.current) ? ' ' : ''}${interim}` : textRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bodyKey],
  );

  if (handsFree) {
    const open = sitting.open;
    const asking = guidedQuestion(sitting, formatNow());
    return (
      <View style={styles.screen}>
        <View style={styles.bar}>
          <Text style={styles.muted} numberOfLines={1}>
            {project.title}
            {/* A walk's notes go into the story chosen before it (§23). */}
            {collection && story ? ` · ${story.title}` : ''}
          </Text>
          <Text style={[styles.muted, { color: speaking ? colour.gold : listening ? colour.live : colour.muted }]}>
            {speaking ? '◆ Speaking' : listening ? '● Listening' : 'Paused'}
          </Text>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {/* The question in hand, large: it is what the walk is waiting for
              (addendum 27 §18). */}
          <Text style={[styles.title, { fontSize: 24, color: colour.goldBright }]}>{asking}</Text>
          {sitting.ask === 'kind' ? (
            <Text style={styles.muted}>{vocabulary.map((one) => one.name).join(' · ')} · or “just a note”</Text>
          ) : null}
          {sitting.ask === 'title' ? <Text style={styles.muted}>Or say “skip” for no title.</Text> : null}
          {open?.av && (sitting.ask === 'body' || sitting.ask === 'visual') && !(sitting.ask === 'body' ? open.text : open.visual) ? (
            <Text style={styles.muted}>Or say “skip” to leave it empty.</Text>
          ) : null}
          {sitting.ask === 'confirm' ? (
            <Text style={styles.muted}>Say “save”, “continue”, “read it back”, “start over” or “throw it away”.</Text>
          ) : null}

          {open ? (
            <View style={{ gap: 6, borderTopWidth: 1, borderColor: colour.border, paddingTop: 12 }}>
              <Text style={styles.label}>{open.key ? captureKeyName(open.key, formatNow()) : 'Note'}</Text>
              {/* An idea is a general note with no title to show (§20). */}
              {open.subjectName || sitting.ask === 'title' ? (
                <Text style={[styles.title, { fontSize: 20 }]}>{open.subjectName ?? (interim || '…')}</Text>
              ) : null}
              {open.av ? (
                // A segment, audio then visual (addendum 27 §20).
                <>
                  <Text style={styles.label}>Audio</Text>
                  <Text style={styles.text}>
                    {open.text}
                    {interim && sitting.ask === 'body' ? <Text style={{ color: colour.muted }}> {interim}</Text> : null}
                  </Text>
                  <Text style={styles.label}>Visual</Text>
                  <Text style={styles.text}>
                    {open.visual}
                    {interim && sitting.ask === 'visual' ? <Text style={{ color: colour.muted }}> {interim}</Text> : null}
                  </Text>
                </>
              ) : (
                <Text style={styles.text}>
                  {open.text}
                  {interim && sitting.ask !== 'title' ? <Text style={{ color: colour.muted }}> {interim}</Text> : null}
                </Text>
              )}
            </View>
          ) : interim ? (
            <Text style={[styles.text, { color: colour.muted }]}>{interim}</Text>
          ) : null}

          {sitting.filed.length > 0 ? (
            <Text style={styles.muted}>
              {sitting.filed.length} note{sitting.filed.length === 1 ? '' : 's'} saved so far
            </Text>
          ) : null}
          {status ? <Text style={styles.muted}>{status}</Text> : null}
        </ScrollView>

        <View style={{ padding: 20 }}>
          <Pressable style={[styles.button, { backgroundColor: colour.live }]} onPress={() => void toggleWalk()}>
            <Text style={[styles.buttonText, { color: '#fff' }]}>Stop the note</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  /**
   * The categories and their gear (§35). In portrait they sit under the note
   * box, on the line above *Save it*; **turned sideways they go to the
   * controls' side, above *Save it*** (from Ken, 15 November: *when you turn
   * it landscape, it ends up on the same side as the note box*), so the split
   * falls between the note and everything that acts on it.
   */
  const categoriesRow = (
    <>
        {/* **The categories under the note box, the gear at their right**
            (§35, from Ken: *the little cog icon will be right under the
            right-hand corner of the text screen under Enter, next to where
            the categories are*). They sit on the line above Save it, so a
            longer list builds up from there and the box above gives way. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5 }} accessibilityLabel="Kind of note">
            {categories.map((one) => (
              <Pressable
                key={one.key}
                onPress={() => setCategory(one.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: chosenKey === one.key }}
                style={[
                  styles.button,
                  styles.secondary,
                  { paddingVertical: 5, paddingHorizontal: 9 },
                  chosenKey === one.key ? { borderColor: colour.gold } : null,
                ]}
              >
                <Text
                  style={[
                    styles.buttonText,
                    styles.secondaryText,
                    { fontSize: 11, letterSpacing: 0.3 },
                    chosenKey === one.key ? { color: colour.goldBright } : null,
                  ]}
                >
                  {one.name}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => setEditingCategories(true)}
            accessibilityRole="button"
            accessibilityLabel="Make, hide or delete categories"
            hitSlop={10}
            style={[styles.button, styles.secondary, { paddingVertical: 3, paddingHorizontal: 8 }]}
          >
            <Text style={{ color: colour.gold, fontSize: 18, lineHeight: 22 }}>⚙</Text>
          </Pressable>
        </View>
    </>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <Pressable onPress={onProjects}>
          <Text style={{ color: colour.gold, fontSize: 15 }}>‹ Projects</Text>
        </Pressable>
        <Text style={styles.muted} numberOfLines={1}>
          {project.title}
        </Text>
        <Pressable onPress={onReview}>
          <Text style={{ color: colour.gold, fontSize: 15 }}>Review</Text>
        </Pressable>
      </View>

      {/* **Two halves** (addendum 27 §26, from Ken: *the screen will be
          divided into the upper half with the note… and the lower half, which
          is basically the controls… if you turn it sideways, one is on one half,
          one's on the other*): the note above and the controls below, side by
          side when the phone is turned. The note's box keeps its size and
          scrolls, so Save never goes off the screen. */}
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <View style={{ flex: 1, padding: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[styles.heading, { fontSize: 20, flex: 1 }]} numberOfLines={1}>
              {captureKeyName(chosenKey, format)}
              {collection && story ? ` · ${story.title}` : ''}
            </Text>
            <Pressable
              onPress={cancelNote}
              accessibilityRole="button"
              accessibilityLabel="Reset this note"
              hitSlop={8}
              style={[styles.button, styles.secondary, { paddingVertical: 6, paddingHorizontal: 12 }]}
            >
              <Text style={[styles.buttonText, styles.secondaryText, { fontSize: 13 }]}>↺ Reset</Text>
            </Pressable>
          </View>
          <TextInput
            ref={titleBox}
            key={titleKey}
            style={[styles.input, into === 'title' ? { borderColor: listening ? colour.live : colour.goldDeep } : null]}
            defaultValue={titleSeed}
            // **The keyboard comes only from its tab** (§26): until then the
            // box takes no focus at all, and a touch only chooses it.
            editable={typing}
            onPressIn={() => aim('title')}
            onFocus={() => aim('title')}
            onChangeText={(typed) => {
              typingOver();
              typedTitle(typed);
            }}
            inputAccessoryViewID={KEYS}
            placeholder={takesName ? 'Title — a name, like MARA' : 'Title'}
            placeholderTextColor={colour.muted}
            // Capitals for a name, as a script prints it; a title as said.
            autoCapitalize={takesName ? 'characters' : 'words'}
            autoCorrect={false}
          />
          {/* The note box, with Enter in its corner, takes what the categories
              under it leave (§35): more categories, a shorter box. */}
          <View style={{ flex: 1, minHeight: 96 }}>
            <TextInput
              ref={bodyBox}
              key={bodyKey}
              style={[
                styles.input,
                // Room under the words for the Enter button in the corner (§32),
                // and on the right for the scroll bar (§35).
                { flex: 1, textAlignVertical: 'top', paddingTop: 12, paddingBottom: 44, paddingRight: 18 },
                into === 'body' ? { borderColor: listening ? colour.live : colour.goldDeep } : null,
              ]}
              defaultValue={bodySeed}
              editable={typing}
              onPressIn={() => aim('body')}
              onFocus={() => aim('body')}
              inputAccessoryViewID={KEYS}
              onChangeText={(typed) => {
                typingOver();
                typedText(typed);
              }}
              placeholder="What just occurred to you?"
              placeholderTextColor={colour.muted}
              multiline
              scrollEnabled
              onLayout={(event) => {
                const box = event.nativeEvent.layout.height;
                setNoteScroll((now) => ({ ...now, box }));
              }}
              onContentSizeChange={(event) => {
                const content = event.nativeEvent.contentSize.height;
                setNoteScroll((now) => ({ ...now, content }));
              }}
              onScroll={(event) => {
                const top = event.nativeEvent.contentOffset.y;
                setNoteScroll((now) => ({ ...now, top }));
              }}
            />
            <NoteScrollBar {...noteScroll} />
            {/* Enter, in the note box's bottom corner (§32). */}
            <Pressable
              onPress={newLine}
              accessibilityRole="button"
              accessibilityLabel="Enter: start a new line in the note"
              hitSlop={8}
              style={[styles.button, styles.secondary, { position: 'absolute', right: 14, bottom: 8, paddingVertical: 6, paddingHorizontal: 12 }]}
            >
              <Text style={[styles.buttonText, styles.secondaryText, { fontSize: 13 }]}>↵ Enter</Text>
            </Pressable>
          </View>
        {undone ? (
          <Pressable
            style={[styles.button, styles.secondary]}
            onPress={() => {
              setText(undone);
              setUndone(null);
            }}
          >
            <Text style={[styles.buttonText, styles.secondaryText]}>Put the old wording back</Text>
          </Pressable>
        ) : null}
          {wide ? null : categoriesRow}
        </View>

        <ScrollView
          style={{ flex: 1, borderColor: colour.border, ...(wide ? { borderLeftWidth: 1 } : { borderTopWidth: 1 }) }}
          // Room at the foot for the keyboard's tab in the corner (§28).
          contentContainerStyle={[styles.body, { paddingBottom: 56 }]}
          keyboardShouldPersistTaps="handled"
        >
          {wide ? categoriesRow : null}
          {onSubscribe ? (
            <Pressable onPress={onSubscribe} style={styles.row}>
              <Text style={[styles.muted, { flex: 1 }]}>
                Notes are being kept on this phone and not sent. Subscribe and they all go at once.
              </Text>
            </Pressable>
          ) : null}
        <Pressable
          style={[
            styles.button,
            saving === 'saving' ? { opacity: 0.6 } : null,
            saving === 'sent' ? { backgroundColor: colour.sent, borderColor: colour.sent } : null,
            saving === 'waiting' || saving === 'failed' ? { backgroundColor: colour.red, borderColor: colour.red } : null,
          ]}
          onPress={() => void save()}
          disabled={saving === 'saving'}
          accessibilityState={{ busy: saving === 'saving' }}
        >
          <Text
            style={[
              styles.buttonText,
              saving === 'sent' || saving === 'waiting' || saving === 'failed' ? { color: '#fff' } : null,
            ]}
          >
            {saving === 'saving'
              ? 'Saving…'
              : saving === 'sent'
                ? '✓ Saved and sent'
                : saving === 'waiting'
                  ? 'Saved on this phone — not sent'
                  : saving === 'failed'
                    ? 'Not saved'
                    : 'Save it'}
          </Text>
        </Pressable>
        {/* Why, right under the button rather than at the foot of the screen. */}
        {status && saving !== 'idle' ? <Text style={styles.muted}>{status}</Text> : null}
        {waiting.count > 0 ? (
          <Text style={styles.muted}>
            {waiting.count} note{waiting.count === 1 ? '' : 's'} waiting on this phone
            {waiting.why ? ` — last try: ${waiting.why}` : ''}
          </Text>
        ) : null}
        {hearable !== false ? (
          // Where Dictate writes, chosen without the keyboard (§22).
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.label}>Dictate into</Text>
            {(['title', 'body'] as const).map((box) => (
              <Pressable
                key={box}
                onPress={() => aim(box)}
                accessibilityRole="button"
                accessibilityState={{ selected: into === box }}
                style={[styles.button, styles.secondary, { paddingVertical: 7, paddingHorizontal: 14 }, into === box ? { borderColor: colour.gold } : null]}
              >
                <Text style={[styles.buttonText, styles.secondaryText, { fontSize: 13 }, into === box ? { color: colour.goldBright } : null]}>
                  {box === 'title' ? 'Title' : 'Note'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {/* **Absent rather than greyed** where the phone cannot hear for
              itself: a disabled Dictate is a control that can only refuse
              (addendum 09 §8a). */}
          {hearable !== false ? (
            <Pressable
              style={[
                styles.button,
                styles.secondary,
                { flex: 1 },
                listening ? { borderColor: colour.live } : null,
              ]}
              onPress={() => void toggleDictation()}
              accessibilityRole="button"
              accessibilityState={{ selected: listening }}
            >
              <Text
                style={[
                  styles.buttonText,
                  styles.secondaryText,
                  listening ? { color: colour.live } : null,
                ]}
              >
                {listening ? '● Listening' : '🎙 Dictate'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            style={[styles.button, styles.secondary, { flex: 1 }]}
            onPress={() => void readBack()}
          >
            <Text style={[styles.buttonText, styles.secondaryText]}>Read it back</Text>
          </Pressable>
          {hearable !== false ? (
            <Pressable
              style={[styles.button, styles.secondary, { paddingHorizontal: 14 }, wake ? { borderColor: colour.live } : null]}
              onPress={() => void toggleWake()}
              accessibilityRole="switch"
              accessibilityLabel="Listen for the word dictate"
              accessibilityState={{ checked: wake }}
            >
              <Text style={[styles.buttonText, styles.secondaryText, wake ? { color: colour.live } : null]}>🎤</Text>
            </Pressable>
          ) : null}
        </View>
        {wake ? (
          <Text style={styles.muted}>
            Listening for your voice: say “dictate” to start, “stop dictating” to stop, “save it” or “read it back”. Tap 🎤 to turn it off.
          </Text>
        ) : null}


          {collection ? <StoryPicker projectId={project.id} storyId={story?.id ?? null} onChoose={chooseStory} /> : null}

          {heard ? <Text style={styles.muted}>Heard: {heard}</Text> : null}
          {status ? <Text style={styles.muted}>{status}</Text> : null}
        </ScrollView>
      </View>

      <CategoryEditor
        visible={editingCategories}
        format={format}
        choices={choices}
        onChange={(next) => {
          changeChoices(next);
          // A category taken off the list cannot stay chosen.
          if (!categoryChoices(format, next).some((one) => one.key === category)) setCategory(categoryChoices(format, next)[0]?.key ?? 'idea');
        }}
        onClose={() => setEditingCategories(false)}
      />

      {/* **The keyboard is the writer's to call** (§22), and its tab is a
          small one in the corner (§28, from Ken: *a small tab in the right or
          left corner that says keyboard, so it doesn't run across the entire
          bottom, that it's just like a folder tab*). Down, the tab brings it up
          on the box Dictate writes into; up, the same tab on it puts it away —
          on the iPhone fixed to the keyboard, elsewhere at the foot. */}
      {!keyboardUp ? (
        <Pressable style={styles.keyTab} onPress={showKeyboard} accessibilityRole="button" accessibilityLabel="Show the keyboard">
          <Text style={styles.keyTabText}>⌨ Keyboard</Text>
        </Pressable>
      ) : Platform.OS !== 'ios' ? (
        <Pressable style={styles.keyTab} onPress={hideKeyboard} accessibilityRole="button" accessibilityLabel="Hide the keyboard">
          <Text style={styles.keyTabText}>⌄ Hide</Text>
        </Pressable>
      ) : null}
      {Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={KEYS} backgroundColor="transparent">
          <View style={{ alignItems: 'flex-end' }}>
            <Pressable style={styles.keyTabOn} onPress={hideKeyboard} accessibilityRole="button" accessibilityLabel="Hide the keyboard">
              <Text style={styles.keyTabText}>⌄ Hide</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}
    </View>
  );
}

/**
 * The note box's scroll bar (§35): a thumb the length of what shows, at where
 * it shows, while there is more than fits. Drawn rather than the phone's own,
 * which only appears while the text moves.
 */
function NoteScrollBar({ box, content, top }: { box: number; content: number; top: number }) {
  if (box <= 0 || content <= box + 1) return null;
  const track = box - 16;
  const thumb = Math.max(28, (box / content) * track);
  const travel = Math.max(0, Math.min(1, top / (content - box)));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: 4, top: 8, width: 4, height: track, backgroundColor: colour.raised2, borderRadius: 2 }}>
      <View style={{ position: 'absolute', top: travel * (track - thumb), width: 4, height: thumb, backgroundColor: colour.goldDeep, borderRadius: 2 }} />
    </View>
  );
}

/** The bar on the iPhone's keyboard that puts it away (§22). */
const KEYS = 'capture-keys';
