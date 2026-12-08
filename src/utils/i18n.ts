import type { DockPanelId, LanguageCode, LayoutPresetId, ProjectTemplateId } from '../core/types';

export interface Translations {
  appSubtitle: string;
  menus: {
    file: string;
    edit: string;
    assets: string;
    gameObject: string;
    component: string;
    window: string;
    build: string;
  };
  actions: {
    newProject: string;
    openProject: string;
    projectHub: string;
    saveScene: string;
    settings: string;
    undo: string;
    redo: string;
    duplicate: string;
    delete: string;
    importLuBench: string;
    openInLuBench: string;
    refreshAssets: string;
    createEmpty: string;
    createCube: string;
    createSphere: string;
    createLight: string;
    createCamera: string;
    addBoxCollider: string;
    addRigidBody: string;
    addCamera: string;
    layouts: string;
    resetLayout: string;
    buildSettings: string;
    buildWeb: string;
    maximizePanel: string;
    restorePanel: string;
    closeTab: string;
    clearConsole: string;
  };
  panels: Record<DockPanelId, string>;
  presets: Record<LayoutPresetId, string>;
  hub: {
    title: string;
    subtitle: string;
    recentProjects: string;
    noRecent: string;
    createNew: string;
    openExisting: string;
    projectName: string;
    location: string;
    browse: string;
    template: string;
    createAndOpen: string;
    open: string;
    remove: string;
    virtualHint: string;
    templates: Record<ProjectTemplateId, { title: string; desc: string }>;
  };
  settingsModal: {
    title: string;
    appearance: string;
    theme: string;
    dark: string;
    light: string;
    language: string;
    ecosystem: string;
    lubenchPath: string;
    luminaHubPath: string;
    liveLinkUrl: string;
    autoSave: string;
    close: string;
  };
  status: {
    engine: string;
    scene: string;
    unsaved: string;
    saved: string;
    liveLinkDisconnected: string;
    layout: string;
    nothingToUndo: string;
  };
}

const EN: Translations = {
  appSubtitle: 'LuminaEngine Game IDE',
  menus: {
    file: 'File',
    edit: 'Edit',
    assets: 'Assets',
    gameObject: 'GameObject',
    component: 'Component',
    window: 'Window',
    build: 'Build',
  },
  actions: {
    newProject: 'New Project...',
    openProject: 'Open Project Folder...',
    projectHub: 'Project Hub',
    saveScene: 'Save Scene',
    settings: 'Preferences...',
    undo: 'Undo',
    redo: 'Redo',
    duplicate: 'Duplicate',
    delete: 'Delete',
    importLuBench: 'Import LuBench Asset (.luasset / .luprefab)...',
    openInLuBench: 'Launch LuBench Studio',
    refreshAssets: 'Refresh Project Assets',
    createEmpty: 'Create Empty',
    createCube: '3D Object → Cube',
    createSphere: '3D Object → Sphere',
    createLight: 'Light → Directional Light',
    createCamera: 'Camera',
    addBoxCollider: 'Physics → BoxCollider',
    addRigidBody: 'Physics → RigidBody',
    addCamera: 'Rendering → CameraComponent',
    layouts: 'Layouts',
    resetLayout: 'Reset Current Layout',
    buildSettings: 'Build Settings... (v0.19)',
    buildWeb: 'Quick Web Export (v0.19)',
    maximizePanel: 'Maximize Panel (Shift+Space)',
    restorePanel: 'Restore Panel (Shift+Space)',
    closeTab: 'Close Tab',
    clearConsole: 'Clear',
  },
  panels: {
    scene: 'Scene',
    game: 'Game',
    hierarchy: 'Hierarchy',
    inspector: 'Inspector',
    project: 'Project',
    console: 'Console',
    scripts: 'Scripts',
  },
  presets: {
    default: 'Default',
    '2x3': '2 by 3',
    wide: 'Wide',
    tall: 'Tall',
  },
  hub: {
    title: 'Lunity Project Hub',
    subtitle: 'Create or open a LuminaEngine game project with native LuBench asset support.',
    recentProjects: 'Recent Projects',
    noRecent: 'No recent projects yet. Create a new project on the right or open an existing folder.',
    createNew: 'Create New Project',
    openExisting: 'Open Folder',
    projectName: 'Project Name',
    location: 'Location',
    browse: 'Browse',
    template: 'Template',
    createAndOpen: 'Create Project',
    open: 'Open',
    remove: 'Remove',
    virtualHint: 'Browser mode uses local virtual storage. Run `npm run tauri dev` for native disk projects.',
    templates: {
      'empty-3d': {
        title: 'Empty 3D',
        desc: 'Clean LuminaEngine scene with Main Camera, Directional Light, Ground Plane, and Hero Cube.',
      },
      'first-person': {
        title: 'First-Person',
        desc: 'Starter FPS rig with CapsuleCollider, RigidBody, FirstPersonMotor script, and cover props.',
      },
      'physics-sandbox': {
        title: 'Vehicle / Physics Sandbox',
        desc: 'Physics test arena with Vehicle Chassis RigidBody, Test Ramp, and LuminaEngine physics setup.',
      },
      'zombie-fps': {
        title: 'Zombie FPS (Pistol vs Zombies)',
        desc: 'Playable first-person shooter with 3D Pistol Rig, approaching Zombies with headshot hitboxes, TypeScript scripts, Prefab & live HUD.',
      },
    },
  },
  settingsModal: {
    title: 'Lunity Preferences',
    appearance: 'Appearance & Localization',
    theme: 'Theme',
    dark: 'Dark',
    light: 'Light',
    language: 'Language',
    ecosystem: 'Lumina Ecosystem Paths',
    lubenchPath: 'LuBench Executable Path',
    luminaHubPath: 'LuminaHub Path',
    liveLinkUrl: 'LuBench Live Link WebSocket URL',
    autoSave: 'Enable Auto-Save',
    close: 'Done',
  },
  status: {
    engine: 'LuminaEngine',
    scene: 'Scene',
    unsaved: 'Modified',
    saved: 'Saved',
    liveLinkDisconnected: 'Live Link: Idle',
    layout: 'Layout',
    nothingToUndo: 'History empty',
  },
};

const RU: Translations = {
  appSubtitle: 'IDE для игр на LuminaEngine',
  menus: {
    file: 'Файл',
    edit: 'Правка',
    assets: 'Ассеты',
    gameObject: 'GameObject',
    component: 'Компонент',
    window: 'Окно',
    build: 'Сборка',
  },
  actions: {
    newProject: 'Новый проект...',
    openProject: 'Открыть папку проекта...',
    projectHub: 'Project Hub',
    saveScene: 'Сохранить сцену',
    settings: 'Настройки...',
    undo: 'Отменить',
    redo: 'Повторить',
    duplicate: 'Дублировать',
    delete: 'Удалить',
    importLuBench: 'Импорт ассета LuBench (.luasset / .luprefab)...',
    openInLuBench: 'Открыть LuBench Studio',
    refreshAssets: 'Обновить дерево ассетов',
    createEmpty: 'Создать пустой GameObject',
    createCube: '3D-объект → Куб',
    createSphere: '3D-объект → Сфера',
    createLight: 'Свет → Directional Light',
    createCamera: 'Камера',
    addBoxCollider: 'Физика → BoxCollider',
    addRigidBody: 'Физика → RigidBody',
    addCamera: 'Рендер → CameraComponent',
    layouts: 'Раскладки',
    resetLayout: 'Сбросить текущую раскладку',
    buildSettings: 'Настройки сборки... (v0.19)',
    buildWeb: 'Быстрый Web-билд (v0.19)',
    maximizePanel: 'Развернуть панель (Shift+Space)',
    restorePanel: 'Вернуть раскладку (Shift+Space)',
    closeTab: 'Закрыть вкладку',
    clearConsole: 'Очистить',
  },
  panels: {
    scene: 'Сцена',
    game: 'Игра',
    hierarchy: 'Иерархия',
    inspector: 'Инспектор',
    project: 'Проект',
    console: 'Консоль',
    scripts: 'Скрипты',
  },
  presets: {
    default: 'Стандартная',
    '2x3': '2 на 3',
    wide: 'Широкая',
    tall: 'Высокая',
  },
  hub: {
    title: 'Lunity Project Hub',
    subtitle: 'Создайте или откройте игровой проект на LuminaEngine с нативной поддержкой LuBench.',
    recentProjects: 'Недавние проекты',
    noRecent: 'Недавних проектов пока нет. Создайте новый проект справа или откройте существующую папку.',
    createNew: 'Создать новый проект',
    openExisting: 'Открыть папку',
    projectName: 'Название проекта',
    location: 'Расположение',
    browse: 'Обзор',
    template: 'Шаблон',
    createAndOpen: 'Создать проект',
    open: 'Открыть',
    remove: 'Убрать',
    virtualHint: 'В браузерном режиме используется локальное виртуальное хранилище. Для работы с диском запустите `npm run tauri dev`.',
    templates: {
      'empty-3d': {
        title: 'Пустая 3D-сцена',
        desc: 'Чистая сцена LuminaEngine с Main Camera, Directional Light, полом и стартовым кубом.',
      },
      'first-person': {
        title: 'От первого лица (FPS)',
        desc: 'Стартовый персонаж с CapsuleCollider, RigidBody, скриптом FirstPersonMotor и укрытиями.',
      },
      'physics-sandbox': {
        title: 'Физика / Транспорт',
        desc: 'Тестовая физическая площадка с шасси RigidBody, рампой и настройками физики LuminaEngine.',
      },
      'zombie-fps': {
        title: 'Зомби-шутер (FPS с пистолетом)',
        desc: 'Готовая игра от первого лица: 3D-пистолет, волны зомби с хедшотами, скрипты ZombieFpsPlayer.ts и ZombieAI.ts, префаб и HUD.',
      },
    },
  },
  settingsModal: {
    title: 'Настройки Lunity',
    appearance: 'Внешний вид и язык',
    theme: 'Тема',
    dark: 'Тёмная',
    light: 'Светлая',
    language: 'Язык интерфейса',
    ecosystem: 'Интеграция с экосистемой Lumina',
    lubenchPath: 'Путь к LuBench',
    luminaHubPath: 'Путь к LuminaHub',
    liveLinkUrl: 'WebSocket URL LuBench Live Link',
    autoSave: 'Автосохранение сцены',
    close: 'Готово',
  },
  status: {
    engine: 'LuminaEngine',
    scene: 'Сцена',
    unsaved: 'Изменена',
    saved: 'Сохранена',
    liveLinkDisconnected: 'Live Link: Ожидание',
    layout: 'Раскладка',
    nothingToUndo: 'История пуста',
  },
};

const DE: Translations = {
  appSubtitle: 'LuminaEngine Spiel-IDE',
  menus: {
    file: 'Datei',
    edit: 'Bearbeiten',
    assets: 'Assets',
    gameObject: 'GameObject',
    component: 'Komponente',
    window: 'Fenster',
    build: 'Build',
  },
  actions: {
    newProject: 'Neues Projekt...',
    openProject: 'Projektordner öffnen...',
    projectHub: 'Project Hub',
    saveScene: 'Szene speichern',
    settings: 'Einstellungen...',
    undo: 'Rückgängig',
    redo: 'Wiederholen',
    duplicate: 'Duplizieren',
    delete: 'Löschen',
    importLuBench: 'LuBench-Asset importieren (.luasset / .luprefab)...',
    openInLuBench: 'LuBench Studio starten',
    refreshAssets: 'Projekt-Assets aktualisieren',
    createEmpty: 'Leeres GameObject',
    createCube: '3D-Objekt → Würfel',
    createSphere: '3D-Objekt → Kugel',
    createLight: 'Licht → Direktionales Licht',
    createCamera: 'Kamera',
    addBoxCollider: 'Physik → BoxCollider',
    addRigidBody: 'Physik → RigidBody',
    addCamera: 'Rendering → CameraComponent',
    layouts: 'Layouts',
    resetLayout: 'Aktuelles Layout zurücksetzen',
    buildSettings: 'Build-Einstellungen... (v0.19)',
    buildWeb: 'Schneller Web-Export (v0.19)',
    maximizePanel: 'Panel maximieren (Shift+Space)',
    restorePanel: 'Panel wiederherstellen (Shift+Space)',
    closeTab: 'Tab schließen',
    clearConsole: 'Leeren',
  },
  panels: {
    scene: 'Szene',
    game: 'Spiel',
    hierarchy: 'Hierarchie',
    inspector: 'Inspektor',
    project: 'Projekt',
    console: 'Konsole',
    scripts: 'Skripte',
  },
  presets: {
    default: 'Standard',
    '2x3': '2 mal 3',
    wide: 'Breit',
    tall: 'Hoch',
  },
  hub: {
    title: 'Lunity Project Hub',
    subtitle: 'Erstelle oder öffne ein LuminaEngine-Projekt mit nativer LuBench-Asset-Unterstützung.',
    recentProjects: 'Zuletzt geöffnet',
    noRecent: 'Noch keine Projekte vorhanden. Erstelle rechts ein neues Projekt oder öffne einen Ordner.',
    createNew: 'Neues Projekt erstellen',
    openExisting: 'Ordner öffnen',
    projectName: 'Projektname',
    location: 'Speicherort',
    browse: 'Durchsuchen',
    template: 'Vorlage',
    createAndOpen: 'Projekt erstellen',
    open: 'Öffnen',
    remove: 'Entfernen',
    virtualHint: 'Im Browsermodus wird lokaler virtueller Speicher genutzt. Für Festplattenprojekte `npm run tauri dev` starten.',
    templates: {
      'empty-3d': {
        title: 'Leere 3D-Szene',
        desc: 'Saubere LuminaEngine-Szene mit Hauptkamera, Direktionalem Licht, Boden und Würfel.',
      },
      'first-person': {
        title: 'First-Person',
        desc: 'FPS-Starter mit CapsuleCollider, RigidBody, FirstPersonMotor-Skript und Deckungsobjekten.',
      },
      'physics-sandbox': {
        title: 'Fahrzeug- / Physik-Sandbox',
        desc: 'Physik-Arena mit Fahrzeug-Chassis (RigidBody), Rampe und LuminaEngine-Physik-Setup.',
      },
      'zombie-fps': {
        title: 'Zombie FPS (Pistole vs Zombies)',
        desc: 'Spielbarer Ego-Shooter mit 3D-Pistole, angreifenden Zombies mit Kopfschuss-Hitbox, TypeScript-Skripten, Prefab & HUD.',
      },
    },
  },
  settingsModal: {
    title: 'Lunity Einstellungen',
    appearance: 'Darstellung & Sprache',
    theme: 'Design',
    dark: 'Dunkel',
    light: 'Hell',
    language: 'Sprache',
    ecosystem: 'Lumina-Ökosystem Pfade',
    lubenchPath: 'LuBench-Pfad',
    luminaHubPath: 'LuminaHub-Pfad',
    liveLinkUrl: 'LuBench Live Link WebSocket URL',
    autoSave: 'Automatisches Speichern',
    close: 'Fertig',
  },
  status: {
    engine: 'LuminaEngine',
    scene: 'Szene',
    unsaved: 'Geändert',
    saved: 'Gespeichert',
    liveLinkDisconnected: 'Live Link: Bereit',
    layout: 'Layout',
    nothingToUndo: 'Verlauf leer',
  },
};

const DICTIONARIES: Record<LanguageCode, Translations> = {
  en: EN,
  ru: RU,
  de: DE,
};

export function getTranslations(lang: LanguageCode): Translations {
  return DICTIONARIES[lang] ?? EN;
}
