# ✧ Starlight Constellations — Master TODO

Единая очередь разработки. Базовая точка: First Light v0.0.1; требования зафиксированы 2026-12-06. Это рабочий список, а не ещё одна независимая спецификация.

Источники: [Roadmap](ROADMAP.md), [Development Roadmap](docs/DEVELOPMENT-ROADMAP.md), [Core Requirements C01–C11](docs/CORE-REQUIREMENTS.md), [Native Mechanics 01–15](docs/NATIVE-MECHANICS.md), [UI Reference](design/reference/README.md). При расхождении сохранять полный утверждённый scope, явно согласовывать изменения. Никакая строка в этом TODO не отменяет более детальные acceptance criteria исходных документов.

## 00 — Стартовая точка

- [x] F00.1 Репозиторий, принципы, архитектурный README.
- [x] F00.2 First Light v0.0.1: локальный read-only JSONL reader, byte-offset worker, виртуальное окно до 40 карточек, кеш до 96 записей после рендера, начало/конец/прыжок, story/raw, временные swipe previews.
- [x] F00.3 Синтетические проверки окон на 300/1000/3000/10000 записей (27 проверок базовой логики); конфигурация CI.
- [x] F00.4 Roadmap, технический roadmap, 11 core requirements, 15 обязательных нативных механик.
- [x] F00.5 Оригинальный CSS-референс с авторством, Appearance Studio, Opening Drop Cap.
- [x] F00.6 Актуальный CI и воспроизводимый Windows smoke проверены: P09.2, run 47727308217, core/browser/windows-smoke — success (2026-12-07). Реальный Android отдельно FL13/BE05.
- [ ] F00.7 Создать регрессионные фикстуры без личных данных и единый формат test reports.
- [ ] F00.8 Уточнить ADR по границам Reader/Storage/Prompt/Provider/Modules/UI, форматам ревизий, модели угроз; не выбирать тяжёлый стек до измерений.

**Текущее состояние (2026-12-07):** функциональная dev-реализация до P09.2, включая рабочие истории, генерацию и память. Реальные Android FPS, recovery/large-history gates, полная совместимость и миграция ещё не доказаны.

## Functional release packages

[Release packages P01–P12](docs/RELEASE-PACKAGES.md) — owner-approved delivery cadence: coherent feature releases instead of mini updates. All original task IDs and acceptance gates remain in force.

## Current checkpoint — 2026-12-07

**Active branch:** `dev/first-light-0.0.2`. Latest fully verified implementation: P09.2 / v0.5.0-dev.2, commit [04d6cb1](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/04d6cb1c27f4446cca04f522e45cb61589760f02), [CI 47727308217](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/47727308217): core, browser, Windows smoke all successful. Main unchanged. See [HANDOFF.md](HANDOFF.md).

### Выполненные функциональные подзадачи (не закрывают расширенные acceptance gates)

- [x] P01: immutable JSONL imports, SHA dedup, metadata search/filter/sort, original export, offline backup/restore. P01 CI 47702043337 and owner smoke.
- [x] P02: working-story IDs and immutable revision manifests, manual edit/delete/append, persistent swipes, clone/branch, undo/redo, draft autosave. Current tests pass; large-history recovery and migration gates open.
- [x] P03: separate character/persona catalogs, JSON/PNG card import, alternate greetings, Facets and persona lock, local portrait/gallery, lorebook editor/import/export, background picker. Current CI passes; full ST parity/pinned identities open.
- [x] P04: safe formatted reader, RU/EN, mobile_header, statblocks, transitions, reasoning, Markdown subset, Display Regex worker, book/raw modes, demo fixtures. P04 CI 47704996676.
- [x] P05: Horizon/desktop layouts, Silver Grimoire library, Appearance Studio settings/profiles, native portraits, Astral Orbit, mobile desktop preview and BAT launch/update. CI and owner PC preview; real device review open.
- [x] P06: Spectrum import/editor, prompt block ordering/roles/depth, macro and regex subsets, Author’s Note, lore activation subset, context allocator, prompt preview/export. CI 47709675829 and owner Sola preview; unsupported ST syntax remains explicit.
- [x] P07: saved connections, local server credentials, model discovery, OpenAI/Gemini/Anthropic adapters, send/stop/regenerate/continue, explicit inline media, native streamed reader, per-chat profile binding, Assistant isolated chat. Current CI passes; real provider matrix open.
- [x] P08: context counter, recap/regex savings, local request ledger and provider usage/cache states, prefix/payload inspection; compact glass controls, quick persona picker, portrait hero, revision delta reader, stream fade, epigraph. P08 CI 47721552973 and subsequent green CI; exact tokenizer/explicit cache/real Android open.
- [x] P09.1: local Chronicle volumes/epochs, review-first memory drafts, source hash checks, missing recap fallback, evidence candidates, bilingual registry, memory budget and archive savings. CI 47725785925.
- [x] P09.2: independent Summary overlay, explicit auxiliary drafts for three memory surfaces, archive chronology regression, separate archive savings. CI 47727308217.
- [x] P09.3 implementation: independent Summary · Palimpest panel, injection settings, rolling budget, persisted job checkpoints/resume, responsive character grid; CI 47729330395 passed.

**Legend:** checked = specific shipped and/or verified subtask; unchecked original IDs below retain their broader acceptance criteria. No G1–G6 gate closed merely because CI is green.

## UI shell preview (owner-approved parallel visual track)

- [ ] UI01 Full navigable native shell: mobile navigation, desktop sidebars, planned module panels, actual reader integration. dev.4 implemented; browser/device verification pending.
- [ ] UI02 Original design-token CSS, demo story, celestial motifs and basic live Appearance Studio. dev.4 preview implemented; full RC07/RC08/ID15 remain open. No mock panel counts as a functional module.
- [ ] UI03 Owner visual review and narrow viewport regressions. Real Android performance gate remains mandatory.

- [ ] UI04 Mobile desktop preview: same app at selectable phone viewport sizes, rotation, simulated keyboard, fit/100% scale, BAT launch/update. dev.5 implemented; verification pending.
- [ ] UI05 Approved visual direction: Silver Grimoire home/library, Celestial Horizon RP, Celestial Manuscript reading, Astral Orbit optional actions, optional desktop workspace. Design implementation remains open; no group chats.

### Migration Studio — визуальная полировка после реальной миграции (2026-12-07)

- [ ] UI-MIG-01: кнопки «Открыть» и «SHA-256» в списке библиотек не должны переноситься на две строки; адаптивная раскладка на узких экранах, при необходимости переносить всю группу действий, а не текст кнопок.
- [ ] UI-MIG-02: заметный результат проверки целостности — зелёная галочка и текст «SHA-256 совпадает · N файлов» при подтверждённом успехе, в стиле Starlight. Отличимые состояния ошибки, отмены и отсутствующего манифеста; успех только после завершения проверки. Проверить мобильный и desktop UI.

### Совместимость форматирования — приоритет после миграции

- [ ] UI-MIG-03: безопасный рендеринг старых сообщений SillyTavern: переносы `<br>`, разрешённые inline-теги, стихотворения и цитаты, строго ограниченные свойства цвета, прозрачности и текстового свечения. Не исполнять произвольный HTML/CSS, скрипты, обработчики событий и внешние ресурсы. Raw и исходный текст сохраняются без изменений; регрессионные тесты на старую разметку и XSS.
- [ ] UI-MIG-04: Markdown в редакторе описания/definitions персонажа (создание и редактирование): заголовки, списки, жирный, курсив, цитаты, переносы, безопасный предпросмотр и отображение в панели дефов. Удобный мобильный редактор; сохранять исходный Markdown без изменений для промпта и экспорта. Не отправлять HTML представления модели. Проверить создание, редактирование, импорт и повторное открытие.

## 01 — First Light v0.0.2 · Reader hardening — NEXT

Зависимости: F00.6–F00.8. Цель: надёжное непрерывное чтение всей истории, прежде чем создавать библиотеку или добавлять генерацию. C01/C02/C11.

- [x] FL01 Browser integration harness: Playwright, запуск сервера, JSONL, навигация, DOM/worker assertions; текущий CI зелёный. Полный G1 отдельно.
- [ ] FL02 Фикстуры UTF-8/RU/EN/U+2800, CRLF, BOM, пустые строки, заголовок и без него, неизвестные поля, malformed records, крупные сообщения, варианты свайпов; явная диагностика ошибок, оригинал неизменён.
- [ ] FL03 Протокол worker: epoch/request cancellation, приоритет видимого окна, дедупликация запросов, bounded in-flight queue, исключение устаревших результатов при быстрых прыжках и смене файла.
- [ ] FL04 Стабильный scroll anchor (ID сообщения + смещение внутри), корректировка измеренной высоты без скачков; восстановление после смены ширины/ориентации/шрифта и подгрузки медиа.
- [ ] FL05 Проверить полный viewport и overscan при коротких/длинных сообщениях; максимум 40 DOM-карточек в устойчивом состоянии; не терять видимые строки ради лимита.
- [ ] FL06 Сегментировать виртуальную высоту для экстремально длинных историй, прямой прыжок к началу/середине/концу без промежуточного рендера.
- [ ] FL07 Swipe previews: устойчивый выбор варианта и асинхронные ответы, кеш по ID/revision, не переписывать оригиналы, не загружать все варианты на экран.
- [ ] FL08 Ограничить кеш не только количеством, но и байтами; освобождать DOM, observer, worker, тексты/варианты при смене файла. Профилировать аллокации, исключить накопление очередей.
- [ ] FL09 Сохранить место чтения по устойчивой идентичности файла/чата; fallback при изменившемся файле; видимый прогресс и отмена индексации, восстановление после ошибки.
- [ ] FL10 Проверить безопасный raw/story display, сохранение исходного текста, копирование; не допускать инъекции HTML.
- [ ] FL11 Автоматический regression suite: 300/1000/3000/10000 сообщений, быстрые скроллы и прыжки, длинные тексты, repeated open/close, viewport resize, swipe, ошибочные записи.
- [ ] FL12 Benchmark report: холодная индексация и первый рендер, warm jumps, latency свайпов, DOM, heap/worker/RSS, frame times и long tasks; записать устройство и размер фикстуры.
- [ ] FL13 Реальный Android/Termux smoke/benchmark; сравнить с desktop и ST на одинаковой фикстуре, исправить выявленные bottlenecks.

**Gate G1:** 3000+ сообщений доступны от начала до конца без ручного Show More. Цели, не результаты: первый читаемый экран ≤2 с после индексации, warm jump p95 ≤250 мс, local swipe p95 ≤150 мс, DOM ≤40 и текстовый кеш ≤96 в устойчивом состоянии, отсутствие блокировок >100 мс при обычном чтении, стабилизация памяти. Если цель не достигнута — измерение, объяснение и исправление; не объявлять этап завершённым только по unit-тестам.

## Verified First Light baseline

- dev.5 CI 47700763809: core + Windows smoke + 34 browser tests + 8 benchmarks passed; real Android gate remains open. See HANDOFF for measured values. Owner requested functional progress; a read-only storage spike proceeds in parallel without claiming G1 completion.

## 02 — Library Orbit v0.1.x · Safe storage

Зависимость G1; C01/C03/C08/C11.

- [ ] LO01 ADR и spike JSONL + SQLite/альтернатива: проверить Termux и desktop, доступность сборки, транзакции, recovery, размер индекса и latency.
- [ ] LO02 Схема стабильных chat/message/swipe/branch/entity/asset IDs, revisions, provenance, неизвестные metadata; оригинальные записи и перестраиваемые индексы раздельны.
- [ ] LO03 Импорт из копии ST: отдельный чат, персонаж, вся библиотека индивидуальных чатов; original file hashes, детектор дубликатов, отчёт ошибок, повторный импорт без порчи.
- [ ] LO04 Библиотека сотен чатов: персонажи, теги, фильтры, сортировка, recent, favorites, коллекции; lazy cards и пагинация.
- [ ] LO05 Атомарная запись, транзакции, recovery journal, schema migrations, backup и rollback; безопасные file paths и ограничения импортируемых данных.
- [ ] LO06 Экспорт ST и round-trip: тексты, swipe_info/активный вариант, порядок, авторство, unknown fields, ссылки на изображения, metadata и ветки.
- [ ] LO07 Редактирование/удаление/копирование и переименование в собственном хранилище; undo/restore contract; optimistic revision checks.
- [ ] LO08 Создание ветки с любого сообщения/свайпа, родительские связи, provenance; Narrative Orbits позже отображает только известное ancestry.
- [ ] LO09 Character Cards V2/V3 PNG/JSON, alternate greetings, карточки/персоны/аватары, базовые редакторы, chat-specific scenario и persona lock; неизвестные поля сохраняются.
- [ ] LO10 Asset store для локальных изображений: content hashes, оригиналы отдельно от thumbnails, reference counting, импорт/экспорт и safe cleanup.
- [ ] LO11 Базовый Incognito и настройка порядка панелей; визуальный порядок не определяет порядок выполнения модулей.
- [ ] LO12 Fault injection и restore rehearsal; сравнить original hashes, semantic round-trip и стабильность IDs. Не подключать живую writable ST directory.

**Gate G2:** безопасный обратимый перенос на копиях, восстановление из backup, проверяемые изменения и корректные ветки. Не начинать полноценную запись истории до этих проверок.

## 03 — Reading Constellation v0.1.x · Book experience

Зависимости G1/G2; C02/C06/C10, N01/N07/N08/N12, visual reference.

- [ ] RC01 Native Markdown renderer + sanitizer; paragraph/dialogue/italic/bold/quote/list/code/link/spoiler/image, raw fallback.
- [ ] RC02 Структурный parser: RU narrative, EN recap, mobile_header, верхний/нижний statblock, reasoning; сворачивание и display visibility независимы от prompt.
- [ ] RC03 ST-counter: сюжетные разделители TIMESKIP/DATE CHANGE/TIME OF DAY CHANGE/WEATHER CHANGE/LOCATION CHANGE/POV CHANGE/INTERLUDE/MEANWHILE/FLASHBACK/DREAM и остальные поддержанные теги, diary/letter/note, подсветка переходов в recap, U+2800.
- [ ] RC04 Нативная обработка незакрытых streaming tags; безопасные incremental updates и revision-keyed render cache.
- [ ] RC05 Display Regex foundation: импорт правил, scopes/placement/depth/order/flags, before/after, отменяемое исполнение, no mutation; Prompt Regex завершить в Spectrum.
- [ ] RC06 Reading mode от первого до последнего сообщения, Continue reading, закладки/оглавление, избранные сцены, скрытие техблоков, selectable text; переход к реальным томам/эпохам после Memory Era.
- [ ] RC07 Appearance Studio basic: фон/локальное изображение, позиция/масштаб, отдельные blur (0 = off) и затемнение, цвета, ширина текста, шрифт UI/prose, размер, line height, padding/gap, live preview/reset; сохранение позиции при reflow.
- [ ] RC08 Opening Drop Cap: только первая буква первого слова повествования всей истории/ветки, а не каждой реплики; пропуск метаданных, кавычек/пунктуации, статблоков/рекапов/reasoning, безопасный кириллический/латинский рендер, вкл/выкл, font/size/color/spacing/line span.
- [ ] RC09 Scene Finder basic: persistent revision index, AND внутри одного сообщения, quoted phrase, Braille/ё, direct jump; группировка точных копий веток с доступом ко всем исходникам.
- [ ] RC10 Стандартный серебряный UI по reference: Celestial Library, Silver Grimoire, Lunar Swipe, Arcana Generation, Oracle's Reverie, Crystal Catalogue; оригинальный CSS не runtime dependency.
- [ ] RC11 Mobile UI: compact header/composer, безопасные зоны нажатия, отсутствие overflow, reduced motion, lazy portraits и профилирование эффекта blur.

**Gate G3:** читаем как книгу, навигация и пользовательская настройка внешнего вида не меняют текст, индекс, память или промпт; повторить G1 с renderer/regex/blur.

## 04 — Spectrum v0.2.x · Prompt and generation

Зависимости G2/G3. C03–C09/C11; N02/N04/N05/N06/N08/N09/N10/N15. Сначала компилятор и тесты, потом полноценная генерация.

### 04A — Prompt foundation

- [ ] SP01 Audit текущей версии ST и используемых пресетов/regex/macros/lore; pin commit и golden fixtures; матрица supported/unsupported.
- [ ] SP02 Prompt Manager: импорт/экспорт пресетов, named blocks, enable/disable, reorder, roles, relative/absolute position, depth, conditional blocks и character overrides.
- [ ] SP03 Persona resolver + Facets minimal: один avatar, отдельные names/descriptions, per-chat selection, Original, без двойной инъекции; Author's Note (depth/role/frequency), scenario, examples, system/post-history и prefill при поддержке.
- [ ] SP04 Macro Engine: char/user/original/lastMessage, random/pick, getvar/setvar, outlet/tarot_fate, вложенность, escaping, scopes; no side effects in preview.
- [ ] SP05 Lorebook Engine: global/character/chat/card entries, keywords/secondary/regex, logical conditions, scan depth/sources, whole word/case, constant/disabled, probability, recursion/cycle limits, priorities, groups, role/depth/position, token budget, sticky/cooldown/delay, outlets и activation trace.
- [ ] SP06 Полный Regex Engine: display/prompt independent, ST flags/scopes/placements/depth/order/macros/substitutions, edit semantics, bounded execution; регрессии существующих Sola presets и отсутствующего recap.
- [ ] SP07 Единый budget allocator 48k/64k/100k/custom, reserve output, mandatory/optional blocks, active swipe, excluded messages, явные overflow warnings; не смешивать токены оценок и usage.
- [ ] SP08 Immutable request snapshot + provenance, prompt preview/diff, assembled vs transmitted payload, redaction credentials, golden tests; роль/порядок/глубина/токены/повтор/отмена.
- [ ] SP09 Module pipeline contract: детерминированные стадии, dependencies, lifecycle, permissions и typed hooks без конкурирующего fetch/DOM interception.

### 04B — Providers and composer

- [ ] SP10 OpenAI-compatible custom URL, server-side secrets, model list/manual ID, independent connection profiles RP/Chronicle/Genesis/Palimpest, безопасные custom headers/body.
- [ ] SP11 Capability-aware generation settings: context/output, temperature/top_p/top_k/min_p, penalties, stop sequences, reasoning effort/budget, verbosity, prefill, streaming/inline media; unsupported параметры не отправлять молча.
- [ ] SP12 SSE transport, cancellation, retry/timeout/backoff, 429/503, partial responses, disconnect recovery; фиксировать request IDs, не писать ответы в чужой чат и не дублировать retry.
- [ ] SP13 Composer: send/stop/continue/regenerate, new/previous/next swipes, edit/delete/branch, draft autosave, impersonate и explicit character author (расширить в 0.4.x).
- [ ] SP14 Basic Celestial Gallery: аватары персонажа/персоны, разрешённые attachments, vision-capability gate, image size/count/quality budget, next-request preview, безопасные роли multimodal payload.
- [ ] SP15 Provider fixtures и opt-in реальные проверки; Gemini/Anthropic адаптеры после стабильного OpenAI-compatible, без лишних платных запросов.

### 04C — Native narrative & diagnostics

- [ ] SP16 Diverse Origin: 96 opening lenses/16 environment angles, nonrepeating deck per chat, первый ответ и его свайпы, canon first; исключить late/quiet/summary calls.
- [ ] SP17 Arcana Fate Deck core: 22×2 положения, spread 1/2/3, одноразовая директива, Auto-Fate 5–100%, tarot_fate macro; snapshot/retry/cancel policy без двойного применения.
- [ ] SP18 Palimpest core: ручная Memory Book, отдельный summary prompt/API micro-presets, source snapshots, streaming drafts/checkpoints, resume, apply, per-chat version history, restore/export; не трогать активную память до Apply.
- [ ] SP19 ST-counter: per-message model/token/recap stats, всегда доступная диагностика контекста, кеш по ревизии и токенизатору.
- [ ] SP20 ST-Recap-Savings: whole-chat estimate vs actual allocated savings, last valid value per chat/model/provider, ноль валиден, отсутствие двойного вычитания.
- [ ] SP21 ST-Gemini-cache: HIT/MISS/UNKNOWN по provider usage, Token Audit, Prefix Guardian, quota/used/reserved/requested/remaining, история отказов; explicit cache только при opt-in и подтверждённой поддержке.
- [ ] SP22 Notifications/error state, token inspector, retry visibility; no hidden paid requests; тесты использования разных профилей и моделей.

**Gate G4:** рабочая RP-генерация с проверяемыми пресетами и фактическим outgoing payload, сохранением и отменой/восстановлением, без потери или дублирования истории.

## 05 — Memory Era v0.3.x · Chronicle, Genesis, Anima

Зависимость G4; C05/C11 и N03/N05/N06/N14.

- [ ] ME01 Аудит актуальных веток Recap-Chronicle, Anima/Genesis и Palimpest; pin source commits, schema inventory, миграционные fixtures, лицензии.
- [ ] ME02 Chronicle volumes/epochs/capsules, автоматические эпохи, checkpoints, source coverage, source verification, reviewed vs candidate; сохранить оригиналы для Reader.
- [ ] ME03 Recap compaction, резерв и missing recap fallback на оригинал; не выдавать неподтверждённое замещение за выполненное.
- [ ] ME04 Graph/ledger: двуязычные имена и алиасы EN/RU, per-chat registry, proposed/confirmed, disambiguation, обязательства, секрет→раскрытие, защищённые значимые факты с источниками.
- [ ] ME05 Knowledge permissions: HIDDEN остаётся в контексте с явным who-knows/nobody; NPC не используют неизвестное; distinguish event order vs narrative order vs branch, flashbacks/dream/meanwhile/interlude/rewind/alternative timelines.
- [ ] ME06 Genesis: черновик per chat, редактор текста/цитат/сроков, evidence/ASK, source-linked checkpoints, batch approval отдельных операций без ложного verified, восстановление и audit.
- [ ] ME07 Anima: актуальная сцена, место/время/погода/атмосфера, отношения, состояние мира, обязательства; корректная replay/branch/swipe invalidation.
- [ ] ME08 Единый allocator Chronicle/Anima/Palimpest/recent/raw/lore/media; выбор источника ручной памяти, никакой двойной инъекции, отдельные вспомогательные запросы.
- [ ] ME09 Memory Lens: last request inspector, source coverage, critical retention, warnings и savings; отличать projected/dry-run/assembled/transmitted/provider receipt.
- [ ] ME10 Corvus state contract: Mens Sana, RU/EN triggers, жанровые директивы, branch/swipe coherence; права секретов отдельно от визуальной редакции.
- [ ] ME11 Синтетические сценарии 300/1000/3000/10000 и 48k/64k/100k: одинаковые имена, ветки, секреты, пропуски, отмена, защита значимых фактов, отсутствие duplicate context.
- [ ] ME12 Миграция памяти из копий ST с отчётом о полноте источников/связей; контролируемые реальные model tests, не обещать идеальное понимание модели.

**Gate G5:** память нативна, проверяема и не изменяет исходную историю; контекстные ограничения и неподдержанные данные явно видны.

## 06 — Identity & Luminance v0.4.x · Full native experience

Зависимости G3/G4/G5. Завершить C03/C07/C08/C10 и все остатки N01–N15.

- [ ] ID01 Facets full UI: независимые описания/имена/референсы, редактор, duplicate, Original, token badge, per-chat persistence, import/export и проверка continuity.
- [ ] ID02 Character/world dossiers и lorebook editor, портреты NPC, локации/предметы, tags/collections, private notes, совместимость карточек и лорбуков.
- [ ] ID03 Celestial Gallery full: Portrait/Gallery/References, thumbnails, fullscreen, labels/tags, reorder/multiselect, pins per persona/facet/chat/branch/active lore/next turn; quality/count limits, byte budget, explicit send permission, dedup, media backup/import/export, incognito preview. No accidental cross-facet media.
- [ ] ID04 Scene Finder full: current/character/all scope, role/story/recap filters, RU morphology, exact phrase rank, exact-copy grouping, streamed results, incremental index, direct random access и проверка на сотнях чатов.
- [ ] ID05 Bookmarks/chapters/Chronicle volumes/epochs в Reader, переходы к исходным сценам. Визуальное дерево Narrative Orbits исключено из обязательного scope по решению автора (2026-12-07); обычные ветки и provenance сохраняются.
- [ ] ID06 Quick Replies и нужное подмножество slash/STscript, local/global variables, command permissions, import/export; не обещать полную совместимость без audit.
- [ ] ID07 Arcana full UI: серебряная колода, 44 значения, manual/auto spreads, one-turn preview, optional 3D animation, reduced motion.
- [ ] ID08 Atmosphere shared lifecycle: scene-event bus, один ограниченный visual layer, один procedural audio mixer; off/idle/background pause, ручные эффекты независимы от auto.
- [ ] ID09 Weather Effects: все 9 эффектов, manual/auto RU/EN, background/over-chat, fade/stop phrases, исключение API errors.
- [ ] ID10 Ambient Soundscape: 13 процедурных дорожек, volume/mix/fade, weather sync/Auto-Audio RU/EN, user gesture, mute/stop, no external MP3.
- [ ] ID11 Corvus full: Mens Sana HUD position/opacity, redacted secrets, независимые switches визуальных и аудиоэффектов, виньетка/глитч/дрожь/шёпот, добровольный per-chat режим и reduced motion.
- [ ] ID12 Incognito: library/recent/profile/gallery/chat masking, быстрый switch, чёрный фон, preview; отдельная остановка media sending; не обещать шифрование/анонимность.
- [ ] ID13 Extension Order equivalent: native panel ordering, touch drag, keyboard, columns, reset, persistent layout; execution order remains separate.
- [ ] ID14 Observatory full: provider/cache/prefix/quota, tokens & recap savings, last request, model/per-message stats, context breakdown, export metadata without secrets.
- [ ] ID15 Appearance Studio full: независимый background blur/backdrop blur, surface opacity, палитра текста/реплик/цитат/курсива/акцентов, UI/prose/dialogue/recap/header fonts, letter/line spacing, padding/margins/gaps, avatar/icon/composer/header sizes, layout density, shadows/borders/radii, ornaments/motion, local fonts/assets, drop cap controls, light/dark, global/per-chat + mobile/desktop profiles, live preview, reset/cancel, import/export, advanced custom CSS.
- [ ] ID16 Luminance: Golden Swipe, Quote Garden, Margin Notes, Draft Keeper, Reading Ribbon, Clean Copy, collections, reply-to/reactions, сохранение позиции и звуки завершения; общие функции не дублируются.
- [ ] ID16a Luminance · Quick Erase: выделить слово, предложение или произвольный фрагмент сообщения в Reader и удалить через компактное действие с Undo. Проверять revision, активный swipe и однозначное соответствие исходному тексту. При неоднозначном display regex/HTML открыть безопасный inline-редактор; не угадывать позиции. Не трогать исходный импорт и другие варианты. Инвалидировать зависимую память по текущему контракту. Проверить touch selection и desktop.
- [ ] ID16b Luminance · Inline Edit: редактировать сообщение прямо в его карточке вместо отдельного окна. Авторазмер поля, сохранить/отменить и Undo, без прыжка скролла или потери черновика при виртуализации; исходная разметка доступна, preview отделён от raw. Сохранение через revision-checked native edit, активный swipe, исходники не перезаписывать. Проверить мобильную клавиатуру, длинные сообщения, изменение рекапа и конфликт ревизии.
- [ ] ID17 Workspace settings, module API, notification engine, performance monitor, доступность, локализация RU/EN по приоритетным поверхностям; выключенные модули не потребляют ресурсы постоянным polling.
- [ ] ID18 Полный совместный regression suite: все 15 механик, отдельное выключение, взаимодействия, migration/export, repeat G1 performance с визуальными/аудиоэффектами, большие галереи.

**Gate G6:** все 15 утверждённых нативных механик поставляются внутри Constellations; опциональные эффекты не обязательны к включению. Ни одного обязательного стороннего ST extension.

## 07 — Constellations Beta v0.5.x · Migration and release

- [ ] BE01 Матрица C01–C11 и N01–N15: implementation commit, test evidence, device results, known limitations. Scope gaps не скрывать.
- [ ] BE02 Полная репетиция миграции копии библиотеки: сотни чатов, персоны/facets, карточки, лорбуки, regex, пресеты, профили, assets, swipes/branches, memory и настройки.
- [ ] BE03 Restore/round-trip обратно в ST, missing assets, неизвестные поля, rollback и backup с проверкой целостности; secrets не экспортировать по умолчанию.
- [ ] BE04 Security review: loopback default, safe paths, XSS, file limits, permissions, credentials, explicit remote media/data transfer, no mandatory telemetry.
- [ ] BE05 Android/Termux + desktop real-device performance, 300–10000 messages, быстрые прыжки/свайпы, холодный и тёплый поиск, длительная сессия, memory, UI effects, rotation, offline reading.
- [ ] BE06 Prompt correctness: реальный preset/regex/lore/macro compatibility matrix, model/proxy checks, budget, no duplicated injection, cancellation and recovery.
- [ ] BE07 Инструкции установки (Termux/PC), миграции, обновления и отката, changelog, UX/accessibility, явные known limitations и release artifacts.
- [ ] BE08 Full beta только при G1–G6 и core/native acceptance gates, либо после явно согласованного изменения scope.

## Обязательные соответствия — не потерять ни один источник

| N | Механика | Рабочие задачи |
| --- | --- | --- |
| 01 | St-Scene-Finder | RC09, ID04 |
| 02 | ST-facets | SP03, ID01 |
| 03 | Recap-Chronicle / Genesis / Anima | ME01–ME12 |
| 04 | ST-Gemini-cache | SP21, ID14 |
| 05 | ST-Palimpest | SP18, ME01, ME08 |
| 06 | ST-Recap-Savings | SP20, ME09, ID14 |
| 07 | ST-extension-order | LO11, ID13 |
| 08 | ST-counter | RC03, SP19 |
| 09 | ST-Diverse-Origin | SP16 |
| 10 | ST-Arcana-Fate-Deck | SP17, ID07 |
| 11 | ST-weather-effects-extension | ID08, ID09 |
| 12 | ST-incognito-mode | LO11, ID12 |
| 13 | ST-ambient-soundscape | ID08, ID10 |
| 14 | ST-Corvus-Dark-Academia-Engine | ME10, ID11 |
| 15 | PicturePrompt-inspired Celestial Gallery | LO10, SP14, ID03 |

## Development rules

- **Mobile first, PC-first testing:** [mobile-first test policy](docs/MOBILE-FIRST.md). Design and review narrow touch layouts from the start; routine manual testing on PC, mobile emulation in browser tests, targeted real Android/Termux checkpoints before mobile readiness. Record desktop and mobile verification separately.

- Один осмысленный пакет изменений на этап, dev-ветка для разработки, main — после проверки. Не коммитить реальные истории, API keys, личные настройки и credentials.
- Перед задачей проверить её исходную спецификацию и зависимость; после — tests, report, checklist, known limitations. Чекбокс закрывать только по фактическому результату. Прототип не равен verified feature.
- Original / Display / Search / Memory / Prompt остаются отдельными представлениями. Не запускать regex/токенизацию всей истории при скролле. Не копировать NexusTavern или PicturePrompt как готовый runtime; соблюдать авторство/лицензии.
- Deferred: image generation, TTS/STT, web search, Live2D/3D avatars, mandatory embeddings, редко используемые API. Не добавлять до согласования.
- Никакой миграции живой библиотеки до успешных copy/round-trip/restore tests.

**Next action (2026-12-07):** Stability Release: green core/browser/Windows/scale CI; real first-message swipe, shared RP settings and Utility Prompts acceptance; finish real migration checks. Then P10 Narrative Magic, P11 Luminance & Atmosphere (including Quick Erase and Inline Edit), P12 Beta. Narrative Orbits visualization is optional and deferred by owner; no loss of normal branch functionality. No work on main until verification.

**Scope decision (2026-12-06):** native SillyTavern-style group chats are not required. Do not implement group roster, bot turn selection or mute controls. Preserve ordinary multi-NPC storytelling and branch grouping in Scene Finder. Detect unsupported group archives at import, report them, and leave originals untouched; no silent omission or conversion.


### Library Orbit dev.1 checkpoint

- [ ] LO01–LO06 partial: immutable staged JSONL copy storage, SHA dedup, metadata-only catalog, search/pagination, original export and reader integration implemented. Storage ADR, recovery, real device and new CI verification remain pending. See [storage spike](docs/LIBRARY-ORBIT.md).


### P01 Library Orbit management checkpoint

- [ ] LO04: metadata management, favorites, collection/tag search, recent/title/size sort and archive/restore implemented; UI and catalog scale tests pending.
- [ ] LO05/LO12: offline verified backup and restore into a NEW directory; tests added, real recovery and Android durability pending. No story edits enabled.
- [ ] LO02/LO07: optimistic metadata revisions; original bytes unchanged. Editable history/branches deferred to P02.
- [ ] P01: verify CI, owner smoke and offline backup/restore on copies; record evidence in HANDOFF before P02.


### P02 Narrative Foundations checkpoint

- [ ] LO01/LO02: provisional ADR and content-addressed working records, UUID story/message/swipe IDs, revision manifests and lineage. Device storage measurements pending.
- [ ] LO07/LO08: manual create/append/edit/delete, persistent swipes, clone/branch, rename, undo/redo and per-story browser drafts implemented; verification pending. Empty stories, full catalog integration and incremental refresh remain open.
- [ ] LO05/LO06/LO12: backups include working manifests/objects; export and conflict/corruption/restore tests added. Original archive unchanged. Full recovery/device acceptance remains open.
- [ ] P02: review CI, owner smoke and recovery rehearsal, 3k/10k mutation benchmarks; then remaining P02 work before P03. See [Narrative Foundations](docs/NARRATIVE-FOUNDATIONS.md).


### P03 Identity & Worlds checkpoint

- [ ] Native catalog, card JSON and PNG tEXt import/export/edit, alternate greetings, create story from saved card; full compatibility tests pending.
- [ ] Original + Facets, persona lock and per-story identity/lore/media binding; inherited on branch, undo/redo; tests pending. Reference-safe deletion and pinned versions open.
- [ ] Local portraits/gallery, backup inclusion, explicit future inline media selection; actual media transport and thumbnails pending.
- [ ] Lorebook import/export/editor; activation engine and large-book pagination remain open.
- [ ] Owner-requested backgrounds: built-in atmospheres, persistent custom images and picker, blur/dim/message opacity. Browser-only preferences, image assets included in backups. UI verification pending.
- [ ] P03 review CI and owner smoke; keep G1/G2 and outstanding P02 gates open. See docs/IDENTITY-WORLDS.md.


### P04 Celestial Manuscript checkpoint

- [ ] Native safe RU/EN, mobile_header, statblock, lower poses, transitions and paper wrappers; basic Markdown, saved reasoning and initial drop cap implemented; format fixture coverage and compatibility pending.
- [ ] Book mode, raw display, fold state and anchor integration; browser/device verification pending.
- [ ] Display-only regex rules editor and isolated worker with watchdog; preset imports and prompt pipeline remain P06.
- [ ] P04 CI, owner review, long rich-history benchmark, real device and remaining G1/G2 acceptance. See docs/CELESTIAL-MANUSCRIPT.md.

- [ ] P04 owner-requested demo library: seed three formatted working stories and original copies, 9 identity/lore records, 6 emblems, Facets, media choices; repeat-safe explicit button; verification pending.


### P05 Silver Grimoire & Horizon checkpoint

- [ ] UI05/RC10: default Horizon, optional desktop workspace, Silver Grimoire idle welcome/cover grid, real portrait margin, Astral Orbit disclosure; visual acceptance pending.
- [ ] RC07/ID15: local theme profiles, per-story overrides, safe JSON import/export, additional colors/typography/geometry/background controls; custom fonts/CSS, device-specific profiles and full parity open.
- [ ] P05: review CI, narrow/short viewport, portrait/reflow and actual Android performance. P04 CI 47704996676 passed all jobs, 50 browser tests and 8 benchmarks. G1/G2 not closed. See docs/SILVER-GRIMOIRE-HORIZON.md.

- [ ] P05.1 mobile polish and post metadata per screenshots; real tokenizer/provider usage later P08. CI/visual and actual Android verification pending.


### P06 Spectrum Engine checkpoint
- [ ] SP01–SP08: preset catalogue, ordered modules, basic markers/macros, author note, lore/regex subsets, context allocator and local revision snapshot implemented; actual ST golden parity, stateful macros and advanced lore unresolved.
- [ ] SP09: preview source/role/depth/budget trace and JSON export; no actual provider traffic. Exact tokenizer and provider usage later P08.
- [ ] P06 new CI and owner actual preset preview; compatibility warnings and Android/large history performance review before P07. See docs/SPECTRUM-ENGINE.md.

- [ ] P06.1 actual Sola macro compatibility: block/inline setvar, request-local getvar, trim, persona, Summary, basic card macros. Dev.1 CI 47708799761 green; dev.2 verification pending. Persistent variable state and full ST macro parity remain open.

### P07 First Generation checkpoint
- [ ] OpenAI-compatible connection profiles, model ID, parameters, SSE/JSON, explicit send/stop, regenerate/continue, inline media subset; mocked regression tests added, real provider and CI verification pending.
- [ ] Native provider adapters, separate auxiliary profiles, credential persistence, model discovery/custom headers, exact media accounting, incremental streaming render and P08 ledger remain open. See docs/FIRST-GENERATION.md.

- [ ] P07.1 route-aware model discovery and pinned catalog, native Gemini/Anthropic subset; verify actual proxy catalogs and role conversion, no paid automatic tests. CI pending.

- [ ] P07.2 profile persistence/activation and non-destructive scope switch; regression test for model route, sampler settings, reopen and reload. P07.1 CI 47711011715 green; actual 246-model discovery confirmed by owner. New CI pending.

- [ ] P07.3 right-swipe regeneration on latest assistant reply, including 1/1; existing variants and archives remain local. P07.2 CI 47711921404 green; P07.3 tests pending.

- [ ] P07.3 separate character and persona catalogs and shortcuts; shared story identity binding and existing records preserved. CI pending.

- [ ] P07.4 persistent local API key store, portrait original lightbox and unified default library; CI and owner smoke pending. OS credential vault and full unified favorites/collection metadata remain open.

- [ ] P07.5 inline streaming in virtual reader, rotating stop astrolabe, scoped identity bindings, original dialogue and transition styling, compact scrollport scrollbar. Unit/browser regression added; CI and owner visual verification pending.

- [ ] P08 Observatory numeric audit, context counter, recap/regex estimates and passive prefix/cache diagnostics, compact Prompt Manager and quote punctuation. CI and actual usage checks pending. Explicit cache, exact tokenization and advanced prompt parity remain open.

- [ ] P08 appearance polish: independent fade sliders and transparent portrait overlay; legacy theme migration, device visual verification pending.

- [ ] P08 compact inline message actions; verify mobile layout and hit targets.

- [ ] P08.1 minimal header/portrait, native original CSS controls and typography, prompt drag reorder and Characters active marker. P08 CI 47715577328 green; new CI/device check pending.

- [ ] P08.2 Arcana Actions shared popover style, glass composer and panel surfaces, native quick persona/Facet picker with lock protection. P08.1 CI 47716739918 green; P08.2 CI and visual test pending.

- [ ] P08.3 revision delta reader, stream fade, framed character portrait, original star drop cap, glass modal, dark select, thin scrollbar, chat title/rename and navigation cleanup, built-in Assistant card with isolated plain conversation compiler. P08.2 CI passed; new CI/device check pending.

## P09.1 implementation checkpoint
- [x] Local revision-bound memory state and explicit draft/apply; exact source coverage and active swipe hash checks.
- [x] Local extractive Chronicle, manual Palimpest versioning, individual evidence review, manual bilingual registry and archive budget diagnostics (CI 47725785925 passed).
- [ ] Complete model-assisted and hierarchical memory, Anima replay, graph and migration acceptance; see docs/MEMORY-ERA.md.

## P09.3 implementation checkpoint — 2026-12-07

- [x] Separate Summary · Palimpest workflow and Summary-only mode; archive state preserved when disabled.
- [x] Independent profile/micro-preset, editable Summary Prompt, active book/versions/TXT/JSON, role/depth/template/scan configuration.
- [x] Isolated source snapshot, reviewed prefix boundary, whole-message batches, explicit Apply, persistent streamed draft and resume implementation; regression tests added.
- [x] Responsive character portrait grid; narrow browser regression added.
- [x] P09.3 CI 47729330395 passed.
- [ ] P09.3 real provider interruption/recovery, actual Android visual/performance test, full ST lore/macro parity and migration. Implementation checkboxes above do not mean this acceptance gate passed.

## P09 compatibility and migration extension — 2026-12-07

Owner clarification: full **bidirectional file-format and behavioral compatibility** with SillyTavern World Info lorebooks. Import from ST, edit natively, export back to ST with all fields and equivalent activation. Not live synchronization, shared writable directories or background watchers. Existing SP05/SP06/ID02/LO03/BE02 acceptance gates remain in force.

- [ ] P09.4 Chronicle Automation: automatic local volume preparation, reserve, protected tail, epochs, independent generation/checkpoints and explicit review.
- [ ] P09.5 Genesis & Anima: evidence, scene/state extraction, knowledge permissions and bilingual identities.
- [ ] P09.6 Semantic Memory: Stable Memory, Deep Archive, temporal and causal graph, branch safety.
- [ ] P09.7 Memory Stabilization: regression fixtures, budgets and recovery.
- [ ] P09.8 Regex, Preset & World Info Compatibility: working ST preset/regex and detailed lorebook editor and activation parity against a pinned upstream revision.
  - [ ] RX01 Prompt Engine: replace raw JSON-only regex textarea with compact collapsible **Preset Scripts** list for the preset being edited (including master scope toggle, per-rule star/moon enabled switch, name, reorder grip, actions menu, edit and delete; inactive names dimmed/struck through). Match owner screenshot, use native silver glass controls; no horizontal overflow on phone. Advanced raw JSON is optional, not default.
  - [ ] RX02 Central Regex & Macros manager shows **Global Scripts** and **Preset Scripts · current active preset** together, with separate section counts, search/filter, scope enable switches, create, edit, duplicate, delete, import/export and touch/keyboard reorder. Both views edit the same canonical saved preset rules, not copies; switching preset updates the active section. Character-scoped rules remain covered by SP06 and should have an independent section where applicable.
  - [ ] RX03 Copy and move single or selected rules Global ↔ current preset. Copy retains source and assigns distinct ID; move removes source only after destination is committed successfully; preserve rule content, flags, metadata, enabled state and relative order. Preview collisions/duplicate IDs, require explicit resolution, no silent overwrite, no accidental double execution. Revision conflicts and partial failure recover safely; no move to an unsaved/built-in preset without explicit destination creation.
  - [ ] RX04 Native ST global regex imports (single script JSON, multi-script exports; support settings extraction if format confirmed), preserve unknown fields, IDs where possible, order, scope and all native fields. Explicit merge/replace choice and import report. Export single/bulk global scripts and preset-embedded scripts in ST-compatible format, round-trip with pinned ST release and realistic Sola fixtures. Migrate existing Constellations display-only browser rules non-destructively, with report and no duplicates.
  - [ ] RX05 Regex Tester in central manager and individual editor: scratch input, find/replace, flags, matches and captures, count, before/after, syntax errors, placement/role, depth, display/prompt/edit mode, macro sample context, test one rule or complete active chain with per-rule trace. Use same runtime semantics, bounded isolated worker with timeout; no writing to chats, no provider calls, render output as inert text by default. Display markup preview only through safe renderer.
  - [ ] RX06 Full runtime parity: global + active preset + applicable character scope, order and scope enable semantics verified against pinned ST source; placement, markdownOnly/promptOnly/runOnEdit, trimStrings, substituteRegex, minDepth/maxDepth, flags/capture replacements and unknown-field diagnostics. Separate Original/Display/Prompt; no double recap/statblock stripping or duplicate native rendering. Tests for streaming final projection, swipes, switching preset, import/copy/move persistence, duplicate detection, backup/restore and mobile UI. No claim of parity until fixtures pass.
  - [ ] WI01 Audit upstream World Info schema and exact matching/position/budget/state semantics; synthetic golden fixtures.
  - [ ] WI02 Preserve known and unknown JSON fields, IDs, types, order, metadata and extensions during import/edit/export. No silent loss or reinterpretation.
  - [ ] WI03 Detailed editor: primary/secondary keys, AND/OR/NOT matching, regex, constant/disabled/selective, probability, case/whole-word, scan depth/sources, priority/order, position, depth/role, recursion controls, groups/weights, sticky/cooldown/delay, outlets, budgets and character filters where supported by pinned ST.
  - [ ] WI04 Runtime activation parity for global, character-linked, chat-linked and embedded lore; preview/activation trace, budget accounting, per-story/branch state isolation and explicit unsupported-field diagnostics.
  - [ ] WI05 Two-way round-trip ST → Constellations → ST and Constellations → ST → Constellations, including edited and unedited complex entries, unknown-field preservation, valid ST import and equivalent activation on fixed histories. Report any version-specific incompatibilities.
  - [ ] WI06 Detailed mobile-friendly searchable/filterable entry editor, collapsible advanced settings, bulk operations and per-entry activation inspection. Native-only metadata must not corrupt ST exports.
- [ ] P09.9 Migration Studio: staged copy-based import of ST chats, personas, cards, portraits/assets, lorebooks, presets, regex, profiles and memory formats; preview, explicit selection, validation, deduplication, rollback, migration report. Never write into live ST directory. Final migration/recovery acceptance remains P12.

### P09.4 implementation checkpoint
- [x] Automatic local draft planning on saved mutations, fallback for missing recap, review-first, pause/discard, protected tail and stale-source guard.
- [x] Configurable recap target, automatic epoch grouping of contiguous approved volumes, independent reserve and inspector. Epochs group volumes only; hierarchical compaction remains P09.6.
- [x] Streaming model draft checkpoints, frozen input, continuation across providers, explicit save to local draft and backup inclusion implemented; mocked regression tests added.
- [x] P09.4 CI 47731258566 passed.
- [ ] P09.4 actual provider/device validation. Automatic paid generation is not enabled; epochs are groups, not semantic consolidation.

### P09.5 implementation checkpoint
- [x] Independent Genesis and Anima toggles (Summary-only disables both), isolated model-assisted extraction from full selected source rows, strict JSON and exact quote validation, ASK, persistent candidates and reports.
- [x] Editable candidates, independent mixed batch review, source digest checkpoints, proposed bilingual entity/alias registry with explicit approval and no automatic merging.
- [x] Reviewed Anima current-state replay by explicit slot, old state retained in ledger; non-current/unknown scope and HIDDEN facts never overwritten by latest-value logic; same-source contradictory state blocks compilation. Literal obligation due dates retained.
- [x] P09.5 CI 47732316405 passed.
- [ ] P09.5 real provider and Android verification; automatic scheduled extraction, richer temporal/reveal/obligation graph, branch inheritance, canonical subject linkage and semantic retrieval remain open (P09.6–P09.7). Exact quotes are provenance, not proof of interpretation/completeness.

### Chronicle native UI refinement
- [x] Compact original-style Sola Chronicle dashboard, chat switch, recap target, recent tail, auxiliary profile/output before draft, progress/status, Reserve slider, collapsible Foundation/Eternal/Evidence/registry, native silver glass styling. One atomic settings revision. CI 47732527338 passed.
- [ ] Original Chronicle feature parity: Quick/Balanced/Thorough, Star Echo, original-narrative audit/repair, Process all, semantic navigators and complete import/export. Only expose controls when their behavior is implemented; no fake active switches. Continue P09.6–P09.9.

### Shared Chronicle configuration
- [x] Server-persisted shared settings for existing and new RP chats, explicit per-chat override, shared/local scope, global profile reference and output/context/prompt, backup inclusion. Enable and active memory remain per chat; no mass rewriting of revisions or auto paid requests. CI 47732934534 passed.

### P09.6 implementation checkpoint
- [x] Opt-in reviewed per-volume Stable Memory backbones, exact protected excerpts, immutable full Deep Archive, conservative marked-secret full-volume protection and mandatory approved hidden records.
- [x] Local bilingual cue/unique alias ranking, budgeted optional full-volume recall without displacing allocated history, recall diagnostics; no extra provider requests.
- [x] Reviewed evidence-linked relations with temporal guards, no automatic reveal or obligation closure; source-bound prefix inheritance of approved memory in opt-in branches, no pending jobs.
- [x] P09.6 CI 47733691437 passed.
- [ ] P09.6 generated backbone/audit workflow, robust semantic recall beyond local cues, hierarchical epoch compression, richer epistemic/temporal graph, real long-history and device validation. Reviewed backbone does not guarantee semantic completeness. Recall budget and count follow shared/local Chronicle configuration; activation stays per chat.

- [x] Reader tail hotfix: remove artificial last-row alignment scroll range; preserve terminal navigation, measured tail-follow, and disable vertical elastic overscroll. Unit and mobile/desktop browser regressions added; CI 47734080308 all jobs passed.

- [x] Silver starlight loader restored from owner video: charcoal backdrop, central constellation, falling silver stars, original motto; delayed display for startup catalog request and real bulk JSONL import file counts. Reduced-motion support. Browser regression added; CI 47734414997 passed.
- [ ] P09.9 Migration Studio: reuse operation-bound loader with actual scan/copy/verify stages, progress, failure report and safe cancellation where supported. No artificial waits.

### P09.7 stabilization increment
- [x] Detect invalid and overlapping archive source coverage, duplicate volume/source IDs, recover surviving originals or block generation if they cannot fit. Protected history enforced even with reserve disabled; faster indexed archive validation and reverse allocation. Diagnostics distinguish missing/excluded source records from surviving fallback.
- [x] Deterministic synthetic regression matrix at 300, 1000, 3000, 10000 rows × 48k, 64k, 100k context; verify coverage, chronology, hidden records, Summary coexistence, budget accounting, source mutation and recall. Tests added, CI 47734848203 passed all jobs.
- [ ] Real long-story/provider/device test, full semantic completeness and epoch compaction, full recovery/migration acceptance. No claim of production readiness from synthetic fixtures alone.

### P09.8a — Regex Studio first implementation
- [x] Compact preset script rows in Prompt Engine and central Global/active Preset sections, independent switches, script editor, reorder, ST JSON import/export, destination-first individual copy/move with revision checks, bounded shared-engine tester and local legacy conversion. Server global rules included in backups and prompt compiler, display projections use the same engine.
- [ ] P09.8a CI; verify actual Sola exports, full native ST semantics, character scope, bulk transfer, edit/stream/depth replay, arbitrary macro parity, HTML visual compatibility and migration. Two-store move can retain both copies on conflict, explicitly reported; no data deletion before destination save. World Info follows P09.8b.

### P09.8b World Info first increment
- [x] ST-format entry editor with 25-row pagination, single expanded entry, search/filter/sort, batch enable/disable, duplicate, detailed settings and untouched-field preservation; existing JSON import/export remains native. Runtime: inherited scan controls, selected identity source scan, basic bounded recursion, budget bypass, and native placement/outlet projection. Regression fixtures added. CI pending.
- [x] Regex rows use two-line names and compact muted action icons; current preset remains a separate named section, even when empty. Universal thin silver scrollbars across nested lists, fields and panels. CI pending.
- [ ] Full WI01–WI06 parity remains open: timed effects, inclusion groups, vector retrieval, automation, character filters, decorators, global/character/chat scope parity, exact ST insertion order/budget/tokenizer/recursive selection and fixture round-trips. Current advanced fields are preserved but unsupported modes explicitly block generation; no 1:1 claim yet.

- [x] Character catalogue refinement: only framed tarot portraits and names, entire tile opens profile, compact one-row create/import. Persona cards open on click, small create button, consistent circled-star fallback. Regression coverage updated; CI pending. P09.8b CI 47736928911 passed.

- [x] Facet name is the active {{user}} name; Original retains parent name. New user rows use the selected facet name; previous rows remain unchanged. CI pending.

- [x] Explicit exact-name user history rename in persona binding, optional message range, revision/undo protection. Text/swipes untouched. Changed hashes intentionally trigger normal archive/evidence continuity checks. CI pending.

- [x] Native renderer controls separated above imported regex scopes, persisted server-side, safe readable fallback; per-rule display guard rejects newly generated foreign HTML while retaining original scripts and raw source. Prompt rules unchanged. CI pending.

- Catalogue CI 47737811743: core and Windows passed, browser failed because hidden file input and visible import button matched the same accessibility locator. Hidden input excluded from accessibility tree and test targets visible button; recheck pending.

### Starlight Velvet — soft interaction system
- [x] Phase I: shared short easing/durations, immediate press response, native panel/popover fades, localized swipe ink fade, stable portrait rails, portrait replacement after decode, reduced motion support, no animation of scroll or virtual row geometry. Browser tests added; CI pending. Actual device feel must be verified by owner.
- [ ] Phase II: streaming pacing and fold-height transitions only if measured safe, rapid interaction/scroll anchor benchmarks, deeper navigation transitions. No heavy animation dependencies.
- [ ] Migration gate: port original Chronicle linguistic resources (main 4cbba23d8fb5f75e9aedc7a367a42735bf58f853, 145,005,866 bytes under linguistic-local) as optional versioned local language pack; preserve licenses, lazy bounded shard cache, semantic bridge parity and quality tests. Current native recall is a small concept lexicon, not full original Chronicle semantics. Do not copy entire resources into frontend bundle.
- Previous CI 47738738125 core/Windows passed; browser quick persona test still expected parent name after agreed Facet gameplay name change. Updated expected tooltip to Adult; recheck pending.

- [x] Character selection opens most recently modified existing story, profile remains open. New character empty stage and true zero-row RP stories, optional greetings, star-triggered model-generated opening, no fake user message; exact motto without final punctuation. Added mock generation regression; CI pending.
- Velvet CI 47739616513: core/Windows passed, browser failures on duplicate appearance controls and library read. Disable exit display transitions for hidden menus/dialogs to ensure immediate semantic close; fresh CI required. P09.8c stateful lore runtime remains in progress, not shipped in this UI package.

### P09.8c — stateful World Info and scopes
- [x] Timed effects on original message count; sticky, cooldown, delay; pure Inspector projection; commit only with successful generation, undo/redo restore, clones copy, truncated branches and manual history edits reset conservatively. Entry signature invalidates changed records. No timers consumed by preview/failed generation.
- [x] Inclusion groups, multi-group names, sticky priority, scoring, override, deterministic weighted selection, recursion occupancy, trace reasons. Global/character/chat/embedded scopes with deduplication. Character filename/tag ID mapping, no guessing missing mappings. Summary reads same scopes without committing timers. Tests added; CI pending.
- [ ] Remaining parity: ST exact random/timed metadata migration and rewind semantics; original tag mapping import; character extra-book strategy and exact ordering; vector, automation, decorators, minimum activations, exact tokenizer/budget and complete fixture matrix. Scope lookup currently reads local identity catalogue; profile on large libraries. Do not mark full 1:1 yet.

- Character filters distinguish unknown imported tag mapping from explicitly verified empty tags; missing filename/tag mapping blocks rather than guesses. Previous empty-chat CI 47741288219 completed successfully.

- [x] Cartographer marginalia below portraits: one-based message number and actual API response duration in seconds on two lines, handwritten local font stack, subdued ink. Per-swipe timing, legacy ST timestamps, unknown/manual durations omitted; no external fonts. Tests added; CI pending.

- [x] P09.8c follow-up: embedded card extension alias projection and dialect-preserving edit fixture; clickable dismissible HTML guard opens Regex Studio and highlights affected exact scope/ID (index fallback for ID-less rules), legacy support. No script disable or history edit. Regression added; CI pending.
- [ ] Recheck desktop library import/read failure from CI 47742710168; clear pending search debounce on read/work click, cause not independently reproduced. Do not mark full ST parity or device gates complete.

- [x] P09.8c follow-up CI 47743846808 all three jobs green; prior desktop library failure not reproduced after fix. Full ST parity still open.
- [x] Linguistic Intelligence phase I implementation: pinned local pack installer, bounded worker-only shard loading, verified Az module, sense-aware RU/EN query expansion into optional Deep Archive recall, status/fallback and fixtures. CI pending. No third-party resource redistribution.
- [ ] Linguistic Intelligence: test actual 145 MB source pack, quantify cold/warm latency, heap/RSS on Android/Windows; port remaining original precision, semantic bridge, cognition windows, document morphology, multiword and WikDict; integrate safe evidence search and validate recall on original benchmark fixtures. Do not treat phase I as complete migration.

- [x] Linguistic Intelligence II implementation: original core vocabulary/precision primitives; fixed phrase and local semantic span search, typed detail ranking, query-local disambiguation; persistent lazy language worker with idle eviction, independent timeout and mocked service regressions. CI pending.
- [ ] Real resource and original benchmark validation; full Cognition/Resonance/Navigator evidence-level retrieval, explicit relationship direction, quality calibration and performance tests.

- [x] Chronicle auxiliary profile: Use current settings follows active story connection at start/resume, including story overrides, no media; regression added. CI pending.

- [x] Linguistic Intelligence III native first increment: original Cognition/Resonance/Semantic Bridge, verified passage/fact Navigator, manual search and source jump, scope/explicit relationship direction/validated graph, bounded optional recall reranking, tests. CI pending.
- [ ] Structured event metadata/fingerprints and original Navigator hierarchy integration; real full-pack and independent recall quality/performance benchmark. Review partial-search limits and Android timings before enabling broader retrieval.

- [x] Linguistic Intelligence IV native evidence metadata: cues/facets/anticipation/fingerprints/patterns/motifs/world lexicon, source-bound validation and review, manual editor, search-only integration and regression fixtures. CI pending.
- [ ] Verify phase IV CI and full-pack benchmark; structured multi-source ledger migration, real-world recall calibration, hierarchy, optional WikDict and Android latency/RSS. Do not claim original full parity yet.

- [x] Eternal Memory V first increment: reviewed multi-source evidence and source-safe branch/projection checks, epoch/volume/event Navigator hierarchy and individual exact-source links. CI pending.
- [ ] Actual local dictionary installation/benchmark and original structured ledger migration, Android RSS/latency, extractive hierarchy compaction proof if needed; prepare Migration Studio only after explicit compatibility review.

- [x] Native dictionary installation UI + verified staged local/download path; Git authentication required for private remote; cancellation and old-pack preservation. CI and real Git install pending.

- Owner-approved P09.9 scope: include background images (and verified chat bindings); exclude themes, custom CSS, appearance/UI preferences and data of other extensions. Chronicle/Genesis/Anima/Identity Registry/Summary remain explicitly included. No unsupported group conversion or source writes.
- [x] P09.9a initial preflight: local read-only directory inventory, profile selection, bounded counts and settings count-only parsing, explicit limitations, cancellable UI. CI pending. No import yet.
- [ ] P09.9b: manifest and content validation, transactional copy, stable ID/reference mapping, dedup and recovery; Chronicle browser-state export adapter; round-trip and real migration acceptance.

- [ ] Publish verified 534-file bundle in private dev via `npm run linguistic:vendor -- <local Chronicle path> --publish`; bundled-runtime support and hash checks implemented; connector transfer incomplete. Then test normal updater + real full-pack benchmark.

- [x] P09.9b.1 implementation: optional read-only SHA-256/content preflight with bounded reads, stable manifest fingerprint, format diagnostics and within-family duplicate hints. Source identities are never merged. CI pending. Actual copy, binding resolution, settings/memory adapters, transaction/recovery and end-to-end migration remain open.

- [x] P09.9b.2–6 first integrated snapshot implementation: verified copies, separate native root, stable source mapping, supported identities/presets/scripts/images, explicit browser bridge, inactive legacy Summary and source-verified Chronicle main-format volumes/epoch groups, immutable source export, repeat fingerprint and rollback-by-root. Added fixtures; CI pending. Full legacy Genesis/Anima/identity semantic conversion, browser-state export collection, full profile/attachment/binding parity, larger libraries and real recovery acceptance remain open. No live merge.

- [x] Starlight Updater dev implementation: local settings panel, explicit current-upstream check, verified fast-forward only, dirty/divergent/stale/dependency and registered-session guards, active HTTP operation exclusion, persistent launcher restart and browser reload. Local Git fixture and mocked UI regression added. CI pending; actual Windows/Termux restart and recovery after interruption remain open.
