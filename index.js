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
        wandCheck: 'Душнила, проверь последний ответ',
        wandChapter: 'Начать главу с последнего сообщения',
        wandNotes: 'Заметки Душнилы',
        wandExport: 'Скачать рукопись',
        nothingToCheck: 'Пока нечего проверять.',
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
        wandCheck: 'Well, actually? Check the last reply',
        wandChapter: 'Start a chapter at the last message',
        wandNotes: 'Well, Actually notes',
        wandExport: 'Download manuscript',
        nothingToCheck: 'Nothing to check yet.',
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
        },
    },
};

const T = STRINGS[LANG];
const LOG = '[Well, Actually]';

function getSettings() {
    const all = ctx().extensionSettings;
    all[MODULE] = Object.assign({}, defaultSettings, all[MODULE]);
    const settings = all[MODULE];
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

const CHECK_PROMPT = `Compare the NEW PASSAGE with the character card, the canon of previous chapters and the recent story.
Report only clear contradictions with facts established earlier: appearance, names, ages, relationships, locations, possessions, injuries, timeline, rules of the world, who knows what.
Do NOT report: style issues, new information that does not conflict with anything, deliberate plot twists, lies told by characters, or changes the text itself explains.

If there are no contradictions, answer with exactly: OK
Otherwise list each contradiction on its own line starting with "- ", in the form: what the passage says — what was established earlier and where. Write in the same language as the story. Plain text only: no markdown, no bold or italics. No other text.`;

function buildCheckPrompt(index) {
    const { chat, getCharacterCardFields } = ctx();
    const budget = charBudget();
    const message = chat[index];
    const chapters = getChapters();
    const current = chapters.filter(c => c.index <= index).pop();

    let card = '';
    try {
        const fields = getCharacterCardFields();
        card = [fields.description, fields.personality, fields.scenario].filter(Boolean).join('\n\n');
    } catch { /* в групповых чатах и без персонажа карточки может не быть */ }

    const canon = chapters
        .filter(c => c.index < index && c.canon && c !== current)
        .map(c => `Chapter ${c.number} "${c.title}":\n${c.canon.summary}\n${c.canon.facts}`)
        .join('\n\n');

    // Свежий текст: с начала текущей главы (или последние сообщения, если глав нет).
    const from = current ? current.index : Math.max(0, index - 40);
    const recent = messagesText(from, index);

    return [
        CHECK_PROMPT,
        `=== CHARACTER CARD ===\n${cutStart(card, budget * 0.15) || '(none)'}`,
        `=== CANON OF PREVIOUS CHAPTERS ===\n${cutStart(canon, budget * 0.35) || '(none)'}`,
        `=== RECENT STORY ===\n${cutStart(recent, budget * 0.4) || '(none)'}`,
        `=== NEW PASSAGE (by ${message.name}) ===\n${message.mes}`,
    ].join('\n\n');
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
        const raw = await askModel(CHECK_SYSTEM, buildCheckPrompt(index), 600);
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

function onMessageReceived(index, type) {
    if (getSettings().checkMode !== 'auto') return;
    if (['first_message', 'impersonate', 'command'].includes(type)) return;
    const message = ctx().chat[index];
    if (!message || message.is_user || message.is_system) return;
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
                        ${actions}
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
    $('#dushnila_look_hint').text(settings.look === 'auto' ? T.lookNow(LOOK_NAMES[look]) : '');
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
    fab.toggleClass('is-busy', busyCheck.size > 0);
    fab.toggleClass('has-notes', count > 0);
    fab.toggleClass('has-new', hasNewNotes && count > 0);
    fab.find('.dn-fab-badge').text(count).prop('hidden', count === 0);
    fab.attr('title', busyCheck.size ? T.readingShort : count ? T.fabNotes(count) : T.fabClean);

    if (floatPanelOpen()) renderFloatPanel(notes);
}

function renderFloatPanel(notes = collectNotes()) {
    const body = $('#dushnila_float_panel .dn-float-body');
    const busy = busyCheck.size
        ? `<div class="dn-float-busy">${icon('spark')} ${T.reading}</div>` : '';

    const entries = notes.map(note => {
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
                        ${actionButton('redo', 'dushnila-recheck', T.recheck)}
                        ${actionButton('cross', 'dushnila-dismiss', T.dismiss)}
                    </span>
                </div>
                <ul class="dn-issues">${items}</ul>
            </div>`;
    }).join('');

    const empty = notes.length ? '' : `<div class="dn-empty">${T.floatEmpty}</div>`;
    const count = T.issues(notes.reduce((sum, n) => sum + n.issues.length, 0));

    body.html(`
        <div class="dn-check-head">
            ${icon('glasses')}
            <span class="dn-check-title">${T.noteHead}</span>
            ${notes.length ? `<span class="dn-check-count">· ${count}</span>` : ''}
            <span class="dn-check-actions">${actionButton('cross', 'dushnila-float-close', T.close)}</span>
        </div>
        ${busy}${empty}
        <div class="dn-float-list">${entries}</div>`);
    positionFloatPanel();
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

function buildManuscript() {
    const { chat, name2, getCurrentChatId } = ctx();
    const settings = getSettings();
    const lines = [`# ${name2 || getCurrentChatId() || T.manuscript}`, ''];
    let number = 0;

    for (const message of chat) {
        const mark = message.extra?.dushnila;
        if (mark) {
            number++;
            lines.push(`## ${T.chapterHeading(number, mark.title)}`, '');
        }
        if (message.is_system && !settings.exportHidden) continue;
        if (message.is_user && !settings.exportUserMessages) continue;

        const text = String(message.mes ?? '').trim();
        if (!text) continue;
        lines.push(settings.exportNames ? `**${message.name}:** ${text}` : text, '');
    }
    return lines.join('\n');
}

function exportManuscript() {
    if (!ctx().chat?.length) {
        toastr.warning(T.chatEmpty);
        return;
    }
    const text = buildManuscript();
    const name = (ctx().getCurrentChatId() || 'manuscript').replace(/[\\/:*?"<>|]/g, '_');
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toastr.success(T.manuscriptSaved);
}

// ─── Панель в меню расширений ────────────────────────────────────────────

function addSettingsPanel() {
    const settings = getSettings();
    const S = T.settings;
    const checkbox = (key, label) => `
        <label class="checkbox_label">
            <input type="checkbox" data-dushnila-setting="${key}" ${settings[key] ? 'checked' : ''}>
            <span>${label}</span>
        </label>`;

    $('#extensions_settings2').append(`
        <div class="dushnila-settings">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b class="dn-title">${icon('glasses')} ${T.name}</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="dn-section">${S.contents}</div>
                    <div id="dushnila_chapters" class="dn-toc dn-corners"></div>
                    ${checkbox('autoCanon', S.autoCanon)}

                    <div class="dn-section">${S.check}</div>
                    <select id="dushnila_check_mode" class="text_pole">
                        <option value="off">${S.modeOff}</option>
                        <option value="manual">${S.modeManual}</option>
                        <option value="auto">${S.modeAuto}</option>
                    </select>
                    <div class="dn-hint">${S.checkHint}</div>
                    <select id="dushnila_note_style" class="text_pole">
                        <option value="float">${S.noteFloat}</option>
                        <option value="inline">${S.noteInline}</option>
                    </select>
                    <div id="dushnila_fab_settings" class="dn-fab-settings">
                        <label class="dn-range">
                            <span>${S.fabSize}</span>
                            <input id="dushnila_fab_size" type="range" min="30" max="80" step="2">
                            <output id="dushnila_fab_size_value"></output>
                        </label>
                        <label class="dn-range">
                            <span>${S.fabOpacity}</span>
                            <input id="dushnila_fab_opacity" type="range" min="15" max="100" step="5">
                            <output id="dushnila_fab_opacity_value"></output>
                        </label>
                        <div id="dushnila_fab_reset" class="dn-link" role="button" tabindex="0">${S.fabReset}</div>
                    </div>

                    <div class="dn-section">${S.connection}</div>
                    <select id="dushnila_profile" class="text_pole"></select>
                    <div id="dushnila_profile_hint" class="dn-hint"></div>

                    <div class="dn-section">${S.manuscript}</div>
                    ${checkbox('exportUserMessages', S.exportUserMessages)}
                    ${checkbox('exportNames', S.exportNames)}
                    ${checkbox('exportHidden', S.exportHidden)}
                    <div id="dushnila_export" class="dn-button dn-corners" role="button" tabindex="0">
                        ${icon('download')} ${S.download}
                    </div>

                    <div class="dn-section">${S.look}</div>
                    <select id="dushnila_look" class="text_pole">
                        <option value="auto">${S.lookAuto}</option>
                        <option value="cherry">Shadow Cherry</option>
                        <option value="zine">Petal Zine</option>
                        <option value="haunted">Haunted</option>
                        <option value="holy">Holy</option>
                        <option value="native">${S.lookNative}</option>
                    </select>
                    <div id="dushnila_look_hint" class="dn-hint"></div>
                </div>
            </div>
        </div>`);

    $('[data-dushnila-setting]').on('change', function () {
        getSettings()[this.dataset.dushnilaSetting] = this.checked;
        ctx().saveSettingsDebounced();
    });
    $('#dushnila_check_mode').val(settings.checkMode).on('change', function () {
        getSettings().checkMode = this.value;
        ctx().saveSettingsDebounced();
        applyBodyClasses();
        renderFloat();
    });
    $('#dushnila_note_style').val(settings.noteStyle).on('change', function () {
        getSettings().noteStyle = this.value;
        ctx().saveSettingsDebounced();
        applyBodyClasses();
        refresh();
    });

    // Летающая иконка: размер, прозрачность, «вернуть на место»
    const showRangeValues = () => {
        const { fabSize, fabOpacity } = getSettings();
        $('#dushnila_fab_size_value').text(`${fabSize}px`);
        $('#dushnila_fab_opacity_value').text(`${fabOpacity}%`);
    };
    $('#dushnila_fab_size').val(settings.fabSize).on('input', function () {
        getSettings().fabSize = Number(this.value);
        applyFabLook();
        placeFabFromSettings();
        showRangeValues();
        ctx().saveSettingsDebounced();
    });
    $('#dushnila_fab_opacity').val(settings.fabOpacity).on('input', function () {
        getSettings().fabOpacity = Number(this.value);
        applyFabLook();
        showRangeValues();
        ctx().saveSettingsDebounced();
    });
    $('#dushnila_fab_reset').on('click', () => {
        getSettings().fabPos = null;
        placeFabFromSettings();
        ctx().saveSettingsDebounced();
    });
    showRangeValues();

    // Подключение
    fillProfiles();
    $('#dushnila_profile').on('change', function () {
        getSettings().profileId = this.value;
        ctx().saveSettingsDebounced();
    });
    $('#dushnila_look').val(settings.look).on('change', function () {
        getSettings().look = this.value;
        ctx().saveSettingsDebounced();
        applyBodyClasses();
    });
    $('#dushnila_export').on('click', exportManuscript);
}

// Список профилей перечитываем, когда их добавляют, меняют или удаляют.
function fillProfiles() {
    const select = $('#dushnila_profile');
    if (!select.length) return;
    const S = T.settings;
    const settings = getSettings();
    const profiles = availableProfiles().sort((a, b) => a.name.localeCompare(b.name));
    const selected = settings.profileId;
    const missing = selected && !profiles.some(p => p.id === selected);

    select.empty().append(new Option(S.currentConnection, ''));
    if (profiles.length || missing) {
        const group = $('<optgroup>').attr('label', S.profiles);
        profiles.forEach(p => group.append(new Option(p.name, p.id)));
        if (missing) group.append(new Option(`⚠ ${selected}`, selected));
        select.append(group);
    }
    select.val(selected);
    $('#dushnila_profile_hint').text(connectionManager() ? S.connectionHint : S.noConnectionManager);
}

// ─── Волшебная палочка ───────────────────────────────────────────────────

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

function showNotes() {
    if (getSettings().noteStyle === 'float' && fabVisible()) {
        openFloatPanel();
        return;
    }
    const latest = collectNotes()[0];
    latest ? jumpTo(latest.index) : toastr.info(T.noNotes);
}

function addWandItems() {
    const item = (id, iconName, label) => `
        <div id="${id}" class="list-group-item flex-container flexGap5 dn-wand-item" tabindex="0">
            <div class="extensionsMenuExtensionButton">${icon(iconName)}</div>
            <span>${label}</span>
        </div>`;
    $('#extensionsMenu').append(`
        <div id="dushnila_wand_container" class="extension_container">
            ${item('dushnila_wand_check', 'glasses', T.wandCheck)}
            ${item('dushnila_wand_notes', 'scroll', T.wandNotes)}
            ${item('dushnila_wand_chapter', 'book', T.wandChapter)}
            ${item('dushnila_wand_export', 'download', T.wandExport)}
        </div>`);

    $('#dushnila_wand_check').on('click', () => {
        const index = lastMessageIndex({ skipUser: true });
        index < 0 ? toastr.info(T.nothingToCheck) : checkMessage(index);
    });
    $('#dushnila_wand_notes').on('click', showNotes);
    $('#dushnila_wand_chapter').on('click', () => {
        const index = lastMessageIndex();
        if (index >= 0) markChapter(index);
    });
    $('#dushnila_wand_export').on('click', exportManuscript);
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
    addWandItems();
    addFloatingIcon();
    applyBodyClasses();
    watchThemeChanges();

    // Номер сообщения: из заметки в окошке иконки или из самого сообщения в чате.
    const mesIndex = el => {
        const entry = $(el).closest('.dn-float-entry');
        return Number(entry.length ? entry.data('index') : $(el).closest('.mes').attr('mesid'));
    };
    const dividerIndex = el => Number($(el).closest('.dushnila-divider').data('index'));
    const chapterIndex = el => Number($(el).closest('.dushnila-chapter').data('index'));

    $(document).on('click', '.dushnila-mark', function () { markChapter(mesIndex(this)); });
    $(document).on('click', '.dushnila-check-btn, .dushnila-recheck', function () { checkMessage(mesIndex(this)); });
    $(document).on('click', '.dushnila-dismiss', function () { dismissCheck(mesIndex(this)); });
    $(document).on('click', '.dushnila-float-close', closeFloatPanel);
    $(document).on('click', '.dushnila-jump', function () {
        jumpTo(mesIndex(this));
        if (window.innerWidth < 700) closeFloatPanel(); // на телефоне окошко загораживает чат
    });
    $(document).on('click', '.dushnila-rename', function () { markChapter(dividerIndex(this)); });
    $(document).on('click', '.dushnila-remove', function () { removeChapter(dividerIndex(this)); });
    $(document).on('click', '.dushnila-chapter-jump', function () { jumpTo(chapterIndex(this)); });
    $(document).on('click', '.dushnila-canon-build', function () { buildCanon(chapterIndex(this)); });
    $(document).on('click', '.dushnila-canon-edit', function () { editCanon(chapterIndex(this)); });

    // Наши кнопки-иконки нажимаются и с клавиатуры (Enter / пробел).
    $(document).on('keydown', '.dn-act, .dushnila-chapter-jump, #dushnila_export, #dushnila_fab_reset, .dn-wand-item', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            this.click();
        }
    });

    const { eventSource, eventTypes } = ctx();
    eventSource.on(eventTypes.MESSAGE_RECEIVED, onMessageReceived);
    [eventTypes.CONNECTION_PROFILE_CREATED, eventTypes.CONNECTION_PROFILE_DELETED, eventTypes.CONNECTION_PROFILE_UPDATED,
        eventTypes.CONNECTION_PROFILE_LOADED]
        .filter(Boolean)
        .forEach(type => eventSource.on(type, () => setTimeout(fillProfiles, 0)));
    [
        eventTypes.CHAT_CHANGED,
        eventTypes.MORE_MESSAGES_LOADED,
        eventTypes.MESSAGE_DELETED,
        eventTypes.MESSAGE_EDITED,
        eventTypes.MESSAGE_SWIPED,
        eventTypes.USER_MESSAGE_RENDERED,
        eventTypes.CHARACTER_MESSAGE_RENDERED,
    ].forEach(type => eventSource.on(type, refresh));

    refresh();
});
