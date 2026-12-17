// House layout templates + task-type catalogue for the order generator.
// 6 house templates, 18 task types.

/**
 * Template geometry:
 *  - size: [width, depth] in metres (outer bounds, centred on 0,0)
 *  - rooms: { type, name, rect:[x, z, w, d] } local coords (x,z = min corner)
 *  - walls: { a:[x,z], b:[x,z], door?:{t,width}, window?:{t,width,sill,top}, exterior?:bool }
 *    t = position along the segment0..1
 *  - dirtBias: 0..1 multiplier for grime
 *  - style: wall/floor palette hint
 */
export const HOUSE_TEMPLATES = [
  {
    id: 'studio_cosy',
    name: 'Студия у метро',
    houseType: 'apartment',
    size: [9, 7],
    dirtBias: 1.0,
    style: { wall: '#e8e2d6', floor: '#b08a63' },
    rooms: [
      { type: 'studio', name: 'Студия', rect: [-4.4, -3.4, 6.4, 6.8] },
      { type: 'bathroom', name: 'Санузел', rect: [2.1, -3.4, 2.3, 3.2] },
      { type: 'hall', name: 'Прихожая', rect: [2.1, -0.2, 2.3, 3.6] },
    ],
    walls: [
      { a: [-4.5, -3.5], b: [4.5, -3.5], exterior: true, window: { t: 0.3, width: 1.6 } },
      { a: [4.5, -3.5], b: [4.5, 3.5], exterior: true },
      { a: [4.5, 3.5], b: [-4.5, 3.5], exterior: true, window: { t: 0.6, width: 1.4 } },
      { a: [-4.5, 3.5], b: [-4.5, -3.5], exterior: true, door: { t: 0.75, width: 1.0 } },
      { a: [2.0, -3.5], b: [2.0, -0.3], door: { t: 0.6, width: 0.85 } },
      { a: [2.0, -0.3], b: [2.0, 3.5], door: { t: 0.35, width: 0.85 } },
      { a: [2.0, -0.3], b: [4.5, -0.3], door: { t: 0.5, width: 0.85 } },
    ],
    furnitureSets: {
      studio: ['sofa', 'table', 'rug', 'tv'],
      bathroom: ['shelf'],
      hall: ['lamp', 'plant'],
    },
  },
  {
    id: 'apartment_two_room',
    name: 'Двушка в новостройке',
    houseType: 'apartment',
    size: [12, 8],
    dirtBias: 1.15,
    style: { wall: '#dfe6ea', floor: '#9c7f5e' },
    rooms: [
      { type: 'living', name: 'Гостиная', rect: [-5.9, -3.9, 6.6, 7.8] },
      { type: 'bedroom', name: 'Спальня', rect: [0.8, -3.9, 5.1, 4.4] },
      { type: 'kitchen', name: 'Кухня', rect: [0.8, 0.6, 5.1, 3.3] },
    ],
    walls: [
      { a: [-6.0, -4.0], b: [6.0, -4.0], exterior: true, window: { t: 0.25, width: 1.8 } },
      { a: [6.0, -4.0], b: [6.0, 4.0], exterior: true, window: { t: 0.5, width: 1.6 } },
      { a: [6.0, 4.0], b: [-6.0, 4.0], exterior: true, window: { t: 0.7, width: 1.4 } },
      { a: [-6.0, 4.0], b: [-6.0, -4.0], exterior: true, door: { t: 0.55, width: 1.0 } },
      { a: [0.7, -4.0], b: [0.7, 4.0], door: { t: 0.3, width: 0.9 } },
      { a: [0.7, 0.5], b: [6.0, 0.5], door: { t: 0.2, width: 0.9 } },
    ],
    furnitureSets: {
      living: ['sofa', 'table', 'tv', 'rug', 'plant'],
      bedroom: ['bed', 'wardrobe', 'desk', 'lamp'],
      kitchen: ['fridge', 'table', 'shelf'],
      hall: ['lamp'],
    },
  },
  {
    id: 'house_suburban',
    name: 'Дачный домик',
    houseType: 'house',
    size: [11, 9],
    dirtBias: 1.6,
    style: { wall: '#e9dcc4', floor: '#8a6b4a' },
    rooms: [
      { type: 'living', name: 'Общая комната', rect: [-5.4, -4.4, 6.2, 8.8] },
      { type: 'bedroom', name: 'Спальня', rect: [0.9, -4.4, 4.5, 4.2] },
      { type: 'kitchen', name: 'Кухня', rect: [0.9, -0.2, 4.5, 4.6] },
    ],
    walls: [
      { a: [-5.5, -4.5], b: [5.5, -4.5], exterior: true, window: { t: 0.3, width: 1.5 } },
      { a: [5.5, -4.5], b: [5.5, 4.5], exterior: true, window: { t: 0.35, width: 1.3 } },
      { a: [5.5, 4.5], b: [-5.5, 4.5], exterior: true, window: { t: 0.6, width: 1.5 } },
      { a: [-5.5, 4.5], b: [-5.5, -4.5], exterior: true, door: { t: 0.7, width: 1.05 } },
      { a: [0.8, -4.5], b: [0.8, 4.5], door: { t: 0.65, width: 0.9 } },
      { a: [0.8, -0.3], b: [5.5, -0.3], door: { t: 0.3, width: 0.9 } },
    ],
    furnitureSets: {
      living: ['sofa', 'table', 'tv', 'plant'],
      bedroom: ['bed', 'wardrobe', 'lamp'],
      kitchen: ['fridge', 'table', 'shelf'],
    },
  },
  {
    id: 'loft_open',
    name: 'Лофт с открытой планировкой',
    houseType: 'studio',
    size: [13, 8],
    dirtBias: 1.3,
    style: { wall: '#cfc9c1', floor: '#7d746b' },
    rooms: [
      { type: 'studio', name: 'Открытая зона', rect: [-6.4, -3.9, 8.4, 7.8] },
      { type: 'bathroom', name: 'Ванная', rect: [2.1, -3.9, 4.4, 3.4] },
      { type: 'hall', name: 'Холл', rect: [2.1, -0.5, 4.4, 4.4] },
    ],
    walls: [
      { a: [-6.5, -4.0], b: [6.5, -4.0], exterior: true, window: { t: 0.35, width: 3.2, sill: 0.5, top: 2.4 } },
      { a: [6.5, -4.0], b: [6.5, 4.0], exterior: true, window: { t: 0.5, width: 3.0, sill: 0.5, top: 2.4 } },
      { a: [6.5, 4.0], b: [-6.5, 4.0], exterior: true, window: { t: 0.55, width: 2.6 } },
      { a: [-6.5, 4.0], b: [-6.5, -4.0], exterior: true, door: { t: 0.6, width: 1.1 } },
      { a: [2.0, -4.0], b: [2.0, 4.0], door: { t: 0.7, width: 0.9 } },
      { a: [2.0, -0.6], b: [6.5, -0.6], door: { t: 0.4, width: 0.9 } },
    ],
    furnitureSets: {
      studio: ['desk', 'sofa', 'rug', 'shelf', 'lamp'],
      bathroom: ['shelf'],
      hall: ['plant', 'lamp'],
    },
  },
  {
    id: 'office_small',
    name: 'Маленький офис',
    houseType: 'apartment',
    size: [10, 8],
    dirtBias: 0.9,
    style: { wall: '#e4e7e9', floor: '#8f9296' },
    rooms: [
      { type: 'office', name: 'Рабочая зона', rect: [-4.9, -3.9, 6.4, 7.8] },
      { type: 'meeting', name: 'Переговорная', rect: [1.6, -3.9, 3.3, 4.2] },
      { type: 'kitchen', name: 'Кухня-зона', rect: [1.6, 0.4, 3.3, 3.5] },
    ],
    walls: [
      { a: [-5.0, -4.0], b: [5.0, -4.0], exterior: true, window: { t: 0.4, width: 2.4 } },
      { a: [5.0, -4.0], b: [5.0, 4.0], exterior: true },
      { a: [5.0, 4.0], b: [-5.0, 4.0], exterior: true, window: { t: 0.6, width: 2.2 } },
      { a: [-5.0, 4.0], b: [-5.0, -4.0], exterior: true, door: { t: 0.5, width: 1.0 } },
      { a: [1.5, -4.0], b: [1.5, 4.0], door: { t: 0.3, width: 0.9 } },
      { a: [1.5, 0.3], b: [5.0, 0.3], door: { t: 0.5, width: 0.9 } },
    ],
    furnitureSets: {
      office: ['desk', 'shelf', 'chair', 'lamp'],
      meeting: ['table', 'chair', 'chair', 'plant'],
      kitchen: ['fridge', 'shelf'],
    },
  },
  {
    id: 'penthouse_corner',
    name: 'Пентхаус с панорамой',
    houseType: 'house',
    size: [14, 10],
    dirtBias: 0.75,
    style: { wall: '#efe9df', floor: '#c4a077' },
    rooms: [
      { type: 'living', name: 'Гостиная', rect: [-6.9, -4.9, 7.6, 9.8] },
      { type: 'bedroom', name: 'Спальня', rect: [0.8, -4.9, 6.1, 4.6] },
      { type: 'bathroom', name: 'Ванная', rect: [0.8, -0.3, 3.0, 3.0] },
      { type: 'kitchen', name: 'Кухня', rect: [3.9, -0.3, 3.0, 5.2] },
    ],
    walls: [
      { a: [-7.0, -5.0], b: [7.0, -5.0], exterior: true, window: { t: 0.4, width: 4.5, sill: 0.4, top: 2.4 } },
      { a: [7.0, -5.0], b: [7.0, 5.0], exterior: true, window: { t: 0.5, width: 4.0, sill: 0.4, top: 2.4 } },
      { a: [7.0, 5.0], b: [-7.0, 5.0], exterior: true, window: { t: 0.5, width: 4.5, sill: 0.4, top: 2.4 } },
      { a: [-7.0, 5.0], b: [-7.0, -5.0], exterior: true, door: { t: 0.6, width: 1.1 } },
      { a: [0.7, -5.0], b: [0.7, 5.0], door: { t: 0.25, width: 0.9 } },
      { a: [0.7, -0.4], b: [7.0, -0.4], door: { t: 0.2, width: 0.9 } },
      { a: [3.8, -0.4], b: [3.8, 5.0], door: { t: 0.35, width: 0.9 } },
    ],
    furnitureSets: {
      living: ['sofa', 'table', 'tv', 'rug', 'plant', 'lamp'],
      bedroom: ['bed', 'wardrobe', 'desk', 'lamp'],
      bathroom: ['shelf', 'mirror'],
      kitchen: ['fridge', 'table', 'shelf'],
    },
  },
];

/**
 * 18 task types. Each entry defines how the generator builds the task and
 * how the gameplay system verifies it.
 *  base: clean | paint | demolish | furnish | install | repair
 */
export const TASK_TYPES = [
  { id: 'clean_floor', base: 'clean', target: 'floor', label: 'Помыть пол', weight: 3, reward: [18, 34] },
  { id: 'clean_wall', base: 'clean', target: 'wall_stain', label: 'Отмыть пятна со стен', weight: 2, reward: [22, 40] },
  { id: 'clean_window', base: 'clean', target: 'window', label: 'Вымыть окна', weight: 2, reward: [20, 36] },
  { id: 'remove_trash', base: 'clean', target: 'trash', label: 'Вынести мусор', weight: 3, reward: [15, 30] },
  { id: 'scrub_bathroom', base: 'clean', target: 'bathroom', label: 'Отмыть санузел', weight: 1, reward: [30, 55] },
  { id: 'polish_floor', base: 'clean', target: 'floor_polish', label: 'Отполировать пол', weight: 1, reward: [26, 46] },
  { id: 'paint_wall', base: 'paint', target: 'wall', label: 'Покрасить стены', weight: 4, reward: [30, 55] },
  { id: 'paint_ceiling', base: 'paint', target: 'ceiling', label: 'Покрасить потолок', weight: 1, reward: [34, 60] },
  { id: 'paint_door', base: 'paint', target: 'door', label: 'Покрасить дверь', weight: 2, reward: [18, 32] },
  { id: 'repaint_accent', base: 'paint', target: 'accent_wall', label: 'Акцентная стена', weight: 1, reward: [36, 62] },
  { id: 'demolish_wall', base: 'demolish', target: 'partition', label: 'Снести перегородку', weight: 2, reward: [55, 95] },
  { id: 'demolish_clutter', base: 'demolish', target: 'old_fixture', label: 'Демонтировать старую мебель', weight: 2, reward: [40, 70] },
  { id: 'furnish_core', base: 'furnish', target: 'room', label: 'Меблировать комнату', weight: 4, reward: [45, 85] },
  { id: 'furnish_bedroom', base: 'furnish', target: 'bedroom_set', label: 'Обставить спальню', weight: 2, reward: [50, 90] },
  { id: 'furnish_cosy', base: 'furnish', target: 'cosy_set', label: 'Создать уют', weight: 2, reward: [40, 75] },
  { id: 'install_lamp', base: 'install', target: 'light', label: 'Установить освещение', weight: 2, reward: [24, 44] },
  { id: 'install_plant', base: 'install', target: 'decor', label: 'Расставить декор', weight: 2, reward: [20, 38] },
  { id: 'fix_leak', base: 'repair', target: 'plumbing', label: 'Устранить протечку', weight: 1, reward: [45, 80] },
];

export const ROOM_FLOOR_COLORS = {
  living: '#a5794f',
  bedroom: '#8f6f52',
  kitchen: '#9aa0a6',
  bathroom: '#7fa3b5',
  hall: '#9d9488',
  studio: '#a5794f',
  office: '#8f9296',
  meeting: '#97918a',
  storage: '#7a7268',
};

export const PAINT_COLORS = [
  { id: 'white', name: 'Белый', hex: '#f2efe9' },
  { id: 'sand', name: 'Песочный', hex: '#e6d5b8' },
  { id: 'mint', name: 'Мятный', hex: '#cfe8dc' },
  { id: 'sky', name: 'Небесный', hex: '#c9ddf0' },
  { id: 'rose', name: 'Розовый', hex: '#f0d4d8' },
  { id: 'graphite', name: 'Графит', hex: '#5b5f66' },
  { id: 'terracotta', name: 'Терракота', hex: '#d99a72' },
  { id: 'olive', name: 'Оливковый', hex: '#b8bd8e' },
];
