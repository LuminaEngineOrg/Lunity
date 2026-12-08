# Дорожная карта Lunity (Roadmap: v0.1 → v0.21)

**Lunity** — кроссплатформенная десктопная IDE для создания 3D-игр (идейный аналог **Unity**), построенная поверх движка **[LuminaEngine](https://github.com/LuminaEngineOrg/LuminaEngine)** и напрямую работающая с ассетами, материалами, шейдерами, префабами и **Live Link** из **[LuBench](https://github.com/LuminaEngineOrg/LuBench)**.

> **Технологический стек:** `Tauri v2` + `Rust` + `React` + `TypeScript` + `Vite` + `Zustand` + `Three.js` + `@lumina-engine/core`.  
> **Нативные форматы экосистемы:** `.lunity` (проект), `.luscene` (сцена), `.luprefab` / `.luprefab.json` (префаб), `.luasset.json` (ассет LuBench), `.lushader.json` (шейдер), `.lubench` (воркспейс LuBench), `.luinput.json` (карта ввода), `.glb / .gltf / .obj`.

---

## Сводная таблица версий

| Этап | Версия | Фокус релиза | Статус |
| :---: | :---: | :--- | :---: |
| **0** | `v0.1` | Каркас IDE, Project Hub и модульный Dock-интерфейс | ✅ Выполнено |
| **1** | `v0.2` | Scene Viewport, 3D-навигация и Gizmos | ✅ Выполнено |
| **2** | `v0.3` | Hierarchy, Inspector и Component System | ✅ Выполнено |
| **3** | `v0.4` | Project Browser, Asset Pipeline и прямая интеграция с LuBench | ✅ Выполнено |
| **4** | `v0.5` | LuBench Live Link и горячая синхронизация ассетов | ✅ Выполнено |
| **5** | `v0.6` | Play Mode, Game View и Console | ✅ Выполнено |
| **6** | `v0.7` | Система префабов (Prefabs, Variants & Overrides) | ✅ Выполнено |
| **7** | `v0.8` | Встроенный Script Editor (JS / TS) и Hot-Reload | ⬜ Запланировано |
| **8** | `v0.9` | Физика, коллайдеры и Joint Rig Editor | ⬜ Запланировано |
| **9** | `v0.10` | Материалы, шейдеры, освещение и Post-Processing | ⬜ Запланировано |
| **10** | `v0.11` | Камеры, Input System и Touch Controls | ⬜ Запланировано |
| **11** | `v0.12` | Animation Editor, State Machine и Timeline | ⬜ Запланировано |
| **12** | `v0.13` | Аудио-студия и Mixer (`AudioEngine`) | ⬜ Запланировано |
| **13** | `v0.14` | VFX и редактор систем частиц (`ParticleSystem`) | ⬜ Запланировано |
| **14** | `v0.15` | Редактор ландшафтов (Terrain) и Level Design Tools | ⬜ Запланировано |
| **15** | `v0.16` | Редактор игрового UI (Canvas / HUD Designer) | ⬜ Запланировано |
| **16** | `v0.17` | ИИ, Навигация (NavMesh) и Визуальный скриптинг | ⬜ Запланировано |
| **17** | `v0.18` | Профайлер, оптимизация рендера и Multi-Scene | ⬜ Запланировано |
| **18** | `v0.19` | Build Pipeline: экспорт игр под Web, Desktop и Mobile | ⬜ Запланировано |
| **19** | `v0.20` | Плагины IDE, встроенный AI/MCP-сервер и Git Tools | ⬜ Запланировано |
| **20** | `v0.21` | Стабилизация, демо-проекты, документация и CI/CD-релиз | ⬜ Запланировано |

---

## Этап 0 — Каркас IDE, Project Hub и модульный Dock-интерфейс (`v0.1` — выполнено)

Фундамент настольной среды разработки в едином визуальном и архитектурном стиле с **LuBench**.

- [x] **Каркас приложения** на `Tauri v2 + Rust + React + TypeScript + Vite + Zustand + Three.js` с подключением ядра `@lumina-engine/core` (v2.0+).
- [x] **Project Hub (Launcher):** создание, открытие и список недавних проектов (`project.lunity.json`), стартовые шаблоны (*Empty 3D*, *First-Person*, *Physics / Vehicle Sandbox*), привязка пути к `LuminaHub` и `LuBench`.
- [x] **Unity-style Dockable Layout:** перетаскиваемые вкладки и сплит-панели (`Scene`, `Game`, `Hierarchy`, `Inspector`, `Project`, `Console`), пресеты раскладки (*Default*, *2 by 3*, *Wide*, *Tall*), сохранение состояния окон.
- [x] **Ядро команд и UX:** глобальный стек **Undo / Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`), главное меню (`File / Edit / Assets / GameObject / Component / Window / Build`), тёмная и светлая темы, мультиязычность (`EN` / `RU` / `DE`).

---

## Этап 1 — Scene Viewport, 3D-навигация и Gizmos (`v0.2` — выполнено)

Полноценное 3D-окно сцены с привычной для Unity-разработчиков эргономикой.

- [x] **Scene View поверх `LuminaEngine` (`Renderer` + `Scene`):** бесконечная адаптивная сетка (Infinite Grid), оси координат и кликабельный **Orientation Gizmo** (Top / Front / Right / Perspective ↔ Orthographic).
- [x] **Навигация камеры в стиле Unity:** `RMB + WASD / Q / E / Shift / Scroll` (свободный полёт), `Alt + LMB` (орбита), `MMB` (панорамирование), `F` (фокус на выделенном `GameObject`), двойной клик по объекту в Hierarchy.
- [x] **Инструменты трансформации (`Q / W / E / R`):** режимы Hand / Move / Rotate / Scale, переключение `Local / Global` и `Pivot / Center`, **Snapping** (Grid Snap, Vertex Snap `V`, Angle Snap, Surface Snap).
- [x] **Режимы отображения и Gizmos:** *Shaded*, *Wireframe*, *Shaded Wireframe*, *Albedo*, *Normals*; кликабельные иконки камер, источников света, аудио и коллайдеров в 3D-пространстве.

---

## Этап 2 — Hierarchy, Inspector и Component System (`v0.3` — выполнено)

Полное управление деревом `GameObject` и системой компонентов `LuminaEngine`.

- [x] **Окно Hierarchy:** создание примитивов, пустых `GameObject`, света, камер и аудио; drag-and-drop переподчинение (`parent-child`), мультивыделение, дублирование (`Ctrl+D`), переименование (`F2`), поиск/фильтрация, флаги видимости (`Eye`) и блокировки (`Lock`).
- [x] **Динамический Inspector:** инспекция `Transform` (Position / Rotation / Scale с плавным перетаскиванием чисел), включение/выключение и сортировка компонентов, меню `Add Component` с нечётким поиском, копирование/вставка параметров, мультиредактирование.
- [x] **Теги, слои и флаги:** редактор `Tags`, `Layers` (прямая связь с `CollisionLayers`) и `Static`-флагов (`Batching`, `LOD`, `Navigation`, `Occlusion`).
- [x] **Сериализация сцен (`.luscene`):** сохранение, загрузка, автосохранение и индикатор несохранённых изменений (`*`) через `SceneSerializer` из `LuminaEngine`.

---

## Этап 3 — Project Browser, Asset Pipeline и прямая интеграция с LuBench (`v0.4` — выполнено)

Главное преимущество Lunity — работа с ассетами **LuBench** напрямую, без ручного экспорта и конвертаций.

- [x] **Окно Project / Asset Browser:** двухпанельное дерево каталогов + сетка карточек с автогенерацией 3D-миниатюр, тегами, фильтрами (`t:Prefab`, `t:Material`, `t:Shader`, `t:Script`, `t:Scene`) и нативным файловым вотчером в Rust-бэкенде.
- [x] **Нативный импорт ассетов LuBench:** прямое чтение и кэширование `.luasset.json`, `.luprefab.json`, `.lushader.json`, `.lubench` Workspace, `.glb/.gltf` (включая скелеты и Animation Clips), `.obj` и PBR-карт (`Albedo / Normal / Roughness / Metalness / AO / Height / Emissive`) через `LuAssetLoader` и `AssetManager`.
- [x] **Drag & Drop в сцену и Inspector:** перетаскивание ассетов из Project Browser прямо на поверхность в Scene View (с автовыравниванием по нормали) или в слоты компонентов Inspector.
- [x] **Метафайлы (`.meta`) и Round-trip с LuBench:** устойчивые GUID-ссылки при переименовании/перемещении файлов + контекстное действие **«Open in LuBench»** для мгновенной доработки модели, текстуры или шейдера.

---

## Этап 4 — LuBench Live Link и горячая синхронизация ассетов (`v0.5` — выполнено)

Непрерывная связка *«изменил в LuBench → мгновенно увидел в Lunity»*.

- [x] **Встроенный Live Link клиент:** подключение к WebSocket-серверу LuBench (`ws://127.0.0.1:47822`, совместимо с `LuBench/src-tauri/src/livelink.rs` и `LiveLinkClient` из LuminaEngine), автопоиск сессии и статус в верхней панели.
- [x] **Горячее обновление в реальном времени:** живая подмена мешей (`asset:update`), PBR-материалов (`material:update`), GLSL-шейдеров (`shader:update`), коллайдеров, шарниров и префабов во всех инстансах открытой сцены без перезагрузки.
- [x] **Синхронизация окружения и контроль изменений:** синхронизация HDRI / пресетов света с вьюпортом LuBench, лог прилетевших обновлений, кнопки **Apply to Project Disk** и **Revert Live Override**.

---

## Этап 5 — Play Mode, Game View и Console (`v0.6` — выполнено)

Мгновенный запуск, тестирование и отладка игры прямо внутри IDE.

- [x] **Панель Play / Pause / Step:** запуск изолированного цикла `LuminaEngine` (`Engine` + `TimeManager` с регулировкой `timeScale` и пошаговым `fixedUpdate`), подсветка интерфейса в режиме Play.
- [x] **Снимок и откат сцены:** автоматическое сохранение снапшота сцены перед Play и чистый откат после Stop + опция *Copy Component Changes* для переноса удачных правок из Play Mode обратно в Edit Mode.
- [x] **Окно Game View:** рендер с активной `CameraComponent`, выбор соотношения сторон и разрешений (`16:9`, `21:9`, `1920×1080`, `Mobile Portrait/Landscape`, `Free Aspect`), `Maximize on Play`, `Mute Audio`, оверлей статистики (`FPS`, `Frame Time`, `Draw Calls`, `Triangles`, `VRAM`).
- [x] **Окно Console:** перехват `log / warn / error` и необработанных исключений рантайма, группировка одинаковых сообщений (*Collapse*), фильтры, стек-трейс с кликабельным переходом к строке кода, `Error Pause` и `Clear on Play`.

---

## Этап 6 — Система префабов (`Prefabs, Variants & Overrides`) (`v0.7` — выполнено)

Масштабируемая сборка уровней на базе переиспользуемых шаблонов объектов.

- [x] **Создание и инстанцирование `.luprefab`:** создание префаба перетаскиванием любого `GameObject` (или дерева) из Hierarchy в Project Browser поверх `PrefabSystem`.
- [x] **Prefab Isolation Mode:** отдельный режим редактирования префаба в изолированном вьюпорте с навигацией по хлебным крошкам (*Scene → Prefab → Nested Prefab*).
- [x] **Nested Prefabs & Prefab Variants:** поддержка вложенных префабов и вариантов с наследованием структуры и переопределением свойств.
- [x] **Инспектор Overrides:** визуальная индикация изменённых полей инстанса, сравнение diff, массовые операции **Apply All / Revert All / Unpack** и бесшовная совместимость с `.luprefab.json` из LuBench.

---

## Этап 7 — Встроенный Script Editor (JS / TS) и Hot-Reload (`v0.8`)

Удобное написание игровой логики без обязательного переключения контекста.

- [ ] **Встроенный редактор кода (Monaco):** подсветка и проверка типов TypeScript/JavaScript, полное автодополнение по `.d.ts` декларациям `@lumina-engine/core`, генератор шаблонов `Component` (`onStart`, `onUpdate`, `fixedUpdate`, `onDestroy`, `onTriggerEnter`, `onCollisionEnter`).
- [ ] **Serialized Properties в Inspector:** декларация инспектируемых полей пользовательских скриптов (`number`, `Range`, `string`, `boolean`, `Vector3`, `Color`, `GameObject`, `Prefab`, `AssetRef`, `Enum`) для настройки геймплея без правки кода.
- [ ] **Быстрая сборка и Hot-Reload:** инкрементальная пересборка скриптов (`esbuild`) с сохранением сериализованных параметров компонентов в сцене + кнопка открытия проекта во внешней IDE (VS Code / Cursor).

---

## Этап 8 — Физика, коллайдеры и Joint Rig Editor (`v0.9`)

Визуальная настройка физической симуляции `LuminaEngine` v2.0.

- [ ] **Интерактивные коллайдеры в Scene View:** визуальные 3D-манипуляторы редактирования размеров и смещений для `BoxCollider`, `SphereCollider`, `CapsuleCollider` (включая `stepHeight`), `HeightfieldCollider` и `MeshCollider` (`TriangleBVH` с автоподгонкой по мешу).
- [ ] **RigidBody и матрица слоёв:** настройка параметров `RigidBody` (масса, drag, гравитация, кинематика, заморозка осей, режим `Trigger`) и визуальная **Layer Collision Matrix** поверх `CollisionLayers`.
- [ ] **Joint Rig Editor:** визуальная настройка всех шарниров `Joint` (`weld`, `hinge`, `wheel`, `lever`, `slider`, `spring`) с отображением якорей, осей, лимитов вращения/хода и жёсткости пружин прямо во вьюпорте.
- [ ] **Physics Debugger:** визуализация Broadphase (`SpatialHashGrid` / `Octree`), точек контакта, векторов скорости и лучей `raycast` / `sphereCast` / `overlapSphere` во время Play Mode.

---

## Этап 9 — Материалы, шейдеры, освещение и Post-Processing (`v0.10`)

Полный визуальный контроль графического пайплайна `LuminaEngine`.

- [ ] **Material Inspector & 3D Preview:** редактирование PBR-материалов (карты `Albedo / Normal / Roughness / Metalness / AO / Height / Emissive`, прозрачность, Alpha Cutout, Double-Sided, UV tiling/offset) с вращаемым превью-мешем.
- [ ] **Редактор шейдеров (`ShaderSystem` & `CustomMaterial`):** прямая работа с `.lushader.json` из LuBench, автогенерация UI-контролов для всех `uniforms`, встроенная правка GLSL с валидацией (`validateGLSL`) и быстрый переход в **Shader Graph** LuBench.
- [ ] **Lighting & Environment Window:** управление Directional / Point / Spot / Hemisphere-светом, тенями, процедурным небом (`createProceduralSky`), HDRI / PMREM-картами, туманом и пресетами `ENVIRONMENT_PRESETS`.
- [ ] **Post-Processing Volumes:** визуальная настройка `PostProcessingPipeline` (`Bloom`, `Tone Mapping: ACES Filmic / AgX / Neutral / Reinhard`, `SSAO`, `FXAA / SMAA`, `Color Grading`, `Vignette`) с глобальными и локальными зонами смешивания.

---

## Этап 10 — Камеры, Input System и Touch Controls (`v0.11`)

Унифицированная система камер и кроссплатформенного управления.

- [ ] **Визуальный редактор камер (`CameraComponent`):** отображение пирамиды видимости (frustum) в Scene View, всплывающее окно Camera Preview при выборе камеры, настройка FOV, Near/Far, приоритета и масок рендера.
- [ ] **Контроллеры камер и Virtual Rigs:** настройка `OrbitCamera`, `FirstPersonCamera`, `FollowCamera` прямо в Inspector, плавные переходы между камерами, сглаживание (damping) и эффекты тряски (camera shake).
- [ ] **Input Action Editor:** визуальный редактор схем управления поверх `InputManager` и `TouchControls` (клавиатура, мышь, геймпад, экранные джойстики/кнопки) с сохранением в `.luinput.json` и проверкой нажатий в реальном времени.

---

## Этап 11 — Animation Editor, State Machine и Timeline (`v0.12`)

Инструменты для оживления персонажей, механизмов и постановки сцен.

- [ ] **Animation Window (`AnimationComponent`):** импорт и просмотр скелетных `glTF` Animation Clips из **LuBench**, редактор ключевых кадров для Transform, костей, свойств компонентов и uniforms шейдеров (Dope Sheet + Curves Editor).
- [ ] **Animator State Machine:** визуальный граф состояний (`defineState` / `setState` / `crossFadeTo`) с параметрами переходов (`float / int / bool / trigger`), условиями, длительностью кроссфейда и живой подсветкой текущего состояния в Play Mode.
- [ ] **Keyframe Events & Cutscene Timeline:** расстановка событий `addKeyframeEvent` / `EventBus` прямо на шкале времени + многодорожечный секвенсор кат-сцен (камеры, анимации, активация объектов, аудио).

---

## Этап 12 — Аудио-студия и Mixer (`AudioEngine`) (`v0.13`)

Интегрированная работа со звуком и микшированием.

- [ ] **Инспектор аудио и 3D-зоны (`AudioSourceComponent`):** отображение звуковой волны (waveform), прослушивание клипов в редакторе, настройка 2D/3D-режима и визуальные 3D-сферы затухания (`minDistance` / `maxDistance`) в Scene View.
- [ ] **Audio Mixer Window:** настройка шин `master`, `music`, `sfx`, `ui` и пользовательских шин, фейдеры громкости, `Mute / Solo`, живые пик-метры в Play Mode и пресеты микса (Snapshots).
- [ ] **Procedural Sound Lab:** визуальный синтезатор звуков поверх `createProceduralSound` (выстрелы, шаги, моторы, UI-сигналы) с сохранением пресетов напрямую в ассеты проекта.

---

## Этап 13 — VFX и редактор систем частиц (`ParticleSystem`) (`v0.14`)

Высокопроизводительные визуальные эффекты в 1 draw call на эмиттер.

- [ ] **Визуальный редактор `ParticleSystem`:** панель предпросмотра в Scene View (*Play / Pause / Restart / Burst / Speed*) поверх GPU-инстансированного эмиттера `LuminaEngine`.
- [ ] **3D-гизмо эмиттеров и кривые:** визуальное редактирование форм (`point`, `sphere`, `cone`, `box`), интерактивный **Curve Editor** (`sizeOverLifetime`, скорость, вращение) и **Color Gradient Editor** (`colorOverLifetime`).
- [ ] **Библиотека пресетов и LuBench-шейдеры:** встроенные пресеты (`fire`, `smoke`, `sparks`, `trail`, `magic`), назначение кастомных мешей и `.lushader.json` из LuBench на частицы, сохранение VFX как `.luprefab`.

---

## Этап 14 — Редактор ландшафтов (Terrain) и Level Design Tools (`v0.15`)

Инструменты быстрого создания открытых миров, трасс и игровых локаций.

- [ ] **Terrain Sculpting & `HeightfieldCollider`:** генерация ландшафта по карте высот или процедурному шуму, кисти скульпта (*Raise / Lower*, *Smooth*, *Flatten*, *Stamp*, *Erosion*) с автоматической синхронизацией физического `HeightfieldCollider`.
- [ ] **Splatting и Foliage Brush:** многослойное PBR-рисование поверхности текстурами из LuBench, кисть рассаживания растительности и пропсов с автоматической упаковкой в `InstanceBatcher`.
- [ ] **Greyboxing и Spline Tools:** быстрый левел-дизайн примитивами/CSG-блоками и 3D-сплайны (дороги, ограждения, гоночные треки, реки) с возможностью отправить выделенный блок в **LuBench** на финальную детализацию.

---

## Этап 15 — Редактор игрового UI (`Canvas / HUD Designer`) (`v0.16`)

Визуальная сборка меню, инвентаря и внутриигрового HUD.

- [ ] **2D Canvas Editor:** визуальная раскладка с якорями (`Anchors`), пивотами, адаптивным масштабированием под разные экраны (`Screen Space Overlay`) и 3D-интерфейсами в мире (`World Space UI`).
- [ ] **Библиотека виджетов:** `Panel`, `Text`, `Image`, `Button`, `Slider`, `ProgressBar`, `Toggle`, `InputField`, `ScrollView`, `Flex / Grid Layout`, индикаторы HUD (здоровье, спидометр, прицел, миникарта).
- [ ] **Связывание с логикой:** привязка UI-событий (`onClick`, `onValueChanged`) к `EventBus` и методам компонентов прямо в Inspector, стилизация тем и переходы между экранами меню.

---

## Этап 16 — ИИ, Навигация (NavMesh) и Визуальный скриптинг (`v0.17`)

Инструменты для поведения NPC и быстрого прототипирования механик без рутинного кода.

- [ ] **NavMesh Baker & Pathfinding:** запекание навигационной сетки по статической геометрии и Terrain (радиус/высота агента, `stepHeight`, макс. угол склона, Off-Mesh Links), `NavMeshObstacle`, компонент `NavMeshAgent` и визуализация путей в Scene View.
- [ ] **Visual Scripting (Event Graph):** опциональный нодовый граф логики поверх `EventBus` и API `LuminaEngine` (триггеры, ветвления, таймеры, спавн префабов, смена сцен, анимации и звук) с экспортом в чистый JS/TS код.
- [ ] **AI & Sensor Debugger:** визуализация активных состояний ИИ-агентов, маршрутов, конусов обзора и сенсоров (`raycast` / `overlapSphere`) в режиме Play Mode.

---

## Этап 17 — Профайлер, оптимизация рендера и Multi-Scene (`v0.18`)

Профессиональные инструменты для достижения стабильных 60+ FPS на больших проектах.

- [ ] **Performance Profiler Window:** графики реального времени на базе `DebugOverlay` / `DebugSystem` — CPU Frame Time (Update / FixedUpdate / Physics / Render), GPU Draw Calls, Triangles, число геометрий/текстур, потребление памяти и профилирование отдельных скриптов.
- [ ] **Render Optimization Inspector:** визуальная настройка **`LODComponent`** (ползунок дистанции переключения `LOD0 / LOD1 / LOD2` + интеграция с LOD-генератором LuBench), анализ статического батчинга **`InstanceBatcher`** и настройка **`CullHintComponent`** (Frustum / Distance / Screen-size).
- [ ] **Multi-Scene & Streaming:** работа с несколькими открытыми сценами через `SceneManager`, аддитивная загрузка уровней, настройка `Build Scene List` и базовый стриминг чанков мира.

---

## Этап 18 — Build Pipeline: экспорт игр под Web, Desktop и Mobile (`v0.19`)

Превращение проекта Lunity в готовый дистрибутив игры в один клик.

- [ ] **Build Settings Window:** выбор сцен сборки, метаданных приложения (название, иконка, версия, splash screen), переключение профилей *Development* (с `DebugOverlay` и логами) и *Release* (минификация, tree-shaking).
- [ ] **Web Build (HTML5 / PWA):** автономная сборка через Vite/esbuild, оптимизация текстур и ассетов (`.luasset` / `.luscene`), кастомный preloader и кнопка **Build & Run** с локальным сервером.
- [ ] **Desktop & Mobile Export:** упаковка нативных десктопных билдов (**Windows `.exe`**, **Linux `.AppImage`**, **macOS `.app`** через Tauri-рантайм) и мобильная сборка (PWA / Capacitor с автоматической конфигурацией `TouchControls`).

---

## Этап 19 — Плагины IDE, встроенный AI/MCP-сервер и Git Tools (`v0.20`)

Расширяемость редактора, командная работа и глубокая поддержка AI-ассистентов.

- [ ] **Editor Plugin API & Package Manager:** расширение самой IDE на TypeScript — кастомные окна, кастомные инспекторы компонентов, меню, валидаторы ассетов и менеджер пакетов `@lumina-engine/*` / сторонних модулей.
- [ ] **Встроенный MCP-сервер Lunity:** локальный HTTP MCP-сервер в Rust-бэкенде Tauri (по аналогии с `LuBench/src-tauri/src/mcp.rs`), позволяющий AI-агентам читать и изменять дерево сцены, спавнить ассеты LuBench, настраивать компоненты, управлять Play Mode, читать Console и снимать скриншоты Scene/Game View.
- [ ] **Git & Project Health Tools:** встроенная панель статуса Git, diff-friendly текстовые форматы `.luscene` / `.luprefab` / `.meta`, сканер битых ссылок (*Missing Scripts / Missing Assets*) и ротация резервных копий.

---

## Этап 20 — Стабилизация, демо-проекты, документация и CI/CD-релиз (`v0.21`)

Доведение IDE до готового к полноценному производству релиз-кандидата.

- [ ] **Тестирование и устойчивость:** автоматические тесты сериализации сцен/префабов, сквозные интеграционные тесты пайплайна `LuBench → Lunity → LuminaEngine`, стресс-тесты сцен на 1000+ объектов и аудит утечек WebGL/GPU памяти при многократных циклах Play/Stop.
- [ ] **Эталонные демо-проекты и Onboarding:** встроенные учебные проекты (3D-гонка на `Joint` + ассеты LuBench, FPS-арена, Third-Person платформер) и интерактивное руководство первого запуска.
- [ ] **Документация, CI/CD и интеграция с LuminaHub:** полная справка по IDE и горячим клавишам, GitHub Actions сборка инсталляторов для **Windows (`.msi` / `.exe`)**, **Linux (`.AppImage` / `.deb`)** и **macOS (`.dmg`)**, автообновление Tauri и управление версиями Lunity через **LuminaHub**.

