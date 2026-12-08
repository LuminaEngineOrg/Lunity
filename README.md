# Lunity

**Lunity** — кроссплатформенная десктопная IDE для разработки 3D-игр (аналог **Unity**), работающая на движке **[LuminaEngine](https://github.com/LuminaEngineOrg/LuminaEngine)** с нативной поддержкой ассетов, префабов, шейдеров и **Live Link** из **[LuBench](https://github.com/LuminaEngineOrg/LuBench)**.

> Статус проекта: **Активная разработка — реализованы Этапы 0–9 (`v0.1` → `v0.10`)**  
> Полный план развития от `v0.1` до `v0.21` (20 этапов) — в **[ROADMAP.md](ROADMAP.md)**.

### Быстрый старт

```bash
npm install

# Запуск в браузере (порт 1430 — не конфликтует с LuBench на 1420)
npm run dev

# Запуск нативного десктопного приложения Tauri v2
npm run tauri dev

# Прогон unit-тестов (Vitest) и production-сборки
npm test
npm run build
```

---

## Экосистема LuminaEngineOrg

```mermaid
flowchart LR
    LB["LuBench\n3D-модели, PBR-текстуры,\nShader Graph, анимации, префабы"]
    LU["Lunity IDE\nСцены, компоненты, скрипты,\nфизика, UI, профайлер, сборка"]
    LE["LuminaEngine\n3D-движок на Three.js\nECS, Физика 2.0, Аудио, VFX"]
    HUB["LuminaHub\nЛаунчер и управление\nпроектами и версиями"]

    LB -- ".luasset / .luprefab / .lushader\n+ Live Link WS" --> LU
    LU -- "Рантайм и Build Pipeline\n(Web / Desktop / Mobile)" --> LE
    HUB -. "Запуск и обновления" .-> LB
    HUB -. "Запуск и обновления" .-> LU
```

---

## Ключевые особенности

- **Нативный рантайм LuminaEngine (`@lumina-engine/core` v2.0+):** сцена в редакторе рендерится и симулируется тем же движком, на котором работает финальная игра (`Scene`, `GameObject`, `Component`, `PhysicsEngine`, `PostProcessingPipeline`, `AudioEngine`, `ParticleSystem`, `AnimationComponent`, `SceneSerializer`).
- **Прямая работа с ассетами LuBench без конвертации:** мгновенная загрузка `.luasset.json`, `.luprefab.json`, `.lushader.json`, `.lubench` Workspace и `.glb/.gltf` со скелетной анимацией, коллайдерами, `RigidBody`, шарнирами `Joint` и LOD-уровнями.
- **Live Link (`ws://127.0.0.1:47822`):** правки геометрии, PBR-карт и GLSL-шейдеров в **LuBench** в реальном времени обновляют объекты внутри открытой сцены **Lunity**.
- **Привычный Unity-workflow:** модульные dock-панели (`Scene`, `Game`, `Hierarchy`, `Inspector`, `Project`, `Console`), Play / Pause / Step с откатом сцены, Prefabs & Variants, встроенный TypeScript/JS редактор с Hot-Reload, Physics/Joint/Animation/Audio/VFX/Terrain/UI редакторы и Build Pipeline под Web, Desktop и Mobile.
- **AI-ready архитектура:** запланированный встроенный MCP-сервер (по аналогии с `LuBench`) для автоматизации сборки сцен, отладки и тестирования через AI-агентов.

---

## Планируемый технологический стек

| Слой | Технологии |
| --- | --- |
| **Desktop Shell & Backend** | Tauri v2 + Rust (нативная ФС, file watcher, Live Link клиент, MCP-сервер, упаковка билдов) |
| **UI & Workspace** | React 18 + TypeScript + Vite + Zustand + Dockable Panel System |
| **3D Engine & Runtime** | `LuminaEngine` (`@lumina-engine/core`) + `Three.js` |
| **Scripting & Build** | Monaco Editor + `esbuild` / Vite (Hot-Reload + Web / Desktop / Mobile экспорт) |

---

## Дорожная карта (`v0.1` → `v0.21`)

Краткий обзор этапов (подробное описание задач каждого релиза см. в **[ROADMAP.md](ROADMAP.md)**):

- **v0.1 (Этап 0):** Каркас IDE, Project Hub, Dock-интерфейс, Undo/Redo, темы и i18n
- **v0.2 (Этап 1):** Scene Viewport, Unity-навигация камеры, Transform Gizmos и Snapping
- **v0.3 (Этап 2):** Hierarchy, динамический Inspector, Component System и формат `.luscene`
- **v0.4 (Этап 3):** Project Browser, `.meta` GUID и нативный импорт ассетов LuBench
- **v0.5 (Этап 4):** LuBench Live Link — горячая синхронизация моделей, текстур и шейдеров
- **v0.6 (Этап 5):** Play / Pause / Step Mode, Game View и Console
- **v0.7 (Этап 6):** Prefabs (`.luprefab`), Isolation Mode, Nested Prefabs, Variants и Overrides
- **v0.8 (Этап 7):** Встроенный Script Editor (JS/TS), `@serialize`-поля и Hot-Reload
- **v0.9 (Этап 8):** Визуальные коллайдеры, `RigidBody`, Collision Matrix, Joint Editor и Physics Debugger
- **v0.10 (Этап 9):** Material Inspector, Shader/Uniform редактор, Lighting & Post-Processing Volumes
- **v0.11 (Этап 10):** Camera Component / Virtual Rigs, Input Action Editor и Touch Controls
- **v0.12 (Этап 11):** Animation Window, Animator State Machine, Keyframe Events и Cutscene Timeline
- **v0.13 (Этап 12):** Аудио-студия, Audio Mixer и Procedural Sound Lab
- **v0.14 (Этап 13):** VFX & Particle System Editor (кривые, градиенты, LuBench-шейдеры)
- **v0.15 (Этап 14):** Terrain Sculpting (`HeightfieldCollider`), Foliage Brush (`InstanceBatcher`), Greyboxing и Splines
- **v0.16 (Этап 15):** Редактор игрового UI (Canvas / HUD Designer, Screen & World Space)
- **v0.17 (Этап 16):** NavMesh Baker, Pathfinding, Visual Scripting (Event Graph) и AI Debugger
- **v0.18 (Этап 17):** Performance Profiler, LOD/Batching/Culling инспекторы и Multi-Scene Workflow
- **v0.19 (Этап 18):** Build Pipeline — экспорт игр под Web (HTML5/PWA), Desktop и Mobile
- **v0.20 (Этап 19):** Plugin API, Package Manager, встроенный AI/MCP-сервер и Git Tools
- **v0.21 (Этап 20):** Тестирование, эталонные демо-проекты, документация, CI/CD-релиз и LuminaHub

---

## Лицензия

Проект распространяется под лицензией **GNU General Public License v3.0** — подробности в [LICENSE](LICENSE).

