# Well, Actually 🤓

*In Russian: **Душнила**.*

A [SillyTavern](https://github.com/SillyTavern/SillyTavern) extension for people who write stories and build worlds.
It splits your story into chapters, assembles a manuscript and catches continuity slips: *"well, actually, her eyes were green in chapter one."*

![Chapters in four looks](docs/looks-chapters.png)

## Features

### 📖 Chapters & manuscript
- Start a chapter at any message with the book button in the message menu (⋯).
- Chapters show up in the chat like in a book: "Chapter II" and a title.
- The table of contents shows word counts for each chapter. Click a chapter to jump to it.
- **Manuscript export** to Markdown: chapter headings and clean text without swipes. You choose whether to include your own messages and whether to prefix lines with names.

### 📜 Chapter canon
When a new chapter starts, the model writes a summary of the previous one and a list of established facts: names, looks, places, injuries, timeline, who knows what.
You can open the canon and edit it by hand to add anything the model missed.

### 👓 Continuity check
New messages are checked against the canon of earlier chapters, the text of the current chapter and the character card.
- Pick a mode: **manual** (the glasses button in the message menu) or **automatic** after every reply.
- Notes go to a **floating icon**: drag it anywhere, it shows the number of messages with issues, and a click opens all notes. You can also show notes right under the message.
- If a message is edited or swiped, its old note disappears on its own.
- Set the floating icon's **size** and **opacity when idle** in the settings.
- **Connection**: checks and chapter summaries can use the chat's current connection or any **Connection Manager profile**, for example a fast and cheap model.

### 🪄 Magic wand
The wand menu next to the chat input has quick actions: check the last reply, open the notes, start a chapter at the last message, download the manuscript.

![Floating icon and notes](docs/looks-float.png)

### 🎨 Looks
The extension dresses up to match your theme:

| Look | Mood |
|---|---|
| **Shadow Cherry** | dusty rose and porcelain, serifs, bracket corners |
| **Petal Zine** | torn photocopy paper, tape, footnotes ⁽¹⁾ |
| **Haunted** | gothic: halos, arches, fading dots |
| **Holy** | the same gothic, but light: pearl and lilac |
| **Your theme** | the colors and fonts of your current SillyTavern theme |

In **Auto** mode it detects which theme is on and switches to match.

### 🌐 Language
The interface follows SillyTavern's own language setting (**User Settings → UI Language**): Russian for Russian, English for everything else. SillyTavern reloads the page when you change the language, and the extension switches with it.
The model always answers in the language your story is written in.

## Installation

1. In SillyTavern open **Extensions** (the cubes icon) → **Install extension**.
2. Paste this repository's URL:
   ```
   https://github.com/kkyanlx/SillyTavern-WellActually
   ```
3. Reload the page. A **Well, Actually** section appears in the extensions menu.

Or by hand: download the repository and put the folder in `SillyTavern/data/default-user/extensions/`.

## Good to know

- **Every check and every chapter summary is a separate request to the model**, through the same connection as the chat. Automatic mode roughly doubles the number of requests.
- Chapters, canon and notes are stored in the chat itself, alongside the messages.
- The looks' fonts load from Google Fonts.

## License

[MIT](LICENSE)

---

<details>
<summary>По-русски</summary>

**Душнила** — расширение для SillyTavern для тех, кто пишет истории и придумывает миры. Размечает историю на главы, собирает рукопись и ловит нестыковки: «вообще-то, в первой главе у неё были зелёные глаза».

- **Главы.** Глава начинается с любого сообщения: кнопка с книжкой в меню сообщения (⋯). В чате главы оформлены как в книге, в оглавлении видно число слов, а рукопись выгружается в Markdown.
- **Канон главы.** Когда начинается новая глава, Душнила составляет краткое содержание предыдущей и список фактов. Канон можно поправить вручную.
- **Проверка на нестыковки.** Новое сообщение сверяется с каноном, текущей главой и карточкой персонажа: по кнопке или автоматически после каждого ответа. Замечания собираются в летающей иконке (её можно перетащить, у неё настраиваются размер и прозрачность) или показываются под сообщением.
- **Подключение.** Проверки можно отдать текущему подключению чата или любому профилю из Connection Manager, например быстрой и дешёвой модели.
- **Волшебная палочка.** В меню палочки у поля ввода есть быстрые действия: проверить последний ответ, открыть заметки, начать главу, скачать рукопись.
- **Образы:** Shadow Cherry, Petal Zine, Haunted, Holy или цвета текущей темы. В режиме «Авто» Душнила сама узнаёт, какая тема включена.
- **Язык** интерфейса берётся из настроек SillyTavern (**User Settings → UI Language**): при русском — по-русски, при любом другом — по-английски.

Установка: **Extensions → Install extension** и ссылка на этот репозиторий. Каждая проверка и каждый конспект главы — отдельный запрос к модели.

</details>
