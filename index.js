// Well, Actually (по-русски — Душнила): главы, рукопись и проверка истории
// на нестыковки для SillyTavern.
//
// Язык интерфейса берётся из настроек SillyTavern (User Settings → UI Language):
// русский — для любого ru-*, для всех остальных языков — английский.
//
// Как это устроено:
//   1. Главы: вы размечаете историю, метка главы хранится в первом сообщении главы.
//   2. Канон главы: модель пишет краткое содержание и список фактов главы.
//   3. Проверка: новое сообщение сверяется с каноном прошлых глав, свежим текстом
//      и карточкой персонажа; найденные нестыковки показываются под сообщением.

const MODULE = 'dushnila';

const defaultSettings = {
    look: 'auto',             // 'auto' | 'cherry' | 'zine' | 'haunted' | 'holy' | 'native'
    checkMode: 'manual',      // 'off' | 'manual' (по кнопке) | 'auto' (после каждого ответа)
    noteStyle: 'float',       // 'float' (летающая иконка) | 'inline' (под сообщением)
    fabPos: null,             // где стоит иконка: { x, y } — доли ширины/высоты окна
    fabSize: 46,              // размер иконки, px
    fabOpacity: 100,          // прозрачность иконки в покое, %
    profileId: '',            // '' — текущее подключение, иначе id профиля Connection Manager
    strictness: 'normal',     // 'gentle' | 'normal' | 'pedantic'
    topics: {                 // что проверять
        appearance: true, identity: true, relationships: true, places: true,
        items: true, timeline: true, world: true, knowledge: true,
    },
    useCard: true,            // давать проверке карточку персонажа
    usePersona: false,        // и описание персоны пользователя
    minWords: 0,              // авто-режим: пропускать ответы короче N слов
    checkLength: 600,         // длина ответа проверки, токенов
    exportFormat: 'md',       // 'md' | 'txt'
    splitScope: 'rest',       // ИИ-главы: 'rest' — после последней главы | 'all' — заново всю историю
    splitLength: 'balanced',  // 'short' | 'balanced' | 'long'
    scanScope: 'all',         // проверка всей истории: 'all' | 'last' (последняя глава)
    studioTab: 'chapters',    // открытая вкладка большого окна
    autoCanon: true,          // составлять канон главы, когда начинается следующая
    exportUserMessages: true, // включать в рукопись сообщения пользователя
    exportNames: false,       // подписывать реплики именами
    exportHidden: false,      // включать скрытые/системные сообщения
};

// Контекст берём каждый раз заново: при смене чата SillyTavern подменяет объекты.
const ctx = () => SillyTavern.getContext();

const SETTINGS_VERSION = 2;

// ─── Язык ────────────────────────────────────────────────────────────────
// SillyTavern перезагружает страницу при смене языка, поэтому язык
// достаточно узнать один раз, при запуске.

function detectLang() {
    let locale = '';
    try { locale = ctx().getCurrentLocale?.() ?? ''; } catch { /* старые версии */ }
    locale ||= localStorage.getItem('language') || navigator.language || 'en';
    return String(locale).toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

const LANG = detectLang();
const NUMBER_LOCALE = LANG === 'ru' ? 'ru-RU' : 'en-US';
const formatNumber = n => n.toLocaleString(NUMBER_LOCALE);

// «1 слово», «3 слова», «5 слов»
function ruPlural(n, one, few, many) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
}
const enPlural = (n, one, many) => (n === 1 ? one : many);

const STRINGS = {
    ru: {
        name: 'Душнила',
        noteHead: 'Вообще-то…',
        chapterWord: 'Глава',
        chapterN: n => `Глава ${n}`,
        chapterHeading: (n, title) => `Глава ${n}. ${title}`,
        askNewChapter: 'С этого сообщения начинается глава. Как её назовём?',
        askRename: 'Новое название главы:',
        confirmRemove: title => `Убрать главу «${title}» вместе с её каноном? Сами сообщения останутся.`,
        notLoaded: 'Это сообщение ещё не загружено — пролистайте чат вверх или нажмите «Show more messages».',
        canonStarted: title => `Душнила конспектирует главу «${title}»…`,
        canonReady: title => `Канон главы «${title}» готов`,
        canonFailed: error => `Не получилось составить канон: ${error}`,
        emptyAnswer: 'модель вернула пустой ответ',
        editorKicker: 'Канон главы',
        editorSummary: 'Краткое содержание',
        editorFacts: 'Факты — по одному в строке, Душнила сверяется с ними',
        save: 'Сохранить',
        cancel: 'Отмена',
        issuesFound: n => `Душнила нашла нестыковки: ${n}`,
        checkFailed: error => `Не получилось проверить: ${error}`,
        reading: 'Душнила вчитывается в канон…',
        readingShort: 'Душнила вчитывается…',
        okLine: 'сверено с каноном · нестыковок нет',
        issues: n => `${n} ${ruPlural(n, 'нестыковка', 'нестыковки', 'нестыковок')}`,
        recheck: 'Перепроверить',
        dismiss: 'Скрыть',
        close: 'Закрыть',
        rename: 'Переименовать',
        removeChapter: 'Убрать главу',
        tocEmpty: icon => `Глав пока нет. Откройте меню сообщения (⋯) и нажмите ${icon}, чтобы начать первую.`,
        canonBusy: 'Составляется канон…',
        openCanon: 'Открыть канон',
        rebuildCanon: 'Составить канон заново',
        buildCanon: 'Составить канон',
        goToChapter: 'Перейти к главе',
        goToMessage: 'Перейти к сообщению',
        total: n => `всего · ${formatNumber(n)} ${ruPlural(n, 'слово', 'слова', 'слов')}`,
        lookNative: 'как в теме',
        lookNow: name => `сейчас: ${name}`,
        fabNotes: n => `Душнила: нестыковки в ${n} ${ruPlural(n, 'сообщении', 'сообщениях', 'сообщениях')}`,
        fabClean: 'Душнила: нестыковок нет',
        where: roman => `глава ${roman} · `,
        floatEmpty: 'Нестыковок нет — канон в безопасности.',
        panelLabel: 'Заметки Душнилы',
        manuscript: 'Рукопись',
        chatEmpty: 'Чат пуст — экспортировать нечего.',
        manuscriptSaved: 'Рукопись сохранена',
        markButton: 'Начать главу здесь',
        checkButton: 'Душнила, проверь!',
        studio: {
            open: 'Открыть окно Душнилы',
            stats: (chapters, words, issues) => `${chapters} ${ruPlural(chapters, 'глава', 'главы', 'глав')} · ${formatNumber(words)} ${ruPlural(words, 'слово', 'слова', 'слов')} · ${issues}`,
            noChat: 'чат не открыт',
            actCheck: 'Проверить последний ответ',
            actChapter: 'Глава с последнего сообщения',
            actExport: 'Скачать рукопись',
            tabChapters: 'Главы',
            tabNotes: 'Заметки',
            tabChecker: 'Проверка',
            tabManuscript: 'Рукопись',
            tabLook: 'Вид',
            noCanon: 'Канона пока нет.',
            buildMissing: 'Составить недостающие каноны',
            nothingMissing: 'У всех законченных глав уже есть канон.',
            dismissAll: 'Скрыть все заметки',
            strictness: 'Строгость',
            gentle: 'Мягко — только явные ляпы',
            normal: 'Обычно — чёткие противоречия',
            pedantic: 'Душно — даже мелкие детали',
            topics: 'Что проверять',
            topic: {
                appearance: 'Внешность', identity: 'Имена и возраст', relationships: 'Отношения',
                places: 'Места и дорога', items: 'Вещи и раны', timeline: 'Даты и хронология',
                world: 'Законы мира', knowledge: 'Кто что знает',
            },
            sources: 'Что Душнила читает',
            useCard: 'Карточку персонажа',
            usePersona: 'Описание моей персоны',
            sourcesHint: 'Канон прошлых глав и текст текущей главы она читает всегда.',
            world: 'Заметки о мире этой истории',
            worldHint: 'Правила мира и всё, что Душнила должна считать правдой. Хранятся в этом чате: у каждой истории свои.',
            worldPlaceholder: 'Например: магия заживляет раны за ночь; у эльфов нет фамилий; на дворе 1312 год.',
            worldNoChat: 'Откройте чат, чтобы написать заметки о мире.',
            fine: 'Тонкая настройка',
            minWords: 'Авто-режим: пропускать ответы короче, слов',
            checkLength: 'Длина ответа проверки, токенов',
            format: 'Формат',
            formatMd: 'Markdown (.md)',
            formatTxt: 'Обычный текст (.txt)',
            copy: 'Скопировать текст',
            copied: 'Рукопись скопирована',
            scanButton: 'Проверить всю историю',
            scanStop: (part, total) => `Остановить (${part}/${total})`,
            scanAll: 'Все главы и сообщения',
            scanLast: 'Только последнюю главу',
            scanHint: 'Сообщения проверяются пачками, глава за главой: запросов намного меньше, чем по одному. Найденное появится здесь, в заметках.',
            scanConfirm: (n, last) => `Душнила вычитает ${last ? 'последнюю главу' : 'историю целиком'}: ${n} ${ruPlural(n, 'запрос', 'запроса', 'запросов')} к модели. Начинаем?`,
            scanProgress: (part, total) => `Душнила вычитывает историю: часть ${part} из ${total}…`,
            scanFound: (issues, messages) => `Вообще-то… ${issues} в ${messages} ${ruPlural(messages, 'сообщении', 'сообщениях', 'сообщениях')}`,
            scanClean: 'Нестыковок не нашлось — канон в безопасности.',
            scanStopped: 'Проверка остановлена. Что успели найти — в заметках.',
            scanFailed: error => `Не получилось проверить историю: ${error}`,
            split: 'Главы с помощью ИИ',
            splitHint: 'Модель прочитает историю и предложит, где начинаются главы и как их назвать. Ничего не изменится, пока вы не подтвердите.',
            splitRest: 'Только то, что после последней главы',
            splitAll: 'Всю историю заново (текущие главы заменятся)',
            splitShort: 'Главы покороче',
            splitBalanced: 'Главы средней длины',
            splitLong: 'Главы подлиннее',
            splitButton: 'Предложить главы',
            splitReading: part => `Душнила читает историю${part > 1 ? ` (часть ${part})` : ''}…`,
            splitNothing: 'После последней главы пока нечего делить.',
            splitNone: 'Модель не предложила новых глав.',
            splitKicker: 'Главы от ИИ',
            splitReviewTitle: n => `${n} ${ruPlural(n, 'глава', 'главы', 'глав')}`,
            splitReplaceWarn: 'Текущие главы и их канон будут заменены.',
            splitAddAfter: title => `Новые главы добавятся после главы «${title}».`,
            splitBuildCanons: 'Сразу составить канон законченных глав (по запросу на главу)',
            splitApply: 'Создать главы',
            splitDone: n => `Глав создано: ${n}`,
            splitFailed: error => `Не получилось разбить на главы: ${error}`,
            msStats: (chapters, words, minutes) => `${chapters} ${ruPlural(chapters, 'глава', 'главы', 'глав')} · ${formatNumber(words)} ${ruPlural(words, 'слово', 'слова', 'слов')} · ≈ ${minutes} мин чтения`,
        },
        nothingToCheck: 'Пока нечего проверять.',
        fixTitle: 'Исправить сообщение с ИИ',
        fixing: 'Душнила правит сообщение…',
        fixKicker: 'Исправление',
        fixLabel: 'Исправленный текст — можно поправить перед заменой',
        fixOriginal: 'Как было',
        fixReplace: 'Заменить сообщение',
        fixApplied: 'Сообщение исправлено',
        fixFailed: error => `Не получилось исправить: ${error}`,
        fixStale: 'Сообщение изменилось, пока модель думала — исправление не применено.',
        remindTitle: 'Напомнить модели в следующем ответе (скрытый OOC)',
        remindQueued: 'В следующем ответе модель получит скрытое OOC-напоминание.',
        reminderPending: n => `Скрытое напоминание для следующего ответа: ${n} ${ruPlural(n, 'факт', 'факта', 'фактов')}`,
        reminderCancel: 'Отменить напоминание',
        noNotes: 'Нестыковок нет — канон в безопасности.',
        profileMissing: 'Профиль подключения не найден — выбери другой в настройках Душнилы.',
        settings: {
            contents: 'Оглавление',
            autoCanon: 'Составлять канон главы, когда начинается следующая',
            check: 'Проверка на нестыковки',
            modeOff: 'Выключена',
            modeManual: 'По кнопке в меню сообщения',
            modeAuto: 'Автоматически после каждого ответа',
            checkHint: 'Каждая проверка — отдельный запрос к модели.',
            noteFloat: 'Заметки — в летающей иконке',
            noteInline: 'Заметки — под сообщением',
            manuscript: 'Рукопись',
            exportUserMessages: 'Включать мои сообщения',
            exportNames: 'Подписывать реплики именами',
            exportHidden: 'Включать скрытые сообщения',
            download: 'Скачать рукопись',
            look: 'Оформление',
            lookAuto: 'Авто — под включённую тему',
            lookNative: 'Как в теме SillyTavern',
            connection: 'Подключение',
            currentConnection: 'Текущее подключение (как у чата)',
            profiles: 'Профили подключения',
            connectionHint: 'Можно отдать проверки другой модели, например быстрой и дешёвой. Профили создаются в Connection Manager (вкладка с вилкой).',
            noConnectionManager: 'Connection Manager выключен — доступно только текущее подключение.',
            icon: 'Летающая иконка',
            fabSize: 'Размер',
            fabOpacity: 'Прозрачность в покое',
            fabReset: 'Вернуть иконку на место',
            more: 'Больше настроек — в окне Душнилы (волшебная палочка)',
        },
    },
    en: {
        name: 'Well, Actually',
        noteHead: 'Well, actually…',
        chapterWord: 'Chapter',
        chapterN: n => `Chapter ${n}`,
        chapterHeading: (n, title) => `Chapter ${n}. ${title}`,
        askNewChapter: 'A new chapter starts with this message. What shall we call it?',
        askRename: 'New chapter title:',
        confirmRemove: title => `Remove the chapter “${title}” along with its canon? The messages themselves will stay.`,
        notLoaded: 'This message isn’t loaded yet — scroll the chat up or press “Show more messages”.',
        canonStarted: title => `Taking notes on “${title}”…`,
        canonReady: title => `Canon for “${title}” is ready`,
        canonFailed: error => `Couldn’t build the canon: ${error}`,
        emptyAnswer: 'the model returned an empty answer',
        editorKicker: 'Chapter canon',
        editorSummary: 'Summary',
        editorFacts: 'Facts — one per line; new messages are checked against them',
        save: 'Save',
        cancel: 'Cancel',
        issuesFound: n => `Well, actually… ${n} continuity ${enPlural(n, 'issue', 'issues')}`,
        checkFailed: error => `Couldn’t run the check: ${error}`,
        reading: 'Checking against the canon…',
        readingShort: 'Checking…',
        okLine: 'checked against the canon · no issues',
        issues: n => `${n} ${enPlural(n, 'issue', 'issues')}`,
        recheck: 'Check again',
        dismiss: 'Dismiss',
        close: 'Close',
        rename: 'Rename',
        removeChapter: 'Remove chapter',
        tocEmpty: icon => `No chapters yet. Open a message’s menu (⋯) and press ${icon} to start the first one.`,
        canonBusy: 'Building the canon…',
        openCanon: 'Open canon',
        rebuildCanon: 'Rebuild canon',
        buildCanon: 'Build canon',
        goToChapter: 'Go to chapter',
        goToMessage: 'Go to message',
        total: n => `total · ${formatNumber(n)} ${enPlural(n, 'word', 'words')}`,
        lookNative: 'your theme',
        lookNow: name => `now: ${name}`,
        fabNotes: n => `Well, Actually: issues in ${n} ${enPlural(n, 'message', 'messages')}`,
        fabClean: 'Well, Actually: no issues',
        where: roman => `ch. ${roman} · `,
        floatEmpty: 'No issues — the canon is safe.',
        panelLabel: 'Well, Actually notes',
        manuscript: 'Manuscript',
        chatEmpty: 'The chat is empty — nothing to export.',
        manuscriptSaved: 'Manuscript saved',
        markButton: 'Start a chapter here',
        checkButton: 'Well, actually? Check this message',
        studio: {
            open: 'Open the Well, Actually window',
            stats: (chapters, words, issues) => `${chapters} ${enPlural(chapters, 'chapter', 'chapters')} · ${formatNumber(words)} ${enPlural(words, 'word', 'words')} · ${issues}`,
            noChat: 'no chat open',
            actCheck: 'Check the last reply',
            actChapter: 'Chapter at the last message',
            actExport: 'Download manuscript',
            tabChapters: 'Chapters',
            tabNotes: 'Notes',
            tabChecker: 'Checker',
            tabManuscript: 'Manuscript',
            tabLook: 'Look',
            noCanon: 'No canon yet.',
            buildMissing: 'Build missing canons',
            nothingMissing: 'Every finished chapter already has a canon.',
            dismissAll: 'Dismiss all notes',
            strictness: 'Strictness',
            gentle: 'Gentle — only glaring slips',
            normal: 'Normal — clear contradictions',
            pedantic: 'Pedantic — even small details',
            topics: 'What to look for',
            topic: {
                appearance: 'Appearance', identity: 'Names & ages', relationships: 'Relationships',
                places: 'Places & travel', items: 'Items & injuries', timeline: 'Dates & timeline',
                world: 'World rules', knowledge: 'Who knows what',
            },
            sources: 'What the checker reads',
            useCard: 'Character card',
            usePersona: 'My persona description',
            sourcesHint: 'The canon of earlier chapters and the current chapter’s text are always included.',
            world: 'World notes for this story',
            worldHint: 'Rules of your world and anything the checker should treat as true. Saved in this chat, so every story has its own.',
            worldPlaceholder: 'E.g.: magic heals wounds overnight; elves have no surnames; the year is 1312.',
            worldNoChat: 'Open a chat to write world notes.',
            fine: 'Fine-tuning',
            minWords: 'Auto mode: skip replies shorter than, words',
            checkLength: 'Check answer length, tokens',
            format: 'Format',
            formatMd: 'Markdown (.md)',
            formatTxt: 'Plain text (.txt)',
            copy: 'Copy text',
            copied: 'Manuscript copied',
            scanButton: 'Check the whole story',
            scanStop: (part, total) => `Stop (${part}/${total})`,
            scanAll: 'All chapters and messages',
            scanLast: 'Only the last chapter',
            scanHint: 'Messages are checked in batches, chapter by chapter, which takes far fewer requests than one by one. Findings show up here, in the notes.',
            scanConfirm: (n, last) => `This reads ${last ? 'the last chapter' : 'the whole story'}: ${n} ${enPlural(n, 'request', 'requests')} to the model. Start?`,
            scanProgress: (part, total) => `Reading the whole story: part ${part} of ${total}…`,
            scanFound: (issues, messages) => `Well, actually… ${issues} in ${messages} ${enPlural(messages, 'message', 'messages')}`,
            scanClean: 'No issues found — the canon is safe.',
            scanStopped: 'Check stopped. Whatever was found is in the notes.',
            scanFailed: error => `Couldn’t check the story: ${error}`,
            split: 'AI chapters',
            splitHint: 'The model reads the story and suggests where chapters begin and what to call them. Nothing changes until you confirm.',
            splitRest: 'Only the part after the last chapter',
            splitAll: 'The whole story again (replaces current chapters)',
            splitShort: 'Shorter chapters',
            splitBalanced: 'Medium chapters',
            splitLong: 'Longer chapters',
            splitButton: 'Suggest chapters',
            splitReading: part => `Reading the story${part > 1 ? ` (part ${part})` : ''}…`,
            splitNothing: 'Nothing to split after the last chapter yet.',
            splitNone: 'The model didn’t suggest any new chapters.',
            splitKicker: 'AI chapters',
            splitReviewTitle: n => `${n} ${enPlural(n, 'chapter', 'chapters')}`,
            splitReplaceWarn: 'Current chapters and their canon will be replaced.',
            splitAddAfter: title => `New chapters will be added after “${title}”.`,
            splitBuildCanons: 'Build canons for finished chapters right away (one request each)',
            splitApply: 'Create chapters',
            splitDone: n => `Chapters created: ${n}`,
            splitFailed: error => `Couldn’t split into chapters: ${error}`,
            msStats: (chapters, words, minutes) => `${chapters} ${enPlural(chapters, 'chapter', 'chapters')} · ${formatNumber(words)} ${enPlural(words, 'word', 'words')} · ~${minutes} min read`,
        },
        nothingToCheck: 'Nothing to check yet.',
        fixTitle: 'Fix the message with AI',
        fixing: 'Fixing the message…',
        fixKicker: 'Fix',
        fixLabel: 'Corrected text — you can edit it before replacing',
        fixOriginal: 'Original',
        fixReplace: 'Replace message',
        fixApplied: 'Message fixed',
        fixFailed: error => `Couldn’t fix it: ${error}`,
        fixStale: 'The message changed while the model was working — the fix was not applied.',
        remindTitle: 'Remind the model in the next reply (hidden OOC)',
        remindQueued: 'The next reply will get a hidden OOC reminder.',
        reminderPending: n => `Hidden reminder for the next reply: ${n} ${enPlural(n, 'fact', 'facts')}`,
        reminderCancel: 'Cancel reminder',
        noNotes: 'No issues — the canon is safe.',
        profileMissing: 'Connection profile not found — pick another one in the Well, Actually settings.',
        settings: {
            contents: 'Contents',
            autoCanon: 'Build a chapter’s canon when the next chapter begins',
            check: 'Continuity check',
            modeOff: 'Off',
            modeManual: 'With a button in the message menu',
            modeAuto: 'Automatically after every reply',
            checkHint: 'Every check is a separate request to the model.',
            noteFloat: 'Notes in a floating icon',
            noteInline: 'Notes under the message',
            manuscript: 'Manuscript',
            exportUserMessages: 'Include my messages',
            exportNames: 'Prefix lines with names',
            exportHidden: 'Include hidden messages',
            download: 'Download manuscript',
            look: 'Look',
            lookAuto: 'Auto — match the current theme',
            lookNative: 'Your SillyTavern theme',
            connection: 'Connection',
            currentConnection: 'Current connection (same as chat)',
            profiles: 'Connection profiles',
            connectionHint: 'Checks can go to a different model, e.g. a fast and cheap one. Profiles are made in Connection Manager (the plug tab).',
            noConnectionManager: 'Connection Manager is disabled — only the current connection is available.',
            icon: 'Floating icon',
            fabSize: 'Size',
            fabOpacity: 'Opacity when idle',
            fabReset: 'Put the icon back in its corner',
            more: 'More options live in the Well, Actually window (magic wand)',
        },
    },
};

const T = STRINGS[LANG];
const LOG = '[Well, Actually]';

function getSettings() {
    const all = ctx().extensionSettings;
    all[MODULE] = Object.assign({}, defaultSettings, all[MODULE]);
    const settings = all[MODULE];
    settings.topics = Object.assign({}, defaultSettings.topics, settings.topics);
    // v2: появились образы; раньше по умолчанию был cherry, теперь — «Авто»
    if ((settings.version ?? 1) < SETTINGS_VERSION) {
        settings.look = 'auto';
        settings.version = SETTINGS_VERSION;
    }
    return settings;
}

// ─── Мелкие помощники ────────────────────────────────────────────────────

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function countWords(text) {
    const words = String(text ?? '').trim().split(/\s+/);
    return words[0] ? words.length : 0;
}

// Римские цифры для номеров глав: 4 → IV
function toRoman(n) {
    const table = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
        [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let result = '';
    for (const [value, letters] of table) {
        while (n >= value) { result += letters; n -= value; }
    }
    return result;
}

// Иконка из style.css: icon('glasses') → <span class="dn-ico dn-ico-glasses">
const icon = name => `<span class="dn-ico dn-ico-${name}" aria-hidden="true"></span>`;

// Кнопка-иконка внутри наших блоков
const actionButton = (name, cls, title) =>
    `<span class="dn-act ${cls}" role="button" tabindex="0" title="${title}">${icon(name)}</span>`;

// Сколько символов текста можно отдать модели. maxContext — в токенах,
// на токен приходится 2–4 символа, берём с запасом под сам ответ.
function charBudget() {
    return Math.max(6000, Math.floor((ctx().maxContext || 8192) * 2));
}

function cutStart(text, maxChars) {
    return text.length > maxChars ? '…' + text.slice(-maxChars) : text;
}

// Текст сообщений [from, to) в виде «Имя: реплика».
function messagesText(from, to) {
    const chat = ctx().chat;
    const parts = [];
    for (let i = from; i < to; i++) {
        const m = chat[i];
        const text = String(m?.mes ?? '').trim();
        if (!m || m.is_system || !text) continue;
        parts.push(`${m.name}: ${text}`);
    }
    return parts.join('\n\n');
}

// Модели любят **выделять** слова. Показываем это как текст с выделением,
// а не со звёздочками. Сначала экранируем, потом размечаем.
function inlineMarkdown(text) {
    return escapeHtml(text)
        .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '<b>$1</b>')
        .replace(/__(\S(?:.*?\S)?)__/g, '<b>$1</b>')
        .replace(/(^|[^\w*])\*(\S(?:.*?\S)?)\*(?![\w*])/g, '$1<i>$2</i>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
}

// Подробности ошибки: Connection Manager прячет настоящую причину в cause.
function errorText(error) {
    const message = error?.message ?? String(error);
    const cause = error?.cause?.message ?? error?.cause?.error?.message;
    return cause && cause !== message ? `${message}: ${cause}` : message;
}

// ─── Подключение ─────────────────────────────────────────────────────────
// Через текущее подключение чата или через профиль Connection Manager.

const connectionManager = () => {
    const { ConnectionManagerRequestService, extensionSettings } = ctx();
    if (!ConnectionManagerRequestService) return null;
    if (extensionSettings.disabledExtensions?.includes('connection-manager')) return null;
    return ConnectionManagerRequestService;
};

function availableProfiles() {
    try { return connectionManager()?.getSupportedProfiles() ?? []; } catch { return []; }
}

async function askModel(systemPrompt, prompt, responseLength) {
    const profileId = getSettings().profileId;
    if (!profileId) return ctx().generateRaw({ systemPrompt, prompt, responseLength });

    const service = connectionManager();
    if (!service || !availableProfiles().some(p => p.id === profileId)) throw new Error(T.profileMissing);
    const result = await service.sendRequest(profileId, [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
    ], responseLength, { stream: false, extractData: true, includePreset: true, includeInstruct: true });
    return typeof result === 'string' ? result : result?.content ?? '';
}

// ─── Главы ───────────────────────────────────────────────────────────────
// Метка: chat[i].extra.dushnila = { title, canon?: { summary, facts } }.
// Так она сохраняется вместе с чатом и «едет» вместе с сообщением.

function getChapters() {
    const chat = ctx().chat ?? [];
    const chapters = [];
    chat.forEach((message, index) => {
        const mark = message?.extra?.dushnila;
        if (mark) chapters.push({ index, title: mark.title, canon: mark.canon });
    });
    chapters.forEach((chapter, n) => {
        chapter.number = n + 1;
        chapter.end = chapters[n + 1]?.index ?? chat.length; // не включительно
        chapter.words = 0;
        for (let i = chapter.index; i < chapter.end; i++) {
            if (!chat[i].is_system) chapter.words += countWords(chat[i].mes);
        }
    });
    return chapters;
}

async function markChapter(index) {
    const { chat, callGenericPopup, POPUP_TYPE, saveChat } = ctx();
    const message = chat[index];
    if (!message) return;

    const chapters = getChapters();
    const existing = message.extra?.dushnila;
    const number = existing
        ? chapters.find(c => c.index === index).number
        : chapters.filter(c => c.index < index).length + 1;

    const title = await callGenericPopup(
        existing ? T.askRename : T.askNewChapter,
        POPUP_TYPE.INPUT,
        existing?.title ?? T.chapterN(number),
    );
    if (typeof title !== 'string' || !title.trim()) return; // отмена

    message.extra ??= {};
    message.extra.dushnila = { ...existing, title: title.trim() };
    await saveChat();
    refresh();

    // Новая глава закрывает предыдущую — самое время составить её канон.
    const previous = chapters.filter(c => c.index < index).pop();
    if (!existing && previous && !previous.canon && getSettings().autoCanon) {
        buildCanon(previous.index);
    }
}

async function removeChapter(index) {
    const { chat, callGenericPopup, POPUP_TYPE, saveChat } = ctx();
    const mark = chat[index]?.extra?.dushnila;
    if (!mark) return;

    const ok = await callGenericPopup(
        T.confirmRemove(escapeHtml(mark.title)),
        POPUP_TYPE.CONFIRM,
    );
    if (!ok) return;

    delete chat[index].extra.dushnila;
    await saveChat();
    refresh();
}

function jumpTo(index) {
    const el = document.querySelector(`#chat .mes[mesid="${index}"]`);
    if (!el) {
        toastr.info(T.notLoaded);
        return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('dushnila-flash');
    setTimeout(() => el.classList.remove('dushnila-flash'), 1500);
}

// ─── Главы с помощью ИИ ──────────────────────────────────────────────────
// Модель читает историю (длинные сообщения — в сокращении) и предлагает,
// где начинаются главы. Длинную историю читаем частями.

const SPLIT_SYSTEM = 'You are an experienced fiction editor who divides stories into chapters.';

const SPLIT_PROMPT = `Below is a story as numbered messages; long messages are shortened with "…". Split it into chapters by plot and meaning.
For each chapter give the number of the message where it starts and a short, evocative title in the same language as the story (no "Chapter N", no quotes).
Answer only with lines in this format and nothing else:
#<message number> | <title>`;

const SPLIT_LENGTH_PROMPT = {
    short: 'Prefer shorter chapters: start a new one at every clear change of scene.',
    balanced: 'Aim for chapters of a comfortable length: start a new one when the scene, time, place or story arc clearly changes.',
    long: 'Prefer long chapters: start a new one only at major turns of the story.',
};

function excerpt(text, max = 600) {
    const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
    return flat.length <= max ? flat : `${flat.slice(0, max * 0.7)} … ${flat.slice(-max * 0.25)}`;
}

function parseSplit(raw) {
    const found = [];
    for (const line of String(raw ?? '').split('\n')) {
        const match = line.match(/^[^\d#]*#?\s*(\d+)\s*[|:—–-]\s*(.+?)\s*$/);
        if (!match) continue;
        const title = match[2]
            .replace(/^(?:chapter|глава)\s+[\divxlc]+\s*[.:—–-]\s*/i, '')
            .replace(/^[\s*_"'«“]+|[\s*_"'»”]+$/g, '');
        if (title) found.push({ index: Number(match[1]), title });
    }
    return found;
}

let splitting = false;

async function suggestChapters() {
    const chat = ctx().chat ?? [];
    if (splitting) return;
    if (!chat.length) {
        toastr.warning(T.chatEmpty);
        return;
    }
    const W = T.studio;
    const settings = getSettings();
    const replace = settings.splitScope === 'all';
    const existing = getChapters();
    const eligible = i => Boolean(chat[i] && !chat[i].is_system && String(chat[i].mes ?? '').trim());
    const firstEligible = from => { for (let i = from; i < chat.length; i++) if (eligible(i)) return i; return -1; };

    // known — глава, которая уже начата и продолжается в читаемой части
    let known = !replace && existing.length ? { index: existing.at(-1).index, title: existing.at(-1).title } : null;
    let from = known ? known.index : 0;
    if (known && firstEligible(known.index + 1) < 0) {
        toastr.info(W.splitNothing);
        return;
    }

    const proposals = [];
    const budget = charBudget();
    let progressToast = null; // одно уведомление о ходе чтения, а не стопка
    splitting = true;
    renderStudio();
    try {
        for (let part = 1; part <= 20 && from < chat.length; part++) {
            const lines = [];
            let size = 0, end = from;
            for (let i = from; i < chat.length; i++) {
                end = i + 1;
                if (!eligible(i)) continue;
                const line = `#${i} ${chat[i].name}: ${excerpt(chat[i].mes)}`;
                if (size + line.length > budget && lines.length >= 2) { end = i; break; }
                lines.push(line);
                size += line.length;
            }
            if (!lines.length) break;

            const start = firstEligible(from);
            let head;
            if (!known) head = `The first chapter starts at message #${start}; include it in your list.`;
            else if (known.index >= from) head = `Message #${known.index} starts the chapter "${known.title}". Do not list it again; list only chapters that start after it.`;
            else head = `This part continues the chapter "${known.title}", which started earlier. List only chapters that start in this part.`;

            if (progressToast) toastr.clear(progressToast);
            progressToast = toastr.info(W.splitReading(part), '', { timeOut: 0, extendedTimeOut: 0 });
            const raw = await askModel(SPLIT_SYSTEM,
                `${SPLIT_PROMPT}\n${SPLIT_LENGTH_PROMPT[settings.splitLength] ?? SPLIT_LENGTH_PROMPT.balanced}\n${head}\n\n=== STORY ===\n${lines.join('\n\n')}`,
                800);

            const seen = new Set(proposals.map(p => p.index));
            const found = parseSplit(raw)
                .filter(p => p.index >= from && p.index < end && eligible(p.index) && (!known || p.index > known.index) && !seen.has(p.index))
                .sort((a, b) => a.index - b.index)
                .filter((p, i, list) => i === 0 || p.index !== list[i - 1].index);
            if (!known && !found.some(p => p.index === start)) {
                found.unshift({ index: start, title: T.chapterN(existing.length + proposals.length + 1) });
            }
            proposals.push(...found);
            if (end >= chat.length) break;

            // Следующую часть начинаем с последней предложенной главы, чтобы
            // модель видела её целиком; если она в самом начале части — идём дальше.
            const last = proposals.at(-1);
            if (last && last.index - from > (end - from) / 3) {
                known = { index: last.index, title: last.title };
                from = last.index;
            } else {
                if (last) known = { index: last.index, title: last.title };
                from = end;
            }
        }
    } catch (error) {
        console.error(LOG, 'split', error);
        toastr.error(W.splitFailed(errorText(error)));
        return;
    } finally {
        if (progressToast) toastr.clear(progressToast);
        splitting = false;
        renderStudio();
    }

    if (!proposals.length) {
        toastr.info(W.splitNone);
        return;
    }
    await reviewSplit(proposals, replace, existing);
}

async function reviewSplit(proposals, replace, existing) {
    const W = T.studio;
    const { chat, callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const rows = proposals.map((p, i) => `
        <div class="dn-split-row">
            <input type="checkbox" checked data-split="${i}">
            <div class="dn-split-main">
                <div class="dn-split-at">#${p.index} · ${escapeHtml(chat[p.index].name)}</div>
                <input type="text" class="text_pole" data-split-title="${i}">
                <div class="dn-split-preview">${escapeHtml(excerpt(chat[p.index].mes, 160))}</div>
            </div>
        </div>`).join('');
    const note = replace
        ? (existing.length ? W.splitReplaceWarn : '')
        : (existing.length ? W.splitAddAfter(escapeHtml(existing.at(-1).title)) : '');
    const form = $(`
        <div class="dushnila-editor dn-split-review">
            <div class="dn-editor-kicker">${W.splitKicker}</div>
            <div class="dn-editor-title">${W.splitReviewTitle(proposals.length)}</div>
            <div class="dn-div-star">✦</div>
            ${note ? `<div class="dn-hint">${note}</div>` : ''}
            <div class="dn-split-list">${rows}</div>
            <label class="checkbox_label"><input type="checkbox" data-split-canons><span>${W.splitBuildCanons}</span></label>
        </div>`);
    proposals.forEach((p, i) => form.find(`[data-split-title="${i}"]`).val(p.title));

    const result = await callGenericPopup(form, POPUP_TYPE.TEXT, '', {
        okButton: W.splitApply, cancelButton: T.cancel, wide: true, allowVerticalScrolling: true,
    });
    if (result !== POPUP_RESULT.AFFIRMATIVE) return;

    const chosen = proposals
        .map((p, i) => ({ ...p, title: String(form.find(`[data-split-title="${i}"]`).val()).trim() || p.title }))
        .filter((p, i) => form.find(`[data-split="${i}"]`).prop('checked'));
    if (!chosen.length) return;

    if (replace) ctx().chat.forEach(message => { if (message.extra?.dushnila) delete message.extra.dushnila; });
    for (const p of chosen) {
        const message = ctx().chat[p.index];
        if (!message) continue;
        message.extra ??= {};
        message.extra.dushnila = { title: p.title };
    }
    await ctx().saveChat();
    refresh();
    toastr.success(W.splitDone(chosen.length));
    if (form.find('[data-split-canons]').prop('checked')) buildMissingCanons();
}

// ─── Канон главы ─────────────────────────────────────────────────────────

const CANON_SYSTEM = 'You are a meticulous continuity editor for a work of fiction.';

const CANON_PROMPT = `Below is one chapter of a story. Write:
1) a short summary of the chapter (3-6 sentences);
2) a list of concrete established facts that later chapters must stay consistent with: names, appearance, ages, relationships, locations, possessions, injuries, timeline, rules of the world, who knows what. Only facts stated in the text, no guesses. One fact per line, starting with "- ".

Write the summary and facts in the same language as the chapter, but keep the headings "SUMMARY:" and "FACTS:" exactly as shown. Plain text only, no markdown formatting. Use exactly this format and nothing else:
SUMMARY:
<summary>
FACTS:
- <fact>
- <fact>`;

function parseCanon(raw) {
    const text = String(raw ?? '').trim();
    // Внимание: \W в JavaScript считает кириллицу «не буквами», поэтому
    // вокруг заголовков разрешаем только пробелы и markdown-символы.
    const [before, after] = text.split(/^[ \t*#_]*(?:FACTS|ФАКТЫ)[ \t*#_]*:[ \t*#_]*$/im);
    const summary = before.replace(/^[\s*#_]*(?:SUMMARY|КРАТКО[^:\n]*)[ \t*#_]*:[ \t*#_]*/i, '').trim();
    if (after === undefined) return { summary, facts: '' };
    const facts = after.split('\n')
        .map(line => line.trim())
        .filter(line => /^[-•*]\s+/.test(line))
        .map(line => '- ' + line.replace(/^[-•*]\s+/, ''))
        .join('\n');
    return { summary, facts };
}

const busyCanon = new Set();

async function buildCanon(index) {
    if (busyCanon.has(index)) return;
    const chapter = getChapters().find(c => c.index === index);
    if (!chapter) return;

    busyCanon.add(index);
    renderPanel();
    toastr.info(T.canonStarted(chapter.title));
    try {
        const text = cutStart(messagesText(chapter.index, chapter.end), charBudget());
        const raw = await askModel(CANON_SYSTEM, `${CANON_PROMPT}\n\nCHAPTER "${chapter.title}":\n${text}`, 800);
        const canon = parseCanon(raw);
        if (!canon.summary && !canon.facts) throw new Error(T.emptyAnswer);

        // Пока модель думала, чат могли сменить — проверяем, что глава на месте.
        const mark = ctx().chat[index]?.extra?.dushnila;
        if (!mark || mark.title !== chapter.title) return;
        mark.canon = canon;
        await ctx().saveChat();
        toastr.success(T.canonReady(chapter.title));
    } catch (error) {
        console.error(LOG, 'canon', error);
        toastr.error(T.canonFailed(errorText(error)));
    } finally {
        busyCanon.delete(index);
        refresh();
    }
}

async function editCanon(index) {
    const { chat, callGenericPopup, POPUP_TYPE, POPUP_RESULT, saveChat } = ctx();
    const mark = chat[index]?.extra?.dushnila;
    if (!mark) return;

    const form = $(`
        <div class="dushnila-editor">
            <div class="dn-editor-kicker">${T.editorKicker}</div>
            <div class="dn-editor-title">${escapeHtml(mark.title)}</div>
            <div class="dn-div-star">✦</div>
            <label class="dn-field-label">${T.editorSummary}</label>
            <textarea class="text_pole" rows="4"></textarea>
            <label class="dn-field-label">${T.editorFacts}</label>
            <textarea class="text_pole" rows="10"></textarea>
        </div>`);
    const [summaryField, factsField] = form.find('textarea').toArray();
    summaryField.value = mark.canon?.summary ?? '';
    factsField.value = mark.canon?.facts ?? '';

    const result = await callGenericPopup(form, POPUP_TYPE.TEXT, '', {
        okButton: T.save, cancelButton: T.cancel, wide: true,
    });
    if (result !== POPUP_RESULT.AFFIRMATIVE) return;

    mark.canon = { summary: summaryField.value.trim(), facts: factsField.value.trim() };
    await saveChat();
    refresh();
}

// ─── Проверка на нестыковки ──────────────────────────────────────────────
// Результат: message.extra.dushnila_check = { mes, status, issues }.
// mes — текст на момент проверки: если сообщение отредактировали или
// свайпнули, старый результат просто не показывается.

const CHECK_SYSTEM = 'You are "Well, Actually", a pedantic but fair continuity checker for a work of fiction.';

const TOPICS = ['appearance', 'identity', 'relationships', 'places', 'items', 'timeline', 'world', 'knowledge'];

const TOPIC_PROMPT = {
    appearance: 'appearance',
    identity: 'names and ages',
    relationships: 'relationships',
    places: 'locations and travel',
    items: 'possessions and injuries',
    timeline: 'timeline, dates and the order of events',
    world: 'rules of the world (magic, technology, society)',
    knowledge: 'who knows what',
};

const STRICTNESS_PROMPT = {
    gentle: 'Be lenient: report only glaring contradictions that any attentive reader would notice.',
    normal: 'Report only clear contradictions with facts established earlier.',
    pedantic: 'Be pedantic: also report small inconsistencies in details, numbers, dates and the order of events, as long as they really contradict something established earlier.',
};

// Инструкция собирается из настроек: строгость и темы выбирает пользователь.
// Общие правила для проверки одного сообщения и всей истории.
function checkRules() {
    const settings = getSettings();
    const chosen = TOPICS.filter(topic => settings.topics[topic]);
    const topics = (chosen.length ? chosen : TOPICS).map(topic => TOPIC_PROMPT[topic]).join(', ');
    return `${STRICTNESS_PROMPT[settings.strictness] ?? STRICTNESS_PROMPT.normal}
Only look at these kinds of facts: ${topics}.
Facts in the WORLD NOTES are always true, even if the story never mentions them.
Do NOT report: style issues, new information that does not conflict with anything, deliberate plot twists, lies told by characters, or changes the text itself explains.`;
}

function checkInstructions() {
    return `Compare the NEW PASSAGE with the world notes, the character card, the canon of previous chapters and the recent story.
${checkRules()}

If there are no contradictions, answer with exactly: OK
Otherwise list each contradiction on its own line starting with "- ", in the form: what the passage says — what was established earlier and where. Write in the same language as the story. Plain text only: no markdown, no bold or italics. No other text.`;
}

// Заметки о мире живут в метаданных чата: у каждой истории свои.
const worldNotes = () => String(ctx().chatMetadata?.dushnila_world ?? '');

function buildCheckPrompt(index) {
    const { chat, getCharacterCardFields } = ctx();
    const budget = charBudget();
    const message = chat[index];
    const chapters = getChapters();
    const current = chapters.filter(c => c.index <= index).pop();

    const settings = getSettings();
    let card = '', persona = '';
    try {
        const fields = getCharacterCardFields();
        if (settings.useCard) card = [fields.description, fields.personality, fields.scenario].filter(Boolean).join('\n\n');
        if (settings.usePersona) persona = fields.persona ?? '';
    } catch { /* в групповых чатах и без персонажа карточки может не быть */ }

    const canon = canonBefore(index);

    // Свежий текст: с начала текущей главы (или последние сообщения, если глав нет).
    const from = current ? current.index : Math.max(0, index - 40);
    const recent = messagesText(from, index);

    return [
        checkInstructions(),
        `=== WORLD NOTES ===\n${cutStart(worldNotes(), budget * 0.1) || '(none)'}`,
        `=== CHARACTER CARD ===\n${cutStart(card, budget * 0.15) || '(none)'}`,
        ...(persona ? [`=== USER'S PERSONA ===\n${cutStart(persona, budget * 0.05)}`] : []),
        `=== CANON OF PREVIOUS CHAPTERS ===\n${cutStart(canon, budget * 0.35) || '(none)'}`,
        `=== RECENT STORY ===\n${cutStart(recent, budget * 0.4) || '(none)'}`,
        `=== NEW PASSAGE (by ${message.name}) ===\n${message.mes}`,
    ].join('\n\n');
}

// Канон глав, законченных до сообщения index.
function canonBefore(index) {
    const chapters = getChapters();
    const current = chapters.filter(c => c.index <= index).pop();
    return chapters
        .filter(c => c.index < index && c.canon && c !== current)
        .map(c => `Chapter ${c.number} "${c.title}":\n${c.canon.summary}\n${c.canon.facts}`)
        .join('\n\n');
}

function parseIssues(raw) {
    const text = String(raw ?? '').trim();
    if (!text || /^[\s*_"'`]*OK\b/i.test(text)) return [];
    const issues = text.split('\n')
        .map(line => line.trim())
        .filter(line => /^[-•*]\s+/.test(line))
        .map(line => line.replace(/^[-•*]\s+/, ''));
    return issues.length ? issues : [text];
}

const busyCheck = new Set();

async function checkMessage(index) {
    const message = ctx().chat[index];
    if (!message || message.is_system || busyCheck.has(index)) return;

    busyCheck.add(index);
    renderCheck(index);
    renderFloat();
    const checkedText = message.mes;
    try {
        const raw = await askModel(CHECK_SYSTEM, buildCheckPrompt(index), getSettings().checkLength || 600);
        const issues = parseIssues(raw);
        // Сообщение могло исчезнуть или смениться, пока модель думала.
        if (ctx().chat[index] !== message) return;
        message.extra ??= {};
        message.extra.dushnila_check = { mes: checkedText, status: issues.length ? 'issues' : 'ok', issues };
        await ctx().saveChat();
        if (issues.length) {
            toastr.warning(T.issuesFound(issues.length), '', { timeOut: 3000 });
            if (!floatPanelOpen()) hasNewNotes = true; // иконка попульсирует, пока не откроют
        }
    } catch (error) {
        console.error(LOG, 'check', error);
        toastr.error(T.checkFailed(errorText(error)));
    } finally {
        busyCheck.delete(index);
        renderCheck(index);
        renderFloat();
    }
}

async function dismissCheck(index) {
    const message = ctx().chat[index];
    if (!message?.extra?.dushnila_check) return;
    delete message.extra.dushnila_check;
    await ctx().saveChat();
    renderCheck(index);
    renderFloat();
}

// ─── Проверка всей истории ───────────────────────────────────────────────
// Сообщения идут пачками, глава за главой. В каждом запросе — канон прошлых
// глав, заметки о мире, карточка и (для второй и следующих пачек главы)
// конец уже прочитанного текста этой главы. Модель отвечает строками
// «#номер | что сказано — что было», их раскладываем по сообщениям.

const scan = { running: false, abort: false, part: 0, total: 0 };

function scanCardText() {
    const settings = getSettings();
    let card = '', persona = '';
    try {
        const fields = ctx().getCharacterCardFields();
        if (settings.useCard) card = [fields.description, fields.personality, fields.scenario].filter(Boolean).join('\n\n');
        if (settings.usePersona) persona = fields.persona ?? '';
    } catch { /* в групповых чатах карточки может не быть */ }
    return { card, persona };
}

// Пачки: [{ chapter, from, to }] — сообщения [from, to) одной главы.
function planScan() {
    const chat = ctx().chat ?? [];
    const settings = getSettings();
    const budget = charBudget() * 0.5;
    let chapters = getChapters();
    // без глав вся история — одна «глава»
    if (!chapters.length || chapters[0].index > 0) {
        chapters = [{ index: 0, end: chapters[0]?.index ?? chat.length, number: 0, title: '' }, ...chapters];
    }
    if (settings.scanScope === 'last') chapters = chapters.slice(-1);

    const batches = [];
    for (const chapter of chapters) {
        let from = chapter.index, size = 0, count = 0;
        for (let i = chapter.index; i < chapter.end; i++) {
            const m = chat[i];
            if (!m || m.is_system || !String(m.mes ?? '').trim()) continue;
            const length = m.mes.length + 20;
            if (count && size + length > budget) {
                batches.push({ chapter, from, to: i });
                from = i; size = 0; count = 0;
            }
            size += length;
            count++;
        }
        if (count) batches.push({ chapter, from, to: chapter.end });
    }
    return batches;
}

function buildScanPrompt(batch) {
    const chat = ctx().chat;
    const budget = charBudget();
    const { card, persona } = scanCardText();
    const passages = [];
    for (let i = batch.from; i < batch.to; i++) {
        const m = chat[i];
        if (!m || m.is_system || !String(m.mes ?? '').trim()) continue;
        passages.push(`#${i} ${m.name}: ${m.mes.trim()}`);
    }
    const earlier = batch.from > batch.chapter.index ? messagesText(batch.chapter.index, batch.from) : '';
    return [
        `Below are numbered PASSAGES of a story. Find places where a passage contradicts facts established earlier: in the world notes, the character card, the canon of previous chapters, the earlier text of this chapter, or an earlier passage in this same list.
${checkRules()}

Report each contradiction on its own line in this format:
#<message number> | <what the passage says> — <what was established earlier and where>
If there are no contradictions at all, answer with exactly: OK
Write in the same language as the story. Plain text only: no markdown, no bold or italics. No other text.`,
        `=== WORLD NOTES ===\n${cutStart(worldNotes(), budget * 0.08) || '(none)'}`,
        `=== CHARACTER CARD ===\n${cutStart(card, budget * 0.1) || '(none)'}`,
        ...(persona ? [`=== USER'S PERSONA ===\n${cutStart(persona, budget * 0.04)}`] : []),
        `=== CANON OF PREVIOUS CHAPTERS ===\n${cutStart(canonBefore(batch.chapter.index + 1), budget * 0.2) || '(none)'}`,
        ...(earlier ? [`=== EARLIER IN THIS CHAPTER ===\n${cutStart(earlier, budget * 0.12)}`] : []),
        `=== PASSAGES ===\n${passages.join('\n\n')}`,
    ].join('\n\n');
}

function parseScan(raw, batch) {
    const text = String(raw ?? '').trim();
    if (!text || /^[\s*_"'`]*OK\b/i.test(text)) return [];
    const found = [];
    for (const line of text.split('\n')) {
        const match = line.match(/^[^\d#]*#\s*(\d+)\s*[|:]\s*(.+?)\s*$/) ?? line.match(/^[-•*\s]*(\d+)\s*\|\s*(.+?)\s*$/);
        if (!match) continue;
        const index = Number(match[1]);
        if (index >= batch.from && index < batch.to && !ctx().chat[index]?.is_system) found.push({ index, issue: match[2] });
    }
    return found;
}

async function scanStory() {
    if (scan.running) {
        scan.abort = true;
        return;
    }
    const W = T.studio;
    const batches = planScan();
    if (!batches.length) {
        toastr.info(T.nothingToCheck);
        return;
    }
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const ok = await callGenericPopup(W.scanConfirm(batches.length, getSettings().scanScope === 'last'), POPUP_TYPE.CONFIRM);
    if (ok !== POPUP_RESULT.AFFIRMATIVE && ok !== true) return;

    Object.assign(scan, { running: true, abort: false, part: 0, total: batches.length });
    const chatId = ctx().getCurrentChatId();
    const touched = new Set();
    let issueCount = 0, stopped = false, progressToast = null;
    renderStudio();
    renderFloat();
    try {
        for (const batch of batches) {
            if (scan.abort || ctx().getCurrentChatId() !== chatId) { stopped = true; break; }
            scan.part++;
            renderStudio();
            if (progressToast) toastr.clear(progressToast);
            progressToast = toastr.info(W.scanProgress(scan.part, scan.total), '', { timeOut: 0, extendedTimeOut: 0 });

            const raw = await askModel(CHECK_SYSTEM, buildScanPrompt(batch), Math.max(1200, getSettings().checkLength || 600));
            if (ctx().getCurrentChatId() !== chatId) { stopped = true; break; }
            for (const { index, issue } of parseScan(raw, batch)) {
                const message = ctx().chat[index];
                const old = message.extra?.dushnila_check;
                const keep = old?.status === 'issues' && old.mes === message.mes ? old.issues : [];
                message.extra ??= {};
                message.extra.dushnila_check = { mes: message.mes, status: 'issues', issues: [...new Set([...keep, issue])] };
                touched.add(index);
                issueCount++;
            }
            await ctx().saveChat();
            refresh();
        }
    } catch (error) {
        console.error(LOG, 'scan', error);
        toastr.error(W.scanFailed(errorText(error)));
        stopped = true;
    } finally {
        if (progressToast) toastr.clear(progressToast);
        scan.running = false;
        scan.abort = false;
        refresh();
    }

    if (stopped && !issueCount) {
        toastr.info(W.scanStopped);
    } else if (issueCount) {
        toastr.warning(W.scanFound(T.issues(issueCount), touched.size), '', { timeOut: 6000 });
        if (!floatPanelOpen()) hasNewNotes = true;
        if (studio().length) selectStudioTab('notes');
    } else {
        toastr.success(W.scanClean);
    }
}

// ─── Исправление нестыковок ──────────────────────────────────────────────
// Два способа: переписать сообщение (с предпросмотром) или скрыто напомнить
// модели в следующем ответе — как OOC, только его не видно в чате.

const FIX_SYSTEM = 'You are a careful fiction editor who fixes continuity mistakes.';

// Актуальные нестыковки сообщения (если его не меняли после проверки).
function currentIssues(index) {
    const message = ctx().chat[index];
    const check = message?.extra?.dushnila_check;
    return check?.status === 'issues' && check.mes === message.mes ? check.issues : [];
}

function buildFixPrompt(index, issues) {
    const message = ctx().chat[index];
    const budget = charBudget();
    return [
        `Rewrite the PASSAGE so that it no longer contradicts the established facts. Fix only these problems:
${issues.map(issue => `- ${issue}`).join('\n')}

Change as little as possible. Keep the language, style, voice, point of view, length, paragraphs and formatting (including *asterisks*, quotes and any other markup) exactly as they are. Do not add notes, comments or explanations. Output only the corrected passage.`,
        `=== WORLD NOTES ===\n${cutStart(worldNotes(), budget * 0.1) || '(none)'}`,
        `=== CANON OF PREVIOUS CHAPTERS ===\n${cutStart(canonBefore(index), budget * 0.35) || '(none)'}`,
        `=== PASSAGE (by ${message.name}) ===\n${message.mes}`,
    ].join('\n\n');
}

// Модели иногда заворачивают ответ в ``` или подписывают «Corrected passage:».
function cleanFix(raw) {
    return String(raw ?? '').trim()
        .replace(/^```[^\n]*\n([\s\S]*?)\n?```$/, '$1')
        .replace(/^(?:corrected|fixed|revised)?\s*passage\s*:\s*\n/i, '')
        .trim();
}

const busyFix = new Set();

async function fixMessage(index) {
    const message = ctx().chat[index];
    const issues = currentIssues(index);
    if (!message || !issues.length || busyFix.has(index)) return;

    busyFix.add(index);
    refresh();
    toastr.info(T.fixing);
    const original = message.mes;
    try {
        const raw = await askModel(FIX_SYSTEM, buildFixPrompt(index, issues),
            Math.min(4000, Math.ceil(original.length / 2.5) + 200));
        const fixed = cleanFix(raw);
        if (!fixed) throw new Error(T.emptyAnswer);
        busyFix.delete(index);
        refresh();
        await reviewFix(index, original, fixed, issues);
    } catch (error) {
        console.error(LOG, 'fix', error);
        toastr.error(T.fixFailed(errorText(error)));
    } finally {
        busyFix.delete(index);
        refresh();
    }
}

async function reviewFix(index, original, fixed, issues) {
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const message = ctx().chat[index];
    const items = issues.map(issue => {
        const [claim, canon] = splitIssue(issue);
        return `<li><span class="dn-claim">${inlineMarkdown(claim)}</span>${canon
            ? `<span class="dn-canon">${inlineMarkdown(canon)}</span>` : ''}</li>`;
    }).join('');
    const form = $(`
        <div class="dushnila-editor dn-fix-review">
            <div class="dn-editor-kicker">${T.fixKicker}</div>
            <div class="dn-editor-title">#${index} · ${escapeHtml(message.name)}</div>
            <div class="dn-div-star">✦</div>
            <ul class="dn-issues">${items}</ul>
            <label class="dn-field-label">${T.fixLabel}</label>
            <textarea class="text_pole" rows="12"></textarea>
            <details class="dn-fix-original">
                <summary>${T.fixOriginal}</summary>
                <div class="dn-fix-original-text"></div>
            </details>
        </div>`);
    form.find('textarea').val(fixed);
    form.find('.dn-fix-original-text').text(original);

    const result = await callGenericPopup(form, POPUP_TYPE.TEXT, '', {
        okButton: T.fixReplace, cancelButton: T.cancel, wide: true, allowVerticalScrolling: true,
    });
    if (result !== POPUP_RESULT.AFFIRMATIVE) return;
    const text = String(form.find('textarea').val()).trim();
    if (!text) return;
    // Пока смотрели предпросмотр, сообщение могли отредактировать или свайпнуть.
    if (ctx().chat[index] !== message || message.mes !== original) {
        toastr.warning(T.fixStale);
        return;
    }
    await replaceMessageText(index, text);
    toastr.success(T.fixApplied);
}

async function replaceMessageText(index, text) {
    const { chat, updateMessageBlock, eventSource, eventTypes, saveChat } = ctx();
    const message = chat[index];
    message.mes = text;
    if (Array.isArray(message.swipes)) message.swipes[message.swipe_id ?? 0] = text;
    updateMessageBlock(index, message);
    await eventSource.emit(eventTypes.MESSAGE_EDITED, index);
    await saveChat();
    refresh();
}

// Скрытое напоминание: копим факты в метаданных чата и подмешиваем их
// в промпт следующего ответа; когда ответ пришёл — убираем.
const REMINDER_KEY = `${MODULE}_reminder`;
const pendingReminder = () => ctx().chatMetadata?.dushnila_reminder?.issues ?? [];

function applyReminder() {
    const issues = ctx().getCurrentChatId() ? pendingReminder() : [];
    const text = issues.length ? `[OOC: Continuity note from the editor. Earlier story text contradicted established facts:
${issues.map(issue => `- ${issue}`).join('\n')}
From now on stay consistent with the established facts and do not repeat these mistakes. If it fits naturally, smooth the contradiction over within the story. Do not mention this note.]` : '';
    // 1 — внутри чата, глубина 1, роль 0 — system
    ctx().setExtensionPrompt?.(REMINDER_KEY, text, 1, 1, false, 0);
}

function remindModel(index) {
    const issues = currentIssues(index);
    const meta = ctx().chatMetadata;
    if (!issues.length || !meta) return;
    meta.dushnila_reminder = { issues: [...new Set([...pendingReminder(), ...issues])] };
    ctx().saveMetadataDebounced();
    applyReminder();
    toastr.success(T.remindQueued);
    refresh();
}

function cancelReminder() {
    const meta = ctx().chatMetadata;
    if (!meta?.dushnila_reminder) return;
    delete meta.dushnila_reminder;
    ctx().saveMetadataDebounced();
    applyReminder();
    refresh();
}

function onReplyForReminder(index, type) {
    if (!pendingReminder().length || ['first_message', 'command', 'impersonate'].includes(type)) return;
    const message = ctx().chat[index];
    if (message && !message.is_user && !message.is_system) cancelReminder();
}

function reminderHtml() {
    const issues = pendingReminder();
    if (!issues.length) return '';
    return `<div class="dn-reminder">${icon('bubble')}
        <span class="dn-reminder-text">${T.reminderPending(issues.length)}</span>
        ${actionButton('cross', 'dushnila-reminder-cancel', T.reminderCancel)}</div>`;
}

// Кнопки «исправить» и «напомнить» для сообщения с нестыковками.
function fixButtons(index) {
    const fix = busyFix.has(index)
        ? `<span class="dn-act dn-busy" title="${T.fixing}">${icon('spark')}</span>`
        : actionButton('mend', 'dushnila-fix', T.fixTitle);
    return fix + actionButton('bubble', 'dushnila-remind', T.remindTitle);
}

function onMessageReceived(index, type) {
    if (getSettings().checkMode !== 'auto') return;
    if (['first_message', 'impersonate', 'command'].includes(type)) return;
    const message = ctx().chat[index];
    if (!message || message.is_user || message.is_system) return;
    const { minWords } = getSettings();
    if (minWords > 0 && countWords(message.mes) < minWords) return;
    checkMessage(index);
}

// ─── Отрисовка ───────────────────────────────────────────────────────────

// «Что сказано — что было в каноне» → две части, вторую покажем приглушённо
function splitIssue(issue) {
    const match = issue.match(/^(.+?)\s+[—–]\s+(.+)$/s);
    return match ? [match[1], match[2]] : [issue, ''];
}

function renderCheck(index) {
    const mes = $(`#chat .mes[mesid="${index}"]`);
    mes.find('.dushnila-check').remove();
    // В режиме «летающая иконка» под сообщениями ничего не показываем.
    if (!mes.length || getSettings().noteStyle === 'float') return;

    const message = ctx().chat[index];
    const check = message?.extra?.dushnila_check;
    let html = '';

    if (busyCheck.has(index)) {
        html = `<div class="dushnila-check dushnila-pending"><div class="dn-check-body">
            ${icon('spark')} ${T.reading}</div></div>`;
    } else if (check && check.mes === message.mes) {
        const actions = `<span class="dn-check-actions">
            ${actionButton('redo', 'dushnila-recheck', T.recheck)}
            ${actionButton('cross', 'dushnila-dismiss', T.dismiss)}</span>`;

        if (check.status === 'ok') {
            html = `<div class="dushnila-check dushnila-ok"><div class="dn-check-body">
                ${icon('glasses')} ${T.okLine} ${actions}</div></div>`;
        } else {
            const issueActions = `<span class="dn-check-actions">
                ${fixButtons(index)}
                ${actionButton('redo', 'dushnila-recheck', T.recheck)}
                ${actionButton('cross', 'dushnila-dismiss', T.dismiss)}</span>`;
            const items = check.issues.map(issue => {
                const [claim, canon] = splitIssue(issue);
                return `<li><span class="dn-claim">${inlineMarkdown(claim)}</span>${canon
                    ? `<span class="dn-canon">${inlineMarkdown(canon)}</span>` : ''}</li>`;
            }).join('');
            const count = T.issues(check.issues.length);
            // dn-check-deco — украшение (скотч, нимб), которое рисует выбранный образ
            html = `<div class="dushnila-check dushnila-issues">
                <span class="dn-check-deco" aria-hidden="true"></span>
                <div class="dn-check-body dn-corners">
                    <div class="dn-check-head">
                        ${icon('glasses')}
                        <span class="dn-check-title">${T.noteHead}</span>
                        <span class="dn-check-count">· ${count}</span>
                        ${issueActions}
                    </div>
                    <ul class="dn-issues">${items}</ul>
                </div>
            </div>`;
        }
    }
    if (html) mes.find('.mes_text').after(html);
}

function renderDividers() {
    $('#chat .dushnila-divider').remove();
    for (const chapter of getChapters()) {
        const mes = $(`#chat .mes[mesid="${chapter.index}"]`);
        if (!mes.length) continue;
        mes.before(`
            <div class="dushnila-divider" data-index="${chapter.index}">
                <div class="dn-div-ornament">
                    <span class="dn-div-line"></span>
                    <span class="dn-div-number">
                        <span class="dn-div-word">${T.chapterWord}</span>
                        <span class="dn-div-roman">${toRoman(chapter.number)}</span>
                    </span>
                    <span class="dn-div-line"></span>
                </div>
                <div class="dn-div-plate">
                    <span class="dn-div-deco" aria-hidden="true"></span>
                    <div class="dn-div-title">${escapeHtml(chapter.title)}</div>
                </div>
                <div class="dn-div-star" aria-hidden="true">✦</div>
                <span class="dushnila-divider-actions">
                    ${actionButton('quill', 'dushnila-rename', T.rename)}
                    ${actionButton('cross', 'dushnila-remove', T.removeChapter)}
                </span>
            </div>`);
    }
}

function renderPanel() {
    const list = $('#dushnila_chapters');
    if (!list.length) return;

    renderStudio();
    const chapters = getChapters();
    if (!chapters.length) {
        list.html(`<div class="dn-empty">${T.tocEmpty(icon('book'))}</div>`);
        return;
    }

    const total = chapters.reduce((sum, c) => sum + c.words, 0);
    list.html(chapters.map(c => {
        let canonButtons;
        if (busyCanon.has(c.index)) {
            canonButtons = `<span class="dn-act dn-busy" title="${T.canonBusy}">${icon('spark')}</span>`;
        } else if (c.canon) {
            canonButtons = actionButton('scroll', 'dushnila-canon-edit dn-has-canon', T.openCanon)
                + actionButton('redo', 'dushnila-canon-build', T.rebuildCanon);
        } else {
            canonButtons = actionButton('scroll', 'dushnila-canon-build', T.buildCanon);
        }
        return `
            <div class="dushnila-chapter" data-index="${c.index}">
                <span class="dn-toc-num">${toRoman(c.number)}.</span>
                <span class="dushnila-chapter-jump" role="button" tabindex="0" title="${T.goToChapter}">${escapeHtml(c.title)}</span>
                <span class="dn-toc-leader"></span>
                <span class="dn-toc-words">${formatNumber(c.words)}</span>
                <span class="dushnila-chapter-actions">${canonButtons}</span>
            </div>`;
    }).join('') + `
        <div class="dn-toc-total">${T.total(total)}</div>`);
}

const LOOKS = ['cherry', 'zine', 'haunted', 'holy', 'native'];
const LOOK_NAMES = { cherry: 'Shadow Cherry', zine: 'Petal Zine', haunted: 'Haunted', holy: 'Holy', native: T.lookNative };

// «Авто»: узнаём тему по её собственным CSS-переменным —
// так не важно, как тема называется в списке.
function detectLook() {
    const css = getComputedStyle(document.documentElement);
    const has = name => css.getPropertyValue(name).trim() !== '';
    if (has('--sc-dusty')) return 'cherry';
    if (has('--zn-paper')) return 'zine';
    if (has('--a-ink')) {
        // haunted и holy устроены одинаково, различаются светлой/тёмной поверхностью
        return css.getPropertyValue('--a-surf').trim().startsWith('253') ? 'holy' : 'haunted';
    }
    return 'native';
}

function currentLook() {
    const look = getSettings().look;
    return LOOKS.includes(look) ? look : detectLook();
}

function applyBodyClasses() {
    const settings = getSettings();
    const body = document.body;
    // Кнопку «проверить» в меню сообщения прячем, когда проверка выключена.
    body.classList.toggle('dushnila-check-off', settings.checkMode === 'off');
    body.classList.toggle('dushnila-notes-inline', settings.noteStyle === 'inline');
    // Язык — для подписей, которые рисует CSS («по канону»)
    body.classList.toggle('dn-lang-en', LANG === 'en');
    body.classList.toggle('dn-lang-ru', LANG === 'ru');

    const look = currentLook();
    LOOKS.forEach(name => body.classList.toggle(`dn-look-${name}`, name === look));
    $('.dn-look-hint').text(settings.look === 'auto' ? T.lookNow(LOOK_NAMES[look]) : '');
}

// Темы подключают свой CSS тегами <style> в <head>: следим за ними,
// чтобы в режиме «Авто» переодеваться сразу после смены темы.
function watchThemeChanges() {
    let timer = null;
    new MutationObserver(() => {
        if (getSettings().look !== 'auto') return;
        clearTimeout(timer);
        timer = setTimeout(applyBodyClasses, 200);
    }).observe(document.head, { childList: true, subtree: true, characterData: true });
}

let refreshTimer = null;
function refresh() {
    // SillyTavern иногда перерисовывает сообщения сразу после события,
    // поэтому ждём чуть-чуть и рисуем один раз.
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        renderDividers();
        renderPanel();
        renderFloat();
        $('#chat .mes').each(function () { renderCheck(Number(this.getAttribute('mesid'))); });
    }, 50);
}

// ─── Летающая иконка ─────────────────────────────────────────────────────
// Круглая кнопка поверх чата: её можно перетащить, она запоминает место.
// Показывает, сколько сообщений с нестыковками, а по клику — все заметки.

let hasNewNotes = false;
const FAB_MARGIN = 8;

// Все актуальные заметки текущего чата, свежие — сверху.
function collectNotes() {
    const chat = ctx().chat ?? [];
    const chapters = getChapters();
    const notes = [];
    chat.forEach((message, index) => {
        const check = message?.extra?.dushnila_check;
        if (check?.status !== 'issues' || check.mes !== message.mes) return;
        const chapter = chapters.filter(c => c.index <= index).pop();
        notes.push({ index, name: message.name, issues: check.issues, chapter });
    });
    return notes.reverse();
}

const floatPanelOpen = () => !$('#dushnila_float_panel').prop('hidden');

function fabVisible() {
    const settings = getSettings();
    return settings.noteStyle === 'float' && settings.checkMode !== 'off' && Boolean(ctx().getCurrentChatId());
}

function renderFloat() {
    const fab = $('#dushnila_fab');
    if (!fab.length) return;
    if (!fabVisible()) {
        fab.prop('hidden', true);
        closeFloatPanel();
        return;
    }
    fab.prop('hidden', false);

    const notes = collectNotes();
    const count = notes.length;
    fab.toggleClass('is-busy', busyCheck.size > 0 || scan.running);
    fab.toggleClass('has-notes', count > 0);
    fab.toggleClass('has-new', hasNewNotes && count > 0);
    fab.find('.dn-fab-badge').text(count).prop('hidden', count === 0);
    fab.attr('title', busyCheck.size ? T.readingShort : count ? T.fabNotes(count) : T.fabClean);

    if (floatPanelOpen()) renderFloatPanel(notes);
    renderStudio();
}

function renderFloatPanel(notes = collectNotes()) {
    const body = $('#dushnila_float_panel .dn-float-body');
    const busy = busyCheck.size
        ? `<div class="dn-float-busy">${icon('spark')} ${T.reading}</div>` : '';

    const entries = noteEntriesHtml(notes);

    const empty = notes.length ? '' : `<div class="dn-empty">${T.floatEmpty}</div>`;
    const count = T.issues(notes.reduce((sum, n) => sum + n.issues.length, 0));

    body.html(`
        <div class="dn-check-head">
            ${icon('glasses')}
            <span class="dn-check-title">${T.noteHead}</span>
            ${notes.length ? `<span class="dn-check-count">· ${count}</span>` : ''}
            <span class="dn-check-actions">${actionButton('cross', 'dushnila-float-close', T.close)}</span>
        </div>
        ${reminderHtml()}${busy}${empty}
        <div class="dn-float-list">${entries}</div>`);
    positionFloatPanel();
}

// Заметки списком: в окошке иконки и в большом окне.
function noteEntriesHtml(notes) {
    return notes.map(note => {
        const items = note.issues.map(issue => {
            const [claim, canon] = splitIssue(issue);
            return `<li><span class="dn-claim">${inlineMarkdown(claim)}</span>${canon
                ? `<span class="dn-canon">${inlineMarkdown(canon)}</span>` : ''}</li>`;
        }).join('');
        const where = note.chapter ? T.where(toRoman(note.chapter.number)) : '';
        return `
            <div class="dn-float-entry" data-index="${note.index}">
                <div class="dn-float-meta">
                    <span class="dn-float-where">${where}#${note.index} · ${escapeHtml(note.name)}</span>
                    <span class="dn-check-actions">
                        ${actionButton('jump', 'dushnila-jump', T.goToMessage)}
                        ${fixButtons(note.index)}
                        ${actionButton('redo', 'dushnila-recheck', T.recheck)}
                        ${actionButton('cross', 'dushnila-dismiss', T.dismiss)}
                    </span>
                </div>
                <ul class="dn-issues">${items}</ul>
            </div>`;
    }).join('');
}

function openFloatPanel() {
    hasNewNotes = false;
    $('#dushnila_float_panel').prop('hidden', false);
    $('#dushnila_fab').attr('aria-expanded', 'true');
    renderFloat();
}

function closeFloatPanel() {
    $('#dushnila_float_panel').prop('hidden', true);
    $('#dushnila_fab').attr('aria-expanded', 'false');
}

function toggleFloatPanel() {
    floatPanelOpen() ? closeFloatPanel() : openFloatPanel();
}

// Ставим иконку, не выпуская за края окна.
function placeFab(left, top) {
    const fab = document.getElementById('dushnila_fab');
    const maxLeft = window.innerWidth - fab.offsetWidth - FAB_MARGIN;
    const maxTop = window.innerHeight - fab.offsetHeight - FAB_MARGIN;
    fab.style.left = `${Math.round(Math.min(Math.max(left, FAB_MARGIN), maxLeft))}px`;
    fab.style.top = `${Math.round(Math.min(Math.max(top, FAB_MARGIN), maxTop))}px`;
    if (floatPanelOpen()) positionFloatPanel();
}

// Размер и прозрачность — из настроек, через CSS-переменные.
function applyFabLook() {
    const fab = document.getElementById('dushnila_fab');
    if (!fab) return;
    const { fabSize, fabOpacity } = getSettings();
    fab.style.setProperty('--dn-fab-size', `${fabSize}px`);
    fab.style.setProperty('--dn-fab-opacity', String(fabOpacity / 100));
}

function placeFabFromSettings() {
    const fab = document.getElementById('dushnila_fab');
    const pos = getSettings().fabPos;
    if (pos) {
        placeFab(pos.x * window.innerWidth, pos.y * window.innerHeight);
    } else {
        // по умолчанию — справа внизу, над полем ввода
        placeFab(window.innerWidth - fab.offsetWidth - 24, window.innerHeight - fab.offsetHeight - 130);
    }
}

// Окошко открывается в ту сторону, где больше места.
function positionFloatPanel() {
    const panel = document.getElementById('dushnila_float_panel');
    const fab = document.getElementById('dushnila_fab').getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const toRight = fab.left + fab.width / 2 < window.innerWidth / 2;
    const below = fab.top + fab.height / 2 < window.innerHeight / 2;
    let left = toRight ? fab.left : fab.right - width;
    let top = below ? fab.bottom + 14 : fab.top - height - 14;
    left = Math.min(Math.max(left, FAB_MARGIN), window.innerWidth - width - FAB_MARGIN);
    top = Math.min(Math.max(top, FAB_MARGIN), window.innerHeight - height - FAB_MARGIN);
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
}

function addFloatingIcon() {
    $('body').append(`
        <button id="dushnila_fab" class="dn-fab" type="button" hidden aria-expanded="false" aria-controls="dushnila_float_panel">
            <span class="dn-fab-deco" aria-hidden="true"></span>
            ${icon('glasses')}
            <span class="dn-fab-badge" hidden></span>
        </button>
        <div id="dushnila_float_panel" class="dn-float-panel" hidden role="dialog" aria-label="${T.panelLabel}">
            <span class="dn-check-deco" aria-hidden="true"></span>
            <div class="dn-float-body dn-corners"></div>
        </div>`);

    const fab = document.getElementById('dushnila_fab');
    let drag = null;

    // Перетаскивание: мышью, пальцем или стилусом. Короткое касание — открыть окошко.
    fab.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        drag = { x: event.clientX, y: event.clientY, left: fab.offsetLeft, top: fab.offsetTop, moved: false };
        fab.setPointerCapture(event.pointerId);
    });
    fab.addEventListener('pointermove', event => {
        if (!drag) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        fab.classList.add('is-dragging');
        placeFab(drag.left + dx, drag.top + dy);
    });
    fab.addEventListener('pointerup', () => {
        if (!drag) return;
        const { moved } = drag;
        drag = null;
        fab.classList.remove('is-dragging');
        if (moved) {
            getSettings().fabPos = { x: fab.offsetLeft / window.innerWidth, y: fab.offsetTop / window.innerHeight };
            ctx().saveSettingsDebounced();
        } else {
            toggleFloatPanel();
        }
    });
    fab.addEventListener('pointercancel', () => {
        drag = null;
        fab.classList.remove('is-dragging');
    });
    // Enter / пробел на кнопке дают click без pointer-событий (detail === 0).
    fab.addEventListener('click', event => {
        if (event.detail === 0) toggleFloatPanel();
    });

    // Закрываем по Esc и по клику мимо окошка.
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && floatPanelOpen()) {
            closeFloatPanel();
            fab.focus();
        }
    });
    document.addEventListener('pointerdown', event => {
        if (floatPanelOpen() && !event.target.closest('#dushnila_float_panel, #dushnila_fab')) closeFloatPanel();
    });
    window.addEventListener('resize', placeFabFromSettings);

    applyFabLook();
    // Размер иконки известен только после показа — ставим её на место позже.
    requestAnimationFrame(placeFabFromSettings);
}

// ─── Экспорт рукописи ────────────────────────────────────────────────────

// Какие сообщения идут в рукопись — по настройкам экспорта.
function manuscriptMessages() {
    const settings = getSettings();
    return (ctx().chat ?? []).filter(message => {
        if (message.is_system && !settings.exportHidden) return false;
        if (message.is_user && !settings.exportUserMessages) return false;
        return Boolean(String(message.mes ?? '').trim());
    });
}

function buildManuscript(format = getSettings().exportFormat) {
    const { chat, name2, getCurrentChatId } = ctx();
    const settings = getSettings();
    const plain = format === 'txt';
    const included = new Set(manuscriptMessages());
    const title = name2 || getCurrentChatId() || T.manuscript;
    const lines = [plain ? title.toUpperCase() : `# ${title}`, ''];
    let number = 0;

    for (const message of chat) {
        const mark = message.extra?.dushnila;
        if (mark) {
            number++;
            const heading = T.chapterHeading(number, mark.title);
            lines.push(...(plain ? ['', heading, '─'.repeat(Math.min(heading.length, 40))] : [`## ${heading}`]), '');
        }
        if (!included.has(message)) continue;
        const text = String(message.mes).trim();
        const name = plain ? `${message.name}: ` : `**${message.name}:** `;
        lines.push(settings.exportNames ? name + text : text, '');
    }
    return lines.join('\n');
}

function manuscriptFileName() {
    return (ctx().getCurrentChatId() || 'manuscript').replace(/[\\/:*?"<>|]/g, '_');
}

function exportManuscript() {
    if (!ctx().chat?.length) {
        toastr.warning(T.chatEmpty);
        return;
    }
    const plain = getSettings().exportFormat === 'txt';
    const blob = new Blob([buildManuscript()], { type: `${plain ? 'text/plain' : 'text/markdown'};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${manuscriptFileName()}.${plain ? 'txt' : 'md'}`;
    a.click();
    URL.revokeObjectURL(url);
    toastr.success(T.manuscriptSaved);
}

async function copyManuscript() {
    if (!ctx().chat?.length) {
        toastr.warning(T.chatEmpty);
        return;
    }
    try {
        await navigator.clipboard.writeText(buildManuscript());
        toastr.success(T.studio.copied);
    } catch (error) {
        toastr.error(errorText(error));
    }
}

// ─── Поля настроек ───────────────────────────────────────────────────────
// Одни и те же настройки живут в панели расширений и в большом окне.
// Поле с data-dn-key="имя" само читает и пишет getSettings()[имя]
// (вложенные — через точку: "topics.timeline").

const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = value;
}

const field = {
    checkbox: (key, label) => `
        <label class="checkbox_label">
            <input type="checkbox" data-dn-key="${key}">
            <span>${label}</span>
        </label>`,
    select: (key, options, cls = '') => `
        <select class="text_pole ${cls}" data-dn-key="${key}">
            ${options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
        </select>`,
    range: (key, label, min, max, step, unit) => `
        <label class="dn-range">
            <span>${label}</span>
            <input type="range" min="${min}" max="${max}" step="${step}" data-dn-key="${key}" data-dn-type="number">
            <output data-dn-out="${key}" data-dn-unit="${unit}"></output>
        </label>`,
    number: (key, label, min, max, step) => `
        <label class="dn-number">
            <span>${label}</span>
            <input type="number" class="text_pole" min="${min}" max="${max}" step="${step}" data-dn-key="${key}" data-dn-type="number">
        </label>`,
};

// Готовые группы полей — чтобы панель и окно не расходились.
function checkModeFields() {
    const S = T.settings;
    return field.select('checkMode', [['off', S.modeOff], ['manual', S.modeManual], ['auto', S.modeAuto]])
        + `<div class="dn-hint">${S.checkHint}</div>`;
}

function connectionFields() {
    return `<select class="text_pole dn-profile-select" data-dn-key="profileId"></select>
        <div class="dn-hint dn-profile-hint"></div>`;
}

function fabFields() {
    const S = T.settings;
    return `<div class="dn-fab-settings">
            ${field.range('fabSize', S.fabSize, 30, 80, 2, 'px')}
            ${field.range('fabOpacity', S.fabOpacity, 15, 100, 5, '%')}
            <div class="dn-link" data-dn-action="fab-reset" role="button" tabindex="0">${S.fabReset}</div>
        </div>`;
}

function noteStyleField() {
    const S = T.settings;
    return field.select('noteStyle', [['float', S.noteFloat], ['inline', S.noteInline]]);
}

function lookFields() {
    const S = T.settings;
    return field.select('look', [['auto', S.lookAuto], ['cherry', 'Shadow Cherry'], ['zine', 'Petal Zine'],
        ['haunted', 'Haunted'], ['holy', 'Holy'], ['native', S.lookNative]])
        + '<div class="dn-hint dn-look-hint"></div>';
}

function exportFields() {
    const S = T.settings;
    return field.checkbox('exportUserMessages', S.exportUserMessages)
        + field.checkbox('exportNames', S.exportNames)
        + field.checkbox('exportHidden', S.exportHidden);
}

// Разложить значения настроек по всем полям (кроме того, что сейчас правят).
function syncControls(scope = document, except = null) {
    const settings = getSettings();
    $(scope).find('[data-dn-key]').each(function () {
        if (this === except) return;
        const value = getPath(settings, this.dataset.dnKey);
        if (this.type === 'checkbox') this.checked = Boolean(value);
        else this.value = String(value ?? '');
    });
    $(scope).find('[data-dn-out]').each(function () {
        this.textContent = `${getPath(settings, this.dataset.dnOut)}${this.dataset.dnUnit ?? ''}`;
    });
    applyBodyClasses();
}

// Что ещё сделать, когда настройка поменялась.
const settingEffects = {
    checkMode: () => renderFloat(),
    noteStyle: () => refresh(),
    fabSize: () => { applyFabLook(); placeFabFromSettings(); },
    fabOpacity: () => applyFabLook(),
};

function onControlChanged(event) {
    const el = event.target;
    const live = el.type === 'range' || el.type === 'number';
    if ((event.type === 'input') !== live) return; // range/number — на ходу, остальное — по change
    let value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.dnType === 'number') {
        value = Number(value);
        if (!Number.isFinite(value)) return;
    }
    const key = el.dataset.dnKey;
    setPath(getSettings(), key, value);
    ctx().saveSettingsDebounced();
    settingEffects[key]?.();
    syncControls(document, el);
}

// Список профилей перечитываем, когда их добавляют, меняют или удаляют.
function fillProfiles(scope = document) {
    const S = T.settings;
    const selected = getSettings().profileId;
    const profiles = availableProfiles().sort((a, b) => a.name.localeCompare(b.name));
    const missing = selected && !profiles.some(p => p.id === selected);

    $(scope).find('.dn-profile-select').each(function () {
        const select = $(this).empty().append(new Option(S.currentConnection, ''));
        if (profiles.length || missing) {
            const group = $('<optgroup>').attr('label', S.profiles);
            profiles.forEach(p => group.append(new Option(p.name, p.id)));
            if (missing) group.append(new Option(`⚠ ${selected}`, selected));
            select.append(group);
        }
        select.val(selected);
    });
    $(scope).find('.dn-profile-hint').text(connectionManager() ? S.connectionHint : S.noConnectionManager);
}

// ─── Панель в меню расширений ────────────────────────────────────────────
// Короткая: оглавление и главное. Всё остальное — в большом окне.

function addSettingsPanel() {
    const S = T.settings;
    const panel = $(`
        <div class="dushnila-settings">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b class="dn-title">${icon('glasses')} ${T.name}</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="dn-button dn-corners dn-open-studio" data-dn-action="studio" role="button" tabindex="0">
                        ${icon('glasses')} ${T.studio.open}
                    </div>

                    <div class="dn-section">${S.contents}</div>
                    <div id="dushnila_chapters" class="dn-toc dn-corners"></div>
                    ${field.checkbox('autoCanon', S.autoCanon)}

                    <div class="dn-section">${S.check}</div>
                    ${checkModeFields()}
                    ${noteStyleField()}
                    ${fabFields()}

                    <div class="dn-section">${S.connection}</div>
                    ${connectionFields()}

                    <div class="dn-section">${S.manuscript}</div>
                    ${exportFields()}
                    <div class="dn-button dn-corners" data-dn-action="export" role="button" tabindex="0">
                        ${icon('download')} ${S.download}
                    </div>

                    <div class="dn-section">${S.look}</div>
                    ${lookFields()}
                    <div class="dn-hint dn-more">${S.more}</div>
                </div>
            </div>
        </div>`);
    $('#extensions_settings2').append(panel);
    fillProfiles(panel);
    syncControls(panel);
}

// ─── Большое окно ────────────────────────────────────────────────────────
// Открывается из волшебной палочки и из панели расширений.

const STUDIO_TABS = ['chapters', 'notes', 'checker', 'manuscript', 'look'];
const studio = () => $('.dushnila-studio');

// Последнее «настоящее» сообщение: не системное, при желании — не от пользователя.
function lastMessageIndex({ skipUser = false } = {}) {
    const chat = ctx().chat ?? [];
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i].is_system) continue;
        if (skipUser && chat[i].is_user) continue;
        return i;
    }
    return -1;
}

function studioHtml() {
    const S = T.settings;
    const W = T.studio;
    const tabIcons = { chapters: 'book', notes: 'glasses', checker: 'spark', manuscript: 'scroll', look: 'quill' };
    const tabNames = { chapters: W.tabChapters, notes: W.tabNotes, checker: W.tabChecker, manuscript: W.tabManuscript, look: W.tabLook };
    const topics = TOPICS.map(topic => field.checkbox(`topics.${topic}`, W.topic[topic])).join('');

    return `
    <div class="dushnila-studio">
        <header class="dn-studio-head">
            <div class="dn-studio-kicker" data-dn-studio="story"></div>
            <div class="dn-studio-title">${icon('glasses')} ${T.name}</div>
            <div class="dn-studio-stats" data-dn-studio="stats"></div>
            <div class="dn-div-star" aria-hidden="true">✦</div>
        </header>

        <div class="dn-studio-actions">
            <div class="dn-button dn-corners dn-needs-check" data-dn-action="check-last" role="button" tabindex="0">${icon('glasses')} ${W.actCheck}</div>
            <div class="dn-button dn-corners dn-scan-button" data-dn-action="scan" role="button" tabindex="0">${icon('spark')} <span class="dn-scan-label">${W.scanButton}</span></div>
            <div class="dn-button dn-corners" data-dn-action="chapter-last" role="button" tabindex="0">${icon('book')} ${W.actChapter}</div>
            <div class="dn-button dn-corners" data-dn-action="export" role="button" tabindex="0">${icon('download')} ${W.actExport}</div>
        </div>

        <nav class="dn-tabs" role="tablist">
            ${STUDIO_TABS.map(tab => `
                <div class="dn-tab" role="tab" tabindex="0" data-dn-tab="${tab}">
                    ${icon(tabIcons[tab])}<span>${tabNames[tab]}</span>${tab === 'notes' ? '<sup class="dn-tab-count" data-dn-studio="note-count"></sup>' : ''}
                </div>`).join('')}
        </nav>

        <section class="dn-pane" data-dn-pane="chapters">
            <div class="dn-studio-chapters" data-dn-studio="chapters"></div>
            <div class="dn-pane-row">
                <div class="dn-link" data-dn-action="build-missing" role="button" tabindex="0">${icon('scroll')} ${W.buildMissing}</div>
            </div>
            ${field.checkbox('autoCanon', S.autoCanon)}

            <div class="dn-section">${W.split}</div>
            <div class="dn-hint">${W.splitHint}</div>
            <div class="dn-grid-2 dn-split-options">
                ${field.select('splitScope', [['rest', W.splitRest], ['all', W.splitAll]])}
                ${field.select('splitLength', [['short', W.splitShort], ['balanced', W.splitBalanced], ['long', W.splitLong]])}
            </div>
            <div class="dn-pane-row">
                <div class="dn-button dn-corners dn-split-button" data-dn-action="split" role="button" tabindex="0">${icon('spark')} ${W.splitButton}</div>
            </div>
        </section>

        <section class="dn-pane" data-dn-pane="notes">
            <div class="dn-scan-box">
                <div class="dn-scan-row">
                    ${field.select('scanScope', [['all', W.scanAll], ['last', W.scanLast]])}
                    <div class="dn-button dn-corners dn-scan-button" data-dn-action="scan" role="button" tabindex="0">${icon('spark')} <span class="dn-scan-label">${W.scanButton}</span></div>
                </div>
                <div class="dn-hint">${W.scanHint}</div>
            </div>
            <div class="dn-studio-notes" data-dn-studio="notes"></div>
            <div class="dn-pane-row">
                <div class="dn-link" data-dn-action="dismiss-all" role="button" tabindex="0">${icon('cross')} ${W.dismissAll}</div>
            </div>
        </section>

        <section class="dn-pane" data-dn-pane="checker">
            <div class="dn-grid-2">
                <div>
                    <div class="dn-section">${S.check}</div>
                    ${checkModeFields()}
                    <div class="dn-section">${W.strictness}</div>
                    ${field.select('strictness', [['gentle', W.gentle], ['normal', W.normal], ['pedantic', W.pedantic]])}
                    <div class="dn-section">${S.connection}</div>
                    ${connectionFields()}
                </div>
                <div>
                    <div class="dn-section">${W.topics}</div>
                    <div class="dn-topics">${topics}</div>
                    <div class="dn-section">${W.sources}</div>
                    ${field.checkbox('useCard', W.useCard)}
                    ${field.checkbox('usePersona', W.usePersona)}
                    <div class="dn-hint">${W.sourcesHint}</div>
                </div>
            </div>
            <div class="dn-section">${W.world}</div>
            <textarea class="text_pole dn-world" rows="5" data-dn-studio="world" placeholder="${escapeHtml(W.worldPlaceholder)}"></textarea>
            <div class="dn-hint" data-dn-studio="world-hint"></div>
            <div class="dn-section">${W.fine}</div>
            ${field.number('minWords', W.minWords, 0, 2000, 10)}
            ${field.number('checkLength', W.checkLength, 100, 4000, 50)}
        </section>

        <section class="dn-pane" data-dn-pane="manuscript">
            <div class="dn-studio-ms-stats" data-dn-studio="ms-stats"></div>
            ${exportFields()}
            <div class="dn-section">${W.format}</div>
            ${field.select('exportFormat', [['md', W.formatMd], ['txt', W.formatTxt]])}
            <div class="dn-pane-row">
                <div class="dn-button dn-corners" data-dn-action="export" role="button" tabindex="0">${icon('download')} ${S.download}</div>
                <div class="dn-button dn-corners" data-dn-action="copy" role="button" tabindex="0">${icon('scroll')} ${W.copy}</div>
            </div>
        </section>

        <section class="dn-pane" data-dn-pane="look">
            <div class="dn-section">${S.look}</div>
            ${lookFields()}
            <div class="dn-section">${S.icon}</div>
            ${noteStyleField()}
            ${fabFields()}
        </section>
    </div>`;
}

function selectStudioTab(tab) {
    if (!STUDIO_TABS.includes(tab)) tab = 'chapters';
    getSettings().studioTab = tab;
    ctx().saveSettingsDebounced();
    studio().find('[data-dn-tab]').each(function () {
        const active = this.dataset.dnTab === tab;
        this.classList.toggle('is-active', active);
        this.setAttribute('aria-selected', String(active));
    });
    studio().find('[data-dn-pane]').each(function () { this.hidden = this.dataset.dnPane !== tab; });
}

function studioChapterHtml(c, isLast) {
    const W = T.studio;
    let canonButtons;
    if (busyCanon.has(c.index)) {
        canonButtons = `<span class="dn-act dn-busy" title="${T.canonBusy}">${icon('spark')}</span>`;
    } else if (c.canon) {
        canonButtons = actionButton('scroll', 'dushnila-canon-edit dn-has-canon', T.openCanon)
            + actionButton('redo', 'dushnila-canon-build', T.rebuildCanon);
    } else {
        canonButtons = actionButton('scroll', 'dushnila-canon-build', T.buildCanon);
    }
    const summary = c.canon?.summary?.trim();
    const short = summary && summary.length > 220 ? summary.slice(0, 220).replace(/\s+\S*$/, '') + '…' : summary;
    return `
        <div class="dn-sc ${isLast ? 'is-current' : ''}" data-index="${c.index}">
            <div class="dn-sc-head">
                <span class="dn-toc-num">${toRoman(c.number)}.</span>
                <span class="dushnila-chapter-jump" role="button" tabindex="0" title="${T.goToChapter}">${escapeHtml(c.title)}</span>
                <span class="dn-toc-leader"></span>
                <span class="dn-toc-words">${formatNumber(c.words)}</span>
                <span class="dn-sc-actions">
                    ${canonButtons}
                    ${actionButton('quill', 'dushnila-rename', T.rename)}
                    ${actionButton('cross', 'dushnila-remove', T.removeChapter)}
                </span>
            </div>
            <div class="dn-sc-summary ${short ? '' : 'is-empty'}">${short ? escapeHtml(short) : W.noCanon}</div>
        </div>`;
}

// Перерисовать живые части окна: главы, заметки, счётчики. Поля настроек не трогаем.
function renderStudio() {
    const root = studio();
    if (!root.length) return;
    const W = T.studio;
    const hasChat = Boolean(ctx().getCurrentChatId());
    const chapters = getChapters();
    const notes = collectNotes();
    const issueCount = notes.reduce((sum, n) => sum + n.issues.length, 0);
    const words = (ctx().chat ?? []).reduce((sum, m) => sum + (m.is_system ? 0 : countWords(m.mes)), 0);
    const part = name => root.find(`[data-dn-studio="${name}"]`);

    part('story').text(hasChat ? (ctx().name2 || ctx().getCurrentChatId()) : W.noChat);
    part('stats').text(hasChat ? W.stats(chapters.length, words, T.issues(issueCount)) : '');
    part('note-count').text(notes.length || '');

    part('chapters').html(chapters.length
        ? chapters.map((c, i) => studioChapterHtml(c, i === chapters.length - 1)).join('')
        : `<div class="dn-empty">${T.tocEmpty(icon('book'))}</div>`);

    const busy = busyCheck.size ? `<div class="dn-float-busy">${icon('spark')} ${T.reading}</div>` : '';
    part('notes').html(reminderHtml() + busy + (notes.length ? noteEntriesHtml(notes) : `<div class="dn-empty">${T.floatEmpty}</div>`));

    const msWords = manuscriptMessages().reduce((sum, m) => sum + countWords(m.mes), 0);
    part('ms-stats').text(W.msStats(chapters.length, msWords, Math.max(1, Math.round(msWords / (LANG === 'ru' ? 180 : 230)))));

    root.find('[data-dn-action="split"]').toggleClass('is-busy', splitting);
    root.find('.dn-scan-button').toggleClass('is-running', scan.running);
    root.find('.dn-scan-label').text(scan.running ? W.scanStop(scan.part, scan.total) : W.scanButton);

    const world = part('world');
    if (!world.is(':focus')) world.val(worldNotes());
    world.prop('disabled', !hasChat);
    part('world-hint').text(hasChat ? W.worldHint : W.worldNoChat);
}

async function openStudio() {
    if (studio().length) return;
    const root = $(studioHtml());
    fillProfiles(root);
    syncControls(root);

    root.on('click', '[data-dn-tab]', function () { selectStudioTab(this.dataset.dnTab); });
    root.on('input', '[data-dn-studio="world"]', function () {
        const meta = ctx().chatMetadata;
        if (!meta || !ctx().getCurrentChatId()) return;
        meta.dushnila_world = this.value;
        ctx().saveMetadataDebounced();
    });

    const { callGenericPopup, POPUP_TYPE } = ctx();
    const closed = callGenericPopup(root, POPUP_TYPE.TEXT, '', {
        wide: true, large: true, allowVerticalScrolling: true, leftAlign: true, okButton: T.close,
    });
    renderStudio();
    selectStudioTab(getSettings().studioTab);
    await closed;
}

function closeStudio() {
    studio().closest('dialog').find('.popup-button-ok').trigger('click');
}

async function buildMissingCanons() {
    const chapters = getChapters();
    // последняя глава ещё пишется — её канон составим, когда начнётся следующая
    const missing = chapters.slice(0, -1).filter(c => !c.canon);
    if (!missing.length) {
        toastr.info(T.studio.nothingMissing);
        return;
    }
    for (const chapter of missing) await buildCanon(chapter.index);
}

async function dismissAllNotes() {
    const notes = collectNotes();
    if (!notes.length) return;
    notes.forEach(note => delete ctx().chat[note.index].extra.dushnila_check);
    await ctx().saveChat();
    refresh();
}

const studioActions = {
    'studio': () => openStudio(),
    'check-last': () => {
        const index = lastMessageIndex({ skipUser: true });
        index < 0 ? toastr.info(T.nothingToCheck) : checkMessage(index);
    },
    'chapter-last': () => {
        const index = lastMessageIndex();
        index < 0 ? toastr.info(T.chatEmpty) : markChapter(index);
    },
    'export': () => exportManuscript(),
    'copy': () => copyManuscript(),
    'build-missing': () => buildMissingCanons(),
    'split': () => suggestChapters(),
    'scan': () => scanStory(),
    'dismiss-all': () => dismissAllNotes(),
    'fab-reset': () => {
        getSettings().fabPos = null;
        placeFabFromSettings();
        ctx().saveSettingsDebounced();
    },
};

// ─── Волшебная палочка ───────────────────────────────────────────────────

function addWandItem() {
    $('#extensionsMenu').append(`
        <div id="dushnila_wand_container" class="extension_container">
            <div id="dushnila_wand" class="list-group-item flex-container flexGap5 dn-wand-item" tabindex="0" data-dn-action="studio">
                <div class="extensionsMenuExtensionButton">${icon('glasses')}</div>
                <span>${T.name}</span>
            </div>
        </div>`);
}

// ─── Кнопки в меню сообщения ─────────────────────────────────────────────

function addMessageButtons() {
    const buttons = `
        <div class="mes_button dushnila-mark" title="${T.markButton}"></div>
        <div class="mes_button dushnila-check-btn" title="${T.checkButton}"></div>`;
    // Шаблон — для новых сообщений, #chat — для уже показанных.
    $('#message_template .extraMesButtons').prepend(buttons);
    $('#chat .mes .extraMesButtons').each(function () {
        if (!$(this).find('.dushnila-mark').length) $(this).prepend(buttons);
    });
}

// ─── Запуск ──────────────────────────────────────────────────────────────

jQuery(() => {
    addSettingsPanel();
    addMessageButtons();
    addWandItem();
    addFloatingIcon();
    applyBodyClasses();
    watchThemeChanges();

    // Номер сообщения: из заметки в окошке иконки или из самого сообщения в чате.
    const mesIndex = el => {
        const entry = $(el).closest('.dn-float-entry');
        return Number(entry.length ? entry.data('index') : $(el).closest('.mes').attr('mesid'));
    };
    const dividerIndex = el => Number($(el).closest('.dushnila-divider, .dn-sc').data('index'));
    const chapterIndex = el => Number($(el).closest('.dushnila-chapter, .dn-sc').data('index'));
    // Переход к сообщению из большого окна: окно сначала закрываем, иначе чат не видно.
    const leaveStudio = el => { if ($(el).closest('.dushnila-studio').length) closeStudio(); };

    $(document).on('click', '.dushnila-mark', function () { markChapter(mesIndex(this)); });
    $(document).on('click', '.dushnila-check-btn, .dushnila-recheck', function () { checkMessage(mesIndex(this)); });
    $(document).on('click', '.dushnila-dismiss', function () { dismissCheck(mesIndex(this)); });
    $(document).on('click', '.dushnila-fix', function () { fixMessage(mesIndex(this)); });
    $(document).on('click', '.dushnila-remind', function () { remindModel(mesIndex(this)); });
    $(document).on('click', '.dushnila-reminder-cancel', cancelReminder);
    $(document).on('click', '.dushnila-float-close', closeFloatPanel);
    $(document).on('click', '.dushnila-jump', function () {
        leaveStudio(this);
        jumpTo(mesIndex(this));
        if (window.innerWidth < 700) closeFloatPanel(); // на телефоне окошко загораживает чат
    });
    $(document).on('click', '.dushnila-rename', function () { markChapter(dividerIndex(this)); });
    $(document).on('click', '.dushnila-remove', function () { removeChapter(dividerIndex(this)); });
    $(document).on('click', '.dushnila-chapter-jump', function () {
        leaveStudio(this);
        jumpTo(chapterIndex(this));
    });
    $(document).on('click', '.dushnila-canon-build', function () { buildCanon(chapterIndex(this)); });
    $(document).on('click', '.dushnila-canon-edit', function () { editCanon(chapterIndex(this)); });

    // Наши кнопки-иконки нажимаются и с клавиатуры (Enter / пробел).
    $(document).on('click', '[data-dn-action]', function () { studioActions[this.dataset.dnAction]?.(); });
    $(document).on('input change', '[data-dn-key]', onControlChanged);

    $(document).on('keydown', '.dn-act, .dushnila-chapter-jump, [data-dn-action], [data-dn-tab]', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            this.click();
        }
    });

    const { eventSource, eventTypes } = ctx();
    eventSource.on(eventTypes.MESSAGE_RECEIVED, onMessageReceived);
    eventSource.on(eventTypes.MESSAGE_RECEIVED, onReplyForReminder);
    eventSource.on(eventTypes.CHAT_CHANGED, applyReminder);
    [eventTypes.CONNECTION_PROFILE_CREATED, eventTypes.CONNECTION_PROFILE_DELETED, eventTypes.CONNECTION_PROFILE_UPDATED,
        eventTypes.CONNECTION_PROFILE_LOADED]
        .filter(Boolean)
        .forEach(type => eventSource.on(type, () => setTimeout(() => { fillProfiles(); syncControls(); }, 0)));
    [
        eventTypes.CHAT_CHANGED,
        eventTypes.MORE_MESSAGES_LOADED,
        eventTypes.MESSAGE_DELETED,
        eventTypes.MESSAGE_EDITED,
        eventTypes.MESSAGE_SWIPED,
        eventTypes.USER_MESSAGE_RENDERED,
        eventTypes.CHARACTER_MESSAGE_RENDERED,
    ].forEach(type => eventSource.on(type, refresh));

    applyReminder();
    refresh();
});
