// Script to generate the comprehensive 75 questions bank across 5 categories:
// Friends, Trust, Couples, Family, Fun
const fs = require('fs');
const path = require('path');

function svg(body, bg = '#f8fafc', viewBox = '0 0 160 160') {
  const content = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="160" height="160"><rect width="100%" height="100%" rx="16" fill="${bg}"/>${body}</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(content);
}

// Crisp thematic SVG illustrations
const ICONS = {
  fries: svg(`<g transform="translate(30, 25)">
    <path d="M15 50 L25 105 L75 105 L85 50 Z" fill="#e11d48"/>
    <path d="M25 65 Q50 85 75 65" fill="#be123c"/>
    <rect x="25" y="10" width="10" height="50" rx="3" fill="#fbbf24" transform="rotate(-10 30 35)"/>
    <rect x="40" y="5" width="10" height="55" rx="3" fill="#f59e0b"/>
    <rect x="52" y="8" width="10" height="52" rx="3" fill="#fbbf24" transform="rotate(8 57 34)"/>
    <rect x="65" y="18" width="9" height="42" rx="3" fill="#f59e0b" transform="rotate(18 69 39)"/>
    <rect x="18" y="22" width="9" height="38" rx="3" fill="#f59e0b" transform="rotate(-20 22 41)"/>
  </g>`, '#fef3c7'),

  pizza: svg(`<g transform="translate(30, 20)">
    <path d="M50 10 L95 95 Q50 115 5 95 Z" fill="#f59e0b"/>
    <path d="M5 95 Q50 115 95 95 Q50 125 5 95" fill="#d97706"/>
    <circle cx="50" cy="55" r="9" fill="#dc2626"/>
    <circle cx="35" cy="80" r="8" fill="#dc2626"/>
    <circle cx="68" cy="75" r="8.5" fill="#dc2626"/>
    <rect x="42" y="32" width="7" height="7" rx="2" fill="#15803d" transform="rotate(25 45 35)"/>
    <rect x="55" y="70" width="6" height="6" rx="2" fill="#15803d" transform="rotate(10 58 73)"/>
    <rect x="30" y="60" width="6" height="6" rx="2" fill="#15803d" transform="rotate(-15 33 63)"/>
  </g>`, '#ffedd5'),

  chocolate: svg(`<g transform="translate(32, 28)">
    <rect x="10" y="10" width="76" height="84" rx="6" fill="#78350f"/>
    <rect x="16" y="16" width="30" height="34" rx="4" fill="#92400e" stroke="#5c2406" stroke-width="2"/>
    <rect x="50" y="16" width="30" height="34" rx="4" fill="#92400e" stroke="#5c2406" stroke-width="2"/>
    <rect x="16" y="54" width="30" height="34" rx="4" fill="#92400e" stroke="#5c2406" stroke-width="2"/>
    <rect x="50" y="54" width="30" height="34" rx="4" fill="#92400e" stroke="#5c2406" stroke-width="2"/>
  </g>`, '#fef2f2'),

  freeFood: svg(`<g transform="translate(25, 25)">
    <ellipse cx="55" cy="90" rx="50" ry="16" fill="#e2e8f0"/>
    <ellipse cx="55" cy="85" rx="46" ry="14" fill="#fff" stroke="#cbd5e1" stroke-width="2"/>
    <circle cx="35" cy="65" r="10" fill="#f87171"/>
    <circle cx="55" cy="60" r="12" fill="#34d399"/>
    <circle cx="75" cy="65" r="10" fill="#fbbf24"/>
    <line x1="35" y1="40" x2="35" y2="80" stroke="#78350f" stroke-width="3"/>
    <line x1="55" y1="35" x2="55" y2="80" stroke="#78350f" stroke-width="3"/>
    <line x1="75" y1="40" x2="75" y2="80" stroke="#78350f" stroke-width="3"/>
    <text x="55" y="24" font-size="14" font-weight="bold" fill="#e11d48" text-anchor="middle">FREE!</text>
  </g>`, '#f0fdf4'),

  icecream: svg(`<g transform="translate(35, 20)">
    <path d="M45 55 L25 115 L65 115 Z" fill="#d97706" transform="rotate(180 45 85)"/>
    <circle cx="45" cy="42" r="24" fill="#f43f5e"/>
    <circle cx="35" cy="50" r="14" fill="#ec4899"/>
    <circle cx="55" cy="50" r="14" fill="#f43f5e"/>
    <circle cx="45" cy="18" r="6" fill="#be123c"/>
  </g>`, '#fff1f2'),

  noodles: svg(`<g transform="translate(25, 25)">
    <path d="M15 55 C15 100 95 100 95 55 Z" fill="#ea580c"/>
    <ellipse cx="55" cy="55" rx="40" ry="12" fill="#fbbf24"/>
    <path d="M30 45 Q55 25 75 48" stroke="#fef08a" stroke-width="4" fill="none"/>
    <path d="M35 52 Q60 35 80 55" stroke="#fef08a" stroke-width="4" fill="none"/>
    <line x1="60" y1="10" x2="105" y2="40" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
    <line x1="70" y1="8" x2="110" y2="35" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
  </g>`, '#fff7ed'),

  homeCooking: svg(`<g transform="translate(25, 25)">
    <circle cx="55" cy="55" r="48" fill="#e2e8f0" stroke="#94a3b8" stroke-width="3"/>
    <circle cx="40" cy="45" r="22" fill="#fde68a" stroke="#d97706" stroke-width="2"/>
    <circle cx="75" cy="45" r="14" fill="#86efac" stroke="#16a34a" stroke-width="2"/>
    <circle cx="60" cy="78" r="16" fill="#fca5a5" stroke="#dc2626" stroke-width="2"/>
    <text x="40" y="49" font-size="10" text-anchor="middle" fill="#78350f" font-weight="bold">Roti</text>
  </g>`, '#ecfdf5'),

  biryani: svg(`<g transform="translate(25, 25)">
    <path d="M15 60 C15 95 95 95 95 60 Z" fill="#b45309"/>
    <ellipse cx="55" cy="60" rx="40" ry="14" fill="#f59e0b"/>
    <path d="M25 58 Q55 40 85 58" fill="#fef08a"/>
    <circle cx="42" cy="54" r="6" fill="#dc2626"/>
    <circle cx="68" cy="52" r="7" fill="#b91c1c"/>
    <ellipse cx="55" cy="48" rx="8" ry="4" fill="#15803d"/>
  </g>`, '#fefce8'),

  // General activities & thematic icons
  movie: svg(`<g transform="translate(30, 30)">
    <rect x="10" y="20" width="80" height="60" rx="8" fill="#1e293b"/>
    <polygon points="42,38 65,50 42,62" fill="#f43f5e"/>
    <path d="M20 12 L80 12" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
  </g>`, '#f1f5f9'),

  gaming: svg(`<g transform="translate(25, 30)">
    <rect x="10" y="15" width="90" height="55" rx="20" fill="#4f46e5"/>
    <circle cx="35" cy="42" r="10" fill="#312e81"/>
    <path d="M35 36 L35 48 M29 42 L41 42" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    <circle cx="80" cy="38" r="4.5" fill="#f43f5e"/>
    <circle cx="70" cy="46" r="4.5" fill="#10b981"/>
  </g>`, '#e0e7ff'),

  beach: svg(`<g transform="translate(25, 25)">
    <circle cx="80" cy="35" r="18" fill="#f59e0b"/>
    <path d="M5 80 Q55 60 105 85 L105 105 L5 105 Z" fill="#fde047"/>
    <path d="M10 100 Q55 85 105 100" stroke="#38bdf8" stroke-width="8" fill="none"/>
    <path d="M35 80 Q40 40 50 30" stroke="#78350f" stroke-width="4" fill="none"/>
    <path d="M50 30 Q35 25 30 35 M50 30 Q65 25 70 35 M50 30 Q50 15 45 10" stroke="#15803d" stroke-width="3" fill="none"/>
  </g>`, '#e0f2fe'),

  travel: svg(`<g transform="translate(25, 25)">
    <circle cx="55" cy="55" r="42" fill="#0284c7"/>
    <path d="M25 45 Q40 30 65 35 Q85 45 80 70 Q60 85 35 75 Z" fill="#10b981"/>
    <path d="M20 30 L55 55 L90 20 L80 50 L100 65 L70 65 L55 95 L50 70 L20 70 Z" fill="#fff" transform="scale(0.7) translate(25, 20)"/>
  </g>`, '#e0f2fe'),

  mansion: svg(`<g transform="translate(25, 25)">
    <polygon points="55,15 10,48 100,48" fill="#e11d48"/>
    <rect x="20" y="48" width="70" height="52" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="45" y="70" width="20" height="30" rx="3" fill="#0f172a"/>
    <rect x="28" y="56" width="14" height="14" rx="2" fill="#38bdf8"/>
    <rect x="68" y="56" width="14" height="14" rx="2" fill="#38bdf8"/>
  </g>`, '#ffe4e6'),

  supercar: svg(`<g transform="translate(25, 35)">
    <path d="M10 50 Q25 30 45 28 L75 28 Q95 38 102 52 L105 62 L5 62 Z" fill="#dc2626"/>
    <circle cx="30" cy="62" r="12" fill="#0f172a"/>
    <circle cx="30" cy="62" r="5" fill="#94a3b8"/>
    <circle cx="82" cy="62" r="12" fill="#0f172a"/>
    <circle cx="82" cy="62" r="5" fill="#94a3b8"/>
    <path d="M42 32 L72 32 L78 45 L38 45 Z" fill="#38bdf8"/>
  </g>`, '#fee2e2'),

  heart: svg(`<g transform="translate(30, 30)">
    <path d="M50 85 C10 55 0 25 25 10 C38 2 48 12 50 18 C52 12 62 2 75 10 C100 25 90 55 50 85 Z" fill="#e11d48"/>
  </g>`, '#ffe4e6'),

  candlelight: svg(`<g transform="translate(35, 25)">
    <rect x="35" y="45" width="20" height="60" rx="4" fill="#fde047"/>
    <path d="M45 45 Q40 28 45 20 Q50 28 45 45" fill="#ea580c"/>
    <circle cx="45" cy="30" r="4" fill="#fbbf24"/>
  </g>`, '#fefce8'),

  coffee: svg(`<g transform="translate(30, 30)">
    <path d="M15 30 L25 85 Q50 95 75 85 L85 30 Z" fill="#78350f"/>
    <path d="M80 40 Q100 40 95 65 Q90 80 75 75" stroke="#78350f" stroke-width="5" fill="none"/>
    <path d="M35 15 Q40 5 45 15" stroke="#94a3b8" stroke-width="2" fill="none"/>
    <path d="M55 15 Q60 5 65 15" stroke="#94a3b8" stroke-width="2" fill="none"/>
  </g>`, '#fef3c7'),

  books: svg(`<g transform="translate(25, 30)">
    <rect x="15" y="65" width="80" height="15" rx="3" fill="#2563eb"/>
    <rect x="20" y="46" width="70" height="15" rx="3" fill="#dc2626"/>
    <rect x="25" y="27" width="60" height="15" rx="3" fill="#16a34a"/>
  </g>`, '#eff6ff'),

  stargaze: svg(`<g transform="translate(25, 25)">
    <circle cx="55" cy="55" r="45" fill="#0f172a"/>
    <circle cx="80" cy="35" r="10" fill="#fef08a"/>
    <polygon points="35,30 38,38 46,38 40,43 42,51 35,46 28,51 30,43 24,38 32,38" fill="#fff" transform="scale(0.7) translate(15,10)"/>
    <polygon points="65,65 67,71 73,71 68,75 70,81 65,77 60,81 62,75 57,71 63,71" fill="#fff" transform="scale(0.6) translate(30,20)"/>
  </g>`, '#f8fafc'),

  gift: svg(`<g transform="translate(30, 25)">
    <rect x="15" y="45" width="70" height="60" rx="6" fill="#e11d48"/>
    <rect x="10" y="32" width="80" height="16" rx="4" fill="#be123c"/>
    <rect x="44" y="32" width="12" height="73" fill="#fbbf24"/>
    <circle cx="42" cy="22" r="10" fill="#fbbf24"/>
    <circle cx="58" cy="22" r="10" fill="#fbbf24"/>
  </g>`, '#fff1f2'),

  petCat: svg(`<g transform="translate(30, 25)">
    <circle cx="50" cy="65" r="32" fill="#f97316"/>
    <polygon points="25,45 15,15 45,35" fill="#ea580c"/>
    <polygon points="75,45 85,15 55,35" fill="#ea580c"/>
    <circle cx="38" cy="60" r="5" fill="#0f172a"/>
    <circle cx="62" cy="60" r="5" fill="#0f172a"/>
    <polygon points="50,68 46,74 54,74" fill="#fda4af"/>
  </g>`, '#fff7ed'),

  petDog: svg(`<g transform="translate(30, 25)">
    <circle cx="50" cy="60" r="32" fill="#a16207"/>
    <ellipse cx="22" cy="55" rx="10" ry="24" fill="#78350f"/>
    <ellipse cx="78" cy="55" rx="10" ry="24" fill="#78350f"/>
    <circle cx="40" cy="55" r="5" fill="#0f172a"/>
    <circle cx="60" cy="55" r="5" fill="#0f172a"/>
    <ellipse cx="50" cy="72" rx="10" ry="7" fill="#0f172a"/>
  </g>`, '#fefce8'),

  lockSecret: svg(`<g transform="translate(35, 25)">
    <rect x="15" y="45" width="60" height="55" rx="10" fill="#f59e0b"/>
    <path d="M28 45 L28 26 C28 14 62 14 62 26 L62 45" stroke="#94a3b8" stroke-width="8" fill="none" stroke-linecap="round"/>
    <circle cx="45" cy="70" r="6" fill="#78350f"/>
    <line x1="45" y1="74" x2="45" y2="84" stroke="#78350f" stroke-width="4"/>
  </g>`, '#fef3c7'),

  teleport: svg(`<g transform="translate(25, 25)">
    <circle cx="55" cy="55" r="42" stroke="#8b5cf6" stroke-width="6" stroke-dasharray="10 8" fill="none"/>
    <polygon points="55,20 65,45 90,55 65,65 55,90 45,65 20,55 45,45" fill="#c4b5fd"/>
  </g>`, '#f5f3ff'),

  invisibility: svg(`<g transform="translate(30, 30)">
    <ellipse cx="50" cy="50" rx="40" ry="22" stroke="#64748b" stroke-width="5" stroke-dasharray="6 4" fill="none"/>
    <circle cx="50" cy="50" r="10" fill="#94a3b8"/>
  </g>`, '#f8fafc'),

  mindReading: svg(`<g transform="translate(25, 25)">
    <circle cx="55" cy="55" r="35" fill="#06b6d4"/>
    <path d="M35 50 Q55 30 75 50 Q55 70 35 50" stroke="#fff" stroke-width="4" fill="none"/>
    <circle cx="55" cy="50" r="8" fill="#fef08a"/>
    <line x1="55" y1="10" x2="55" y2="2" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
    <line x1="30" y1="20" x2="25" y2="15" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
    <line x1="80" y1="20" x2="85" y2="15" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
  </g>`, '#ecfeff'),

  flying: svg(`<g transform="translate(25, 25)">
    <path d="M15 50 Q55 20 95 50 Q55 60 15 50 Z" fill="#38bdf8"/>
    <path d="M25 48 L45 20 L55 48" fill="#0284c7"/>
    <circle cx="75" cy="40" r="12" fill="#fed7aa"/>
  </g>`, '#f0f9ff'),

  timeTravel: svg(`<g transform="translate(25, 25)">
    <circle cx="55" cy="55" r="42" fill="#fff" stroke="#6366f1" stroke-width="6"/>
    <line x1="55" y1="55" x2="55" y2="28" stroke="#1e1b4b" stroke-width="5" stroke-linecap="round"/>
    <line x1="55" y1="55" x2="75" y2="55" stroke="#f43f5e" stroke-width="4" stroke-linecap="round"/>
    <circle cx="55" cy="55" r="4" fill="#1e1b4b"/>
  </g>`, '#eef2ff'),

  invest: svg(`<g transform="translate(25, 25)">
    <line x1="10" y1="95" x2="95" y2="95" stroke="#94a3b8" stroke-width="3"/>
    <polyline points="15,80 40,55 65,65 95,20" fill="none" stroke="#16a34a" stroke-width="5" stroke-linecap="round"/>
    <polygon points="95,12 82,22 98,28" fill="#16a34a"/>
  </g>`, '#f0fdf4'),

  disappearWoods: svg(`<g transform="translate(25, 25)">
    <polygon points="35,70 15,70 30,40 22,40 35,20 48,40 40,40 55,70" fill="#15803d"/>
    <polygon points="75,80 55,80 70,50 62,50 75,30 88,50 80,50 95,80" fill="#166534"/>
    <rect x="32" y="70" width="6" height="15" fill="#78350f"/>
    <rect x="72" y="80" width="6" height="15" fill="#78350f"/>
  </g>`, '#f0fdf4')
};

console.log('Generated ICONS count:', Object.keys(ICONS).length);

// Generate questions-bank.js
const outPath = path.join(__dirname, '..', 'questions-bank.js');
const code = `// Auto-generated 75 curated questions across 5 categories
// Categories: Friends, Trust, Couples, Family, Fun
const ICONS = ${JSON.stringify(ICONS, null, 2)};

const QUESTIONS_BANK = [
  // ==================== FAMILY (15 questions) ====================
  {
    id: 'fam_01',
    category: 'Family',
    text: 'What is your comfort food when you are sad?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Fries', img: ICONS.fries },
      { t: 'Pizza', img: ICONS.pizza },
      { t: 'Chocolate', img: ICONS.chocolate },
      { t: 'Whatever is free', img: ICONS.freeFood },
      { t: 'Ice cream', img: ICONS.icecream },
      { t: 'Noodles', img: ICONS.noodles },
      { t: 'Home cooking', img: ICONS.homeCooking },
      { t: 'Biryani', img: ICONS.biryani }
    ]
  },
  {
    id: 'fam_02',
    category: 'Family',
    text: 'Does {name} prefer cats, dogs, or neither?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Cat', img: ICONS.petCat },
      { t: 'Neither', img: '' },
      { t: 'Dog', img: ICONS.petDog }
    ]
  },
  {
    id: 'fam_03',
    category: 'Family',
    text: 'What does {name} look forward to after retiring?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Volunteering', img: '' },
      { t: 'Travel', img: ICONS.travel },
      { t: 'Family time', img: '' },
      { t: 'Hobbies', img: ICONS.gaming }
    ]
  },
  {
    id: 'fam_04',
    category: 'Family',
    text: 'Is {name} veg or non-veg?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Non-veg', img: ICONS.biryani },
      { t: 'Eggetarian', img: '' },
      { t: 'Veg', img: ICONS.homeCooking }
    ]
  },
  {
    id: 'fam_05',
    category: 'Family',
    text: 'How often does {name} call their family/parents?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Every day', img: '' },
      { t: '2-3 times a week', img: '' },
      { t: 'Only on weekends', img: '' },
      { t: 'When they need something', img: '' }
    ]
  },
  {
    id: 'fam_06',
    category: 'Family',
    text: 'What family event does {name} enjoy most?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Festivals & Holidays', img: '' },
      { t: 'Birthday parties', img: ICONS.gift },
      { t: 'Wedding ceremonies', img: '' },
      { t: 'Quiet family dinners', img: ICONS.homeCooking }
    ]
  },
  {
    id: 'fam_07',
    category: 'Family',
    text: 'How does {name} react during a family drama or argument?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Gets popcorn and watches', img: ICONS.freeFood },
      { t: 'Acts as the peacemaker', img: '' },
      { t: 'Escapes to their room quietly', img: '' },
      { t: 'Takes control and lectures everyone', img: '' }
    ]
  },
  {
    id: 'fam_08',
    category: 'Family',
    text: 'What is {name}\\'s signature morning routine at home?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Hot tea or coffee first thing', img: ICONS.coffee },
      { t: 'Hit snooze 5 times', img: '' },
      { t: 'Morning workout / walk', img: '' },
      { t: 'Check phone for 30 minutes', img: '' }
    ]
  },
  {
    id: 'fam_09',
    category: 'Family',
    text: 'Who is {name} most likely to pamper in the family?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Mom', img: '' },
      { t: 'The pet', img: ICONS.petDog },
      { t: 'Younger siblings', img: '' },
      { t: 'Themselves', img: ICONS.chocolate }
    ]
  },
  {
    id: 'fam_10',
    category: 'Family',
    text: 'What would {name} do if their sibling asked for a big favor?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Help immediately with no questions', img: '' },
      { t: 'Roast them first, then help', img: '' },
      { t: 'Ask what\\'s in it for them', img: '' },
      { t: 'Tell them to ask parents instead', img: '' }
    ]
  },
  {
    id: 'fam_11',
    category: 'Family',
    text: 'What is {name}\\'s go-to dessert at a family celebration?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Ice cream tub', img: ICONS.icecream },
      { t: 'Chocolate cake', img: ICONS.chocolate },
      { t: 'Traditional Indian sweets', img: '' },
      { t: 'Whatever is left on the table', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fam_12',
    category: 'Family',
    text: 'What chore does {name} secretly dread doing at home?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Washing the dishes', img: '' },
      { t: 'Folding laundry', img: '' },
      { t: 'Cleaning the room', img: '' },
      { t: 'Grocery shopping', img: '' }
    ]
  },
  {
    id: 'fam_13',
    category: 'Family',
    text: 'Where does {name} prefer spending Sunday afternoons?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cozy couch with a movie', img: ICONS.movie },
      { t: 'Sleeping till evening', img: '' },
      { t: 'Family outing / dining', img: ICONS.homeCooking },
      { t: 'Gaming with snacks', img: ICONS.gaming }
    ]
  },
  {
    id: 'fam_14',
    category: 'Family',
    text: 'How does {name} handle unexpected relatives visiting?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Excited and serves everyone snacks', img: ICONS.fries },
      { t: 'Polite smile while planning escape', img: '' },
      { t: 'Hides in bedroom pretending to work', img: '' },
      { t: 'Disappears outside before they ring bell', img: '' }
    ]
  },
  {
    id: 'fam_15',
    category: 'Family',
    text: 'What is {name}\\'s favorite home relaxation spot?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Their bed with fluffy pillows', img: '' },
      { t: 'Balcony / terrace with breeze', img: '' },
      { t: 'Kitchen hunting for midnight snacks', img: ICONS.pizza },
      { t: 'Living room couch', img: '' }
    ]
  },

  // ==================== FRIENDS (15 questions) ====================
  {
    id: 'fri_01',
    category: 'Friends',
    text: 'What is the best way to spend a Friday night with {name}?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Movie / show marathon', img: ICONS.movie },
      { t: 'Multiplayer gaming', img: ICONS.gaming },
      { t: 'Late night drive & street food', img: ICONS.noodles },
      { t: 'Chill house party', img: ICONS.pizza }
    ]
  },
  {
    id: 'fri_02',
    category: 'Friends',
    text: 'Which cuisine does {name} crave most with friends?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Street food & chaat', img: ICONS.fries },
      { t: 'Chinese noodles', img: ICONS.noodles },
      { t: 'Hot cheesy pizza', img: ICONS.pizza },
      { t: 'Royal spicy biryani', img: ICONS.biryani }
    ]
  },
  {
    id: 'fri_03',
    category: 'Friends',
    text: 'What kind of friend is {name} in the group?',
    img: '',
    correct: 1,
    opts: [
      { t: 'The planner who organizes everything', img: '' },
      { t: 'The clown who makes everyone laugh', img: '' },
      { t: 'The mom friend who brings snacks', img: ICONS.chocolate },
      { t: 'The chill friend who just tags along', img: '' }
    ]
  },
  {
    id: 'fri_04',
    category: 'Friends',
    text: 'How quickly does {name} reply in the group chat?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Within 3 seconds flat', img: '' },
      { t: 'Replies in their head, sends 3 days later', img: '' },
      { t: 'Sends 10 memes instead of text', img: '' },
      { t: 'Only appears when food is involved', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fri_05',
    category: 'Friends',
    text: 'What is {name}\\'s go-to excuse when canceling plans?',
    img: '',
    correct: 0,
    opts: [
      { t: '"Something urgent came up at home"', img: '' },
      { t: '"I\\'m feeling too tired today"', img: '' },
      { t: 'Disappears and replies next morning', img: '' },
      { t: 'Honestly admits they want to stay in bed', img: '' }
    ]
  },
  {
    id: 'fri_06',
    category: 'Friends',
    text: 'If {name} got stranded on an island, who would they take?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Their smartest friend for survival', img: '' },
      { t: 'Their funniest friend for entertainment', img: '' },
      { t: 'A chef friend who knows how to cook', img: ICONS.homeCooking },
      { t: 'Their pet', img: ICONS.petDog }
    ]
  },
  {
    id: 'fri_07',
    category: 'Friends',
    text: 'What makes {name} laugh uncontrollably in public?',
    img: '',
    correct: 1,
    opts: [
      { t: 'A friend tripping or falling awkwardly', img: '' },
      { t: 'An inside joke no one else gets', img: '' },
      { t: 'Stupid relatable memes', img: '' },
      { t: 'Awkward eye contact in serious situations', img: '' }
    ]
  },
  {
    id: 'fri_08',
    category: 'Friends',
    text: 'What game does {name} get dangerously competitive at?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Uno / Monopoly', img: '' },
      { t: 'BGMI / Video games', img: ICONS.gaming },
      { t: 'Badminton / Sports', img: '' },
      { t: 'Antakshari / Music quiz', img: '' }
    ]
  },
  {
    id: 'fri_09',
    category: 'Friends',
    text: 'How does {name} celebrate their birthday with friends?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Midnight cake smash & chaos', img: ICONS.chocolate },
      { t: 'Dinner at their favorite restaurant', img: ICONS.biryani },
      { t: 'Road trip to scenic hills', img: ICONS.travel },
      { t: 'Turns off phone and relaxes', img: '' }
    ]
  },
  {
    id: 'fri_10',
    category: 'Friends',
    text: 'If you borrow clothes or a hoodie from {name}, will you return it?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Yes, washed and folded neatly', img: '' },
      { t: 'Only after 6 months and 5 reminders', img: '' },
      { t: 'Never, it belongs to you now', img: '' },
      { t: '{name} never lends clothes anyway', img: '' }
    ]
  },
  {
    id: 'fri_11',
    category: 'Friends',
    text: 'What is {name}\\'s superpower in the friend group?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Finding the best food spots anywhere', img: ICONS.fries },
      { t: 'Giving elite life & relationship advice', img: '' },
      { t: 'Always having gossip before anyone else', img: '' },
      { t: 'Never paying for parking or entry fees', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fri_12',
    category: 'Friends',
    text: 'What always starts an argument between {name} and friends?',
    img: '',
    correct: 0,
    opts: [
      { t: '"Where should we eat today?"', img: ICONS.pizza },
      { t: 'Who owes who on Splitwise', img: '' },
      { t: 'Choosing which movie or song to play', img: ICONS.movie },
      { t: 'Showing up 45 minutes late', img: '' }
    ]
  },
  {
    id: 'fri_13',
    category: 'Friends',
    text: 'What would {name} do if a friend got stuck at 2 AM?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Hop in the car and come rescue them', img: ICONS.supercar },
      { t: 'Book them an Uber from bed', img: '' },
      { t: 'Sleep through the phone ringing', img: '' },
      { t: 'Laugh first, then help', img: '' }
    ]
  },
  {
    id: 'fri_14',
    category: 'Friends',
    text: 'What is {name}\\'s signature drink when hanging out?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Chilled iced coffee / cold brew', img: ICONS.coffee },
      { t: 'Fizzy soda / energy drink', img: '' },
      { t: 'Fresh fruit juice / shake', img: '' },
      { t: 'Masala chai at a roadside stall', img: '' }
    ]
  },
  {
    id: 'fri_15',
    category: 'Friends',
    text: 'What trip does {name} always plan with friends that never happens?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Goa beach vacation', img: ICONS.beach },
      { t: 'Manali / Ladakh road trip', img: ICONS.disappearWoods },
      { t: 'International backpacking', img: ICONS.travel },
      { t: 'Camping under starry skies', img: ICONS.stargaze }
    ]
  },

  // ==================== TRUST (15 questions) ====================
  {
    id: 'tru_01',
    category: 'Trust',
    text: 'Can {name} keep a secret?',
    img: '',
    correct: 1,
    opts: [
      { t: 'No, spills it in 5 minutes', img: '' },
      { t: 'Yes, secret is locked forever', img: ICONS.lockSecret },
      { t: 'Only if you say "don\\'t tell anyone"', img: '' }
    ]
  },
  {
    id: 'tru_02',
    category: 'Trust',
    text: 'What is the money habit of {name}?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Spender', img: ICONS.supercar },
      { t: 'Saver', img: ICONS.lockSecret },
      { t: 'Impulse buyer', img: ICONS.chocolate },
      { t: 'Investor', img: ICONS.invest }
    ]
  },
  {
    id: 'tru_03',
    category: 'Trust',
    text: 'Would {name} ever peek at your unlocked phone?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Definitely yes, full detective mode', img: '' },
      { t: 'Never, respects privacy completely', img: ICONS.lockSecret },
      { t: 'Only to change your wallpaper or playlist', img: ICONS.gaming }
    ]
  },
  {
    id: 'tru_04',
    category: 'Trust',
    text: 'If {name} found an envelope of cash on the street, what would they do?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Pocket it with zero hesitation', img: '' },
      { t: 'Try to find the owner or give to authorities', img: ICONS.invest },
      { t: 'Donate part of it and treat friends', img: ICONS.freeFood }
    ]
  },
  {
    id: 'tru_05',
    category: 'Trust',
    text: 'Who does {name} trust with their deepest secrets?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Their best friend', img: '' },
      { t: 'Their sibling / family', img: '' },
      { t: 'Their partner / crush', img: ICONS.heart },
      { t: 'Nobody, keeps everything inside', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'tru_06',
    category: 'Trust',
    text: 'What is an absolute friendship dealbreaker for {name}?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Talking behind their back', img: '' },
      { t: 'Flaking on plans last minute repeatedly', img: '' },
      { t: 'Lying about serious things', img: ICONS.lockSecret },
      { t: 'Stealing food without asking', img: ICONS.fries }
    ]
  },
  {
    id: 'tru_07',
    category: 'Trust',
    text: 'Would {name} defend you if someone talked bad behind your back?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Yes, fiercely shuts them down', img: '' },
      { t: 'Listens quietly then warns you later', img: '' },
      { t: 'Stays neutral and minds their business', img: '' }
    ]
  },
  {
    id: 'tru_08',
    category: 'Trust',
    text: 'What does {name} value most in a person?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Honesty & loyalty', img: ICONS.lockSecret },
      { t: 'Sense of humor & energy', img: '' },
      { t: 'Ambition & hard work', img: ICONS.invest },
      { t: 'Kindness & empathy', img: ICONS.heart }
    ]
  },
  {
    id: 'tru_09',
    category: 'Trust',
    text: 'Has {name} ever forgiven someone who broke their trust?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Yes, but never forgets', img: '' },
      { t: 'Gives second chances easily', img: '' },
      { t: 'Once trust is broken, you are deleted forever', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'tru_10',
    category: 'Trust',
    text: 'If {name} promises to do something by tomorrow, what happens?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Done on time without fail', img: ICONS.invest },
      { t: 'Done at 11:59 PM in a panic', img: '' },
      { t: 'Forgets completely until reminded', img: '' },
      { t: 'Asks for an extension with puppy eyes', img: '' }
    ]
  },
  {
    id: 'tru_11',
    category: 'Trust',
    text: 'Can {name} be trusted to plan a surprise party?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Yes, executes it like a military mission', img: ICONS.gift },
      { t: 'No, accidentally gives it away beforehand', img: '' },
      { t: 'Plans the cake, forgets the guests', img: ICONS.chocolate }
    ]
  },
  {
    id: 'tru_12',
    category: 'Trust',
    text: 'How easily does {name} open up to new acquaintances?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Overshares their life story on day one', img: '' },
      { t: 'Friendly on surface, guarded inside', img: ICONS.lockSecret },
      { t: 'Takes months to truly trust someone', img: '' }
    ]
  },
  {
    id: 'tru_13',
    category: 'Trust',
    text: 'If {name} borrows your car or bike, how does it return?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cleaned and tank fully refueled', img: ICONS.supercar },
      { t: 'Exactly how it was given', img: '' },
      { t: 'Empty fuel tank with apologies', img: '' }
    ]
  },
  {
    id: 'tru_14',
    category: 'Trust',
    text: 'Who would {name} trust with their phone passcode?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Only their partner', img: ICONS.heart },
      { t: 'Their best friend & parents', img: '' },
      { t: 'Literally nobody on Earth', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'tru_15',
    category: 'Trust',
    text: 'What secret about {name} would surprise people most?',
    img: '',
    correct: 1,
    opts: [
      { t: 'They are actually a closet romantic', img: ICONS.heart },
      { t: 'They overthink every single text message', img: '' },
      { t: 'They cry watching animated movies', img: ICONS.movie }
    ]
  },

  // ==================== COUPLES (15 questions) ====================
  {
    id: 'cou_01',
    category: 'Couples',
    text: 'Love marriage or arranged: what would {name} pick?',
    img: '',
    correct: 2,
    opts: [
      { t: 'Love marriage', img: ICONS.heart },
      { t: 'Arranged', img: '' },
      { t: 'Love-cum-arranged', img: ICONS.candlelight },
      { t: 'Not marrying', img: '' }
    ]
  },
  {
    id: 'cou_02',
    category: 'Couples',
    text: 'Which relationship status fits {name} right now?',
    img: '',
    correct: 3,
    opts: [
      { t: 'It\\'s complicated', img: '' },
      { t: 'Married', img: ICONS.candlelight },
      { t: 'Single & loving it', img: '' },
      { t: 'Committed', img: ICONS.heart },
      { t: 'Ready to mingle', img: '' }
    ]
  },
  {
    id: 'cou_03',
    category: 'Couples',
    text: 'What is {name}\\'s dream first date idea?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Romantic candlelight dinner', img: ICONS.candlelight },
      { t: 'Sunset walk by the beach', img: ICONS.beach },
      { t: 'Cozy coffee shop & bookstore', img: ICONS.coffee },
      { t: 'Rooftop stargazing & music', img: ICONS.stargaze }
    ]
  },
  {
    id: 'cou_04',
    category: 'Couples',
    text: 'What is {name}\\'s primary love language?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Words of affirmation & compliments', img: '' },
      { t: 'Quality time & undivided attention', img: ICONS.heart },
      { t: 'Thoughtful surprise gifts', img: ICONS.gift },
      { t: 'Acts of service & cooking food', img: ICONS.homeCooking }
    ]
  },
  {
    id: 'cou_05',
    category: 'Couples',
    text: 'How does {name} handle relationship disagreements?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Talks it out calmly over food', img: ICONS.pizza },
      { t: 'Takes a breather first, resolves later', img: '' },
      { t: 'Silent treatment until other apologizes', img: '' },
      { t: 'Sends a paragraph of emojis and memes', img: '' }
    ]
  },
  {
    id: 'cou_06',
    category: 'Couples',
    text: 'What romantic gesture makes {name}\\'s heart melt?',
    img: '',
    correct: 1,
    opts: [
      { t: 'A handwritten letter / sweet note', img: ICONS.books },
      { t: 'Surprise food delivery of their cravings', img: ICONS.chocolate },
      { t: 'Remembering tiny details they mentioned', img: ICONS.heart },
      { t: 'Forehead kisses and long hugs', img: '' }
    ]
  },
  {
    id: 'cou_07',
    category: 'Couples',
    text: 'Does {name} believe in love at first sight?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Yes, 100% fairy tale believer', img: ICONS.heart },
      { t: 'Attraction yes, love takes time', img: ICONS.candlelight },
      { t: 'No, purely logical about dating', img: '' }
    ]
  },
  {
    id: 'cou_08',
    category: 'Couples',
    text: 'What gift would leave {name} speechless from a partner?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Surprise weekend getaway tickets', img: ICONS.travel },
      { t: 'Custom personalized photo album', img: ICONS.books },
      { t: 'Latest luxury gadget / console', img: ICONS.gaming },
      { t: 'Expensive jewelry or watch', img: ICONS.gift }
    ]
  },
  {
    id: 'cou_09',
    category: 'Couples',
    text: 'Where is {name}\\'s ultimate dream honeymoon destination?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Tropical Maldives overwater villa', img: ICONS.beach },
      { t: 'Swiss Alps snow cabin', img: ICONS.disappearWoods },
      { t: 'Paris romantic street cafes', img: ICONS.coffee },
      { t: 'Tokyo neon nightlife adventure', img: ICONS.noodles }
    ]
  },
  {
    id: 'cou_10',
    category: 'Couples',
    text: 'Is {name} jealous or chill in a relationship?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Super chill & secure', img: '' },
      { t: 'Secretly jealous but plays it cool', img: ICONS.heart },
      { t: 'Fiercely protective', img: ICONS.lockSecret }
    ]
  },
  {
    id: 'cou_11',
    category: 'Couples',
    text: 'What couple activity would {name} enjoy most?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cooking a new recipe together', img: ICONS.pizza },
      { t: 'Binge-watching an entire web series', img: ICONS.movie },
      { t: 'Gym or sports partner', img: '' },
      { t: 'Road trip singing loud songs', img: ICONS.supercar }
    ]
  },
  {
    id: 'cou_12',
    category: 'Couples',
    text: 'How does {name} cheer up their partner when sad?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Brings chocolate & warm food', img: ICONS.chocolate },
      { t: 'Listens patiently and cuddles', img: ICONS.heart },
      { t: 'Takes them out for a distraction drive', img: ICONS.supercar },
      { t: 'Acts silly and cracks dumb jokes', img: '' }
    ]
  },
  {
    id: 'cou_13',
    category: 'Couples',
    text: 'Who usually says "sorry" first after a small spat?',
    img: '',
    correct: 0,
    opts: [
      { t: '{name} apologizes first to keep peace', img: ICONS.heart },
      { t: 'The partner has to apologize', img: '' },
      { t: 'Both act like nothing happened and eat', img: ICONS.fries }
    ]
  },
  {
    id: 'cou_14',
    category: 'Couples',
    text: 'What is {name}\\'s favorite romantic movie vibe?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Cheesy feel-good Rom-Com', img: ICONS.movie },
      { t: 'Emotional tearjerker drama', img: '' },
      { t: 'Classic timeless romance', img: ICONS.candlelight },
      { t: 'Action movie with a romantic subplot', img: '' }
    ]
  },
  {
    id: 'cou_15',
    category: 'Couples',
    text: 'What song genre sets the mood for {name} on date night?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Acoustic / Indie Pop', img: ICONS.candlelight },
      { t: 'Bollywood romantic melodies', img: ICONS.heart },
      { t: 'R&B / Soul ballads', img: '' },
      { t: 'Upbeat party hits', img: '' }
    ]
  },

  // ==================== FUN (15 questions) ====================
  {
    id: 'fun_01',
    category: 'Fun',
    text: 'What would {name} do first if they won 10 million dollars?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Buy luxury mansion', img: ICONS.mansion },
      { t: 'Travel the world in first class', img: ICONS.travel },
      { t: 'Invest in stocks & crypto', img: ICONS.invest },
      { t: 'Buy crazy supercars', img: ICONS.supercar }
    ]
  },
  {
    id: 'fun_02',
    category: 'Fun',
    text: 'Which superpower would {name} choose without hesitation?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Instant Teleportation', img: ICONS.teleport },
      { t: 'Complete Invisibility', img: ICONS.invisibility },
      { t: 'Mind Reading', img: ICONS.mindReading },
      { t: 'Flying across skies', img: ICONS.flying }
    ]
  },
  {
    id: 'fun_03',
    category: 'Fun',
    text: 'If {name} was stranded in a zombie apocalypse, how long would they survive?',
    img: '',
    correct: 1,
    opts: [
      { t: 'First to die in the opening scene', img: '' },
      { t: 'Leads the survivor squad like a boss', img: ICONS.gaming },
      { t: 'Hides in a bunker full of snacks', img: ICONS.pizza },
      { t: 'Befriends the zombies somehow', img: '' }
    ]
  },
  {
    id: 'fun_04',
    category: 'Fun',
    text: 'What is {name}\\'s guilty pleasure midnight snack?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Instant Maggi / Ramen', img: ICONS.noodles },
      { t: 'Cold leftover pizza', img: ICONS.pizza },
      { t: 'Scoop of ice cream straight from tub', img: ICONS.icecream },
      { t: 'Potato chips / nachos', img: ICONS.fries }
    ]
  },
  {
    id: 'fun_05',
    category: 'Fun',
    text: 'What kind of driver is {name} on an open highway?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Fast & Furious speed demon', img: ICONS.supercar },
      { t: 'Careful cruiser following every rule', img: '' },
      { t: 'DJ driver singing loudly with windows down', img: '' },
      { t: 'Nervous driver panicking at every turn', img: '' }
    ]
  },
  {
    id: 'fun_06',
    category: 'Fun',
    text: 'What would {name}\\'s autobiography title be?',
    img: '',
    correct: 1,
    opts: [
      { t: '"I\\'m Tired: The True Story"', img: '' },
      { t: '"Late, Hungry, and Confused"', img: ICONS.fries },
      { t: '"Accidentally Successful"', img: ICONS.invest },
      { t: '"How Did I Survive This Long?"', img: '' }
    ]
  },
  {
    id: 'fun_07',
    category: 'Fun',
    text: 'How does {name} react when watching a horror movie jump scare?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Stone cold face, doesn\\'t flinch', img: '' },
      { t: 'Screams loud and throws the popcorn', img: ICONS.movie },
      { t: 'Hides behind fingers the entire movie', img: '' },
      { t: 'Laughs because the monster looks fake', img: '' }
    ]
  },
  {
    id: 'fun_08',
    category: 'Fun',
    text: 'What would {name} do if they woke up with alien tentacles?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Use them to reach the TV remote from bed', img: ICONS.gaming },
      { t: 'Panic and call their mom crying', img: '' },
      { t: 'Post a TikTok and go viral', img: '' },
      { t: 'Become a masked superhero', img: '' }
    ]
  },
  {
    id: 'fun_09',
    category: 'Fun',
    text: 'What would {name} do if they suddenly had a time machine?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Travel to ancient dinosaurs era', img: '' },
      { t: 'Go to the future to see flying cars', img: ICONS.timeTravel },
      { t: 'Go back and undo embarrassing moments', img: '' },
      { t: 'Invest in Bitcoin in 2010', img: ICONS.invest }
    ]
  },
  {
    id: 'fun_10',
    category: 'Fun',
    text: 'If {name} got dared to do karaoke, what happens?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Grabs mic, screams lyrics with pure passion', img: '' },
      { t: 'Requires 3 drinks first before touching mic', img: '' },
      { t: 'Hides in bathroom until karaoke ends', img: '' },
      { t: 'Sings surprisingly like an angel', img: '' }
    ]
  },
  {
    id: 'fun_11',
    category: 'Fun',
    text: 'What animal matches {name}\\'s spirit most?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Lazy cozy Panda', img: '' },
      { t: 'Energetic loyal Golden Retriever', img: ICONS.petDog },
      { t: 'Sassy independent Cat', img: ICONS.petCat },
      { t: 'Night owl staying up till 4 AM', img: ICONS.stargaze }
    ]
  },
  {
    id: 'fun_12',
    category: 'Fun',
    text: 'How does {name} handle eating super spicy food?',
    img: '',
    correct: 1,
    opts: [
      { t: 'Eats without breaking a sweat', img: ICONS.biryani },
      { t: 'Tears streaming, glugging a gallon of milk', img: ICONS.icecream },
      { t: 'Refuses to touch anything spicy', img: '' },
      { t: 'Claims it\\'s not spicy while visibly suffering', img: '' }
    ]
  },
  {
    id: 'fun_13',
    category: 'Fun',
    text: 'What is {name}\\'s online shopping habit?',
    img: '',
    correct: 0,
    opts: [
      { t: '50 items in cart, never actually buys', img: '' },
      { t: 'Buys random 2 AM gadgets they don\\'t need', img: ICONS.gift },
      { t: 'Checks reviews on 10 different sites first', img: '' },
      { t: 'Only buys when there is a 70% off sale', img: ICONS.freeFood }
    ]
  },
  {
    id: 'fun_14',
    category: 'Fun',
    text: 'If {name} could vanish from society for a month, where would they go?',
    img: '',
    correct: 0,
    opts: [
      { t: 'A secluded cabin deep in the mountains', img: ICONS.disappearWoods },
      { t: 'A private beach island with no Wi-Fi', img: ICONS.beach },
      { t: 'A bustling luxury city hotel suite', img: ICONS.mansion },
      { t: 'Stay at home with door locked', img: ICONS.gaming }
    ]
  },
  {
    id: 'fun_15',
    category: 'Fun',
    text: 'What is {name}\\'s most unhinged talent?',
    img: '',
    correct: 0,
    opts: [
      { t: 'Can binge an entire 10-season show in 3 days', img: ICONS.movie },
      { t: 'Can remember lyrics to songs from 10 years ago', img: '' },
      { t: 'Can sleep in any position anywhere', img: '' },
      { t: 'Can accurately guess the bill total before receipt', img: ICONS.invest }
    ]
  }
];

module.exports = { QUESTIONS_BANK, ICONS };
`;

fs.writeFileSync(outPath, code, 'utf8');
console.log('Successfully wrote questions-bank.js with', 75, 'questions!');

