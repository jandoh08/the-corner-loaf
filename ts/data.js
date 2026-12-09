export const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const bakeDays = weekdays.slice(1);
export const ALL_BAKES = 'All Bakes';

const baseUrl = import.meta.env.BASE_URL;

export const bakeItems = [
  {
    name: 'Sourdough Loaf',
    description:
      'Classic long-ferment sourdough, crusty outside and chewy inside.',
    price: 35,
    days: ['Tuesday', 'Friday'],
    image: `${baseUrl}images/sourdough-loaf.webp`,
    imageAlt: 'Sourdough loaf with a floured, scored crust',
    ingredients: 'Unbleached wheat flour, water, sourdough starter, sea salt',
    allergens: ['Wheat (gluten)'],
    dietaryNote: 'Vegan & dairy-free',
  },
  {
    name: 'Whole Wheat Loaf',
    description: 'Dense, nutty whole wheat. Great for toast and sandwiches.',
    price: 28,
    days: ['Monday', 'Wednesday', 'Friday'],
    image: `${baseUrl}images/whole-wheat-loaf.webp`,
    imageAlt: 'Hearty whole wheat bread loaf with a textured crust',
    ingredients: 'Whole wheat flour, water, honey, yeast, sunflower oil, salt',
    allergens: ['Wheat (gluten)'],
    dietaryNote: 'Dairy-free',
  },
  {
    name: 'Chin Chin',
    description: 'Crunchy, lightly sweetened. Comes in a bag of 200g.',
    price: 20,
    days: bakeDays,
    image: `${baseUrl}images/chin-chin.webp`,
    imageAlt: 'Crunchy golden-brown chin chin snack pieces',
    ingredients:
      'Wheat flour, sugar, butter, milk, eggs, nutmeg, vegetable oil',
    allergens: ['Wheat (gluten)', 'Dairy', 'Eggs'],
  },
  {
    name: 'Butter Croissants',
    description: 'Buttery, flaky croissants. Baked fresh in the morning only.',
    price: 18,
    days: ['Saturday'],
    image: `${baseUrl}images/butter-croissants.webp`,
    imageAlt: 'Flaky, golden-brown baked butter croissants',
    ingredients:
      'Wheat flour, cultured butter, milk, sugar, yeast, egg wash, salt',
    allergens: ['Wheat (gluten)', 'Dairy (butter)', 'Eggs'],
    dietaryNote: 'Vegetarian',
  },
  {
    name: 'Banana Bread',
    description:
      'Moist banana bread, not too sweet. Sold by the slice or full loaf.',
    price: 15,
    priceUnit: 'slice',
    days: ['Thursday', 'Saturday'],
    image: `${baseUrl}images/banana-bread.webp`,
    imageAlt: 'Banana bread loaf sliced to show its soft crumb',
    ingredients:
      'Ripe bananas, wheat flour, eggs, butter, brown sugar, baking soda',
    allergens: ['Wheat (gluten)', 'Eggs', 'Dairy'],
    dietaryNote: 'Vegetarian',
  },
  {
    name: 'Meat Pies',
    description:
      'Short-crust pastry filled with spiced minced meat and vegetables.',
    price: 12,
    days: ['Wednesday', 'Friday'],
    image: `${baseUrl}images/meat-pie.webp`,
    imageAlt: 'Meat pie with crimped flaky pastry edges',
    ingredients:
      'Wheat flour, butter, minced beef, potatoes, carrots, onions, spices',
    allergens: ['Wheat (gluten)', 'Dairy'],
    dietaryNote: 'Contains beef',
  },
];

export const bakeryTimeZone = 'Africa/Accra';
export const WHATSAPP_NUMBER = '233551000000';
export const PHONE_DISPLAY = '0551 000 000';
export const openingHours = {
  Sunday: null,
  Monday: { open: 7, close: 17 },
  Tuesday: { open: 7, close: 17 },
  Wednesday: { open: 7, close: 17 },
  Thursday: { open: 7, close: 17 },
  Friday: { open: 7, close: 17 },
  Saturday: { open: 7, close: 14 },
};
