// Procedural client name generator (no external dependencies).
// 60+ names across two naming pools, pickable deterministically by seed.

export const FIRST_NAMES = [
  'Александр', 'Анна', 'Дмитрий', 'Елена', 'Игорь', 'Мария', 'Сергей', 'Ольга',
  'Павел', 'Наталья', 'Виктор', 'Татьяна', 'Михаил', 'Ирина', 'Андрей', 'Светлана',
  'Николай', 'Юлия', 'Евгений', 'Ксения', 'Роман', 'Дарья', 'Артём', 'Полина',
  'Георгий', 'Людмила', 'Владимир', 'Вера', 'Константин', 'Зоя',
  'John', 'Emma', 'Michael', 'Sarah', 'David', 'Olivia', 'James', 'Sophia',
  'Robert', 'Isabella', 'Daniel', 'Mia', 'William', 'Charlotte', 'Thomas', 'Amelia',
  'Charles', 'Harper', 'Joseph', 'Evelyn', 'Christopher', 'Abigail', 'Matthew', 'Emily',
  'Anthony', 'Elizabeth', 'Mark', 'Sofia', 'Steven', 'Avery',
];

export const LAST_NAMES = [
  'Иванов', 'Петров', 'Сидоров', 'Кузнецов', 'Попов', 'Смирнов', 'Волков', 'Морозов',
  'Васильев', 'Новиков', 'Фёдоров', 'Зайцев', 'Лебедев', 'Козлов', 'Михайлов', 'Беляев',
  'Гусев', 'Тарасов', 'Сорокин', 'Романов', 'Фомин', 'Егоров', 'Павлов', 'Семёнов',
  'Степанов', 'Никитин', 'Орлов', 'Алексеев', 'Крылов', 'Максимов',
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas',
  'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson', 'White',
  'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson',
];

export const NICKNAMES = [
  'Строгий', 'Добрый', 'Смелый', 'Тихий', 'Весёлый', 'Дотошный', 'Суетливый',
  'Серьёзный', 'Хаотичный', 'Пунктуальный', 'Мечтательный', 'Практичный',
];

/** Deterministic pick by rng() (0..1). */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/**
 * Generate a client profile.
 * @param {() => number} rng seeded random
 */
export function generateClient(rng) {
  const first = pick(rng, FIRST_NAMES);
  const last = pick(rng, LAST_NAMES);
  const nickname = rng() < 0.4 ? ` по прозвищу «${pick(rng, NICKNAMES)}»` : '';
  return {
    name: `${first} ${last}${nickname}`,
    shortName: `${first[0]}. ${last}`,
    avatarSeed: Math.floor(rng() * 100000),
    style: pick(rng, ['military', 'creative', 'business', 'family', 'student', 'artist']),
  };
}

/** Human-facing flavor text for a client "style". */
export const CLIENT_STYLE_TEXT = {
  military: 'Привык к порядку и чистоте',
  creative: 'Ценит необычные решения',
  business: 'Оценивает своё время',
  family: 'Обустраивает дом для семьи',
  student: 'Ищет бюджетный вариант',
  artist: 'Хочет вдохновляющий интерьер',
};
