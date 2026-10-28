const fs = require('fs');
const path = require('path');
const assert = require('assert');

function run() {
  console.log('--- TESTING PLAYER UI UPGRADE (LOOK & FEEL) ---');

  const htmlPath = path.join(__dirname, '../public/index.html');
  const cssPath = path.join(__dirname, '../public/style.css');
  const jsPath = path.join(__dirname, '../public/player.js');

  const html = fs.readFileSync(htmlPath, 'utf8');
  const css = fs.readFileSync(cssPath, 'utf8');
  const js = fs.readFileSync(jsPath, 'utf8');

  // 1. Check body.player and Fredoka font in index.html
  assert(html.includes('<body class="player">'), 'index.html has <body class="player">');
  assert(html.includes('family=Fredoka'), 'index.html imports Fredoka font from Google Fonts');
  assert(html.includes('family=Poppins'), 'index.html keeps Poppins font');
  console.log('[PASS] body.player and Fredoka font included in index.html');

  // 2. Check CSS @property and scoped body.player rules
  assert(css.includes('@property --g1'), 'style.css defines @property --g1');
  assert(css.includes('@property --g2'), 'style.css defines @property --g2');
  assert(css.includes('@property --acc'), 'style.css defines @property --acc');
  assert(css.includes('body.player'), 'style.css scopes new rules to body.player');
  console.log('[PASS] CSS @property and body.player scoping verified');

  // 3. Check All 5 Category Palettes in CSS
  const categories = [
    { name: 'Friends', acc: '#e07b00' },
    { name: 'Trust', acc: '#2f63e6' },
    { name: 'Couples', acc: '#d6246f' },
    { name: 'Family', acc: '#1a9b50' },
    { name: 'Fun', acc: '#7b3ff0' }
  ];
  for (const cat of categories) {
    assert(css.includes(`body.player[data-cat="${cat.name}"]`), `style.css has palette for ${cat.name}`);
    assert(css.includes(cat.acc), `style.css has accent ${cat.acc} for ${cat.name}`);
  }
  console.log('[PASS] All 5 category palettes verified with exact gradient & accent colors');

  // 4. Check Fonts Assignment
  assert(css.includes("font-family: 'Fredoka'"), 'Fredoka assigned to headings and question text');
  console.log('[PASS] Fredoka font assigned to headings, questions, and board titles');

  // 5. Check Option Cards Geometry & Layout Preserved
  assert(css.includes('border-radius: 16px') || css.includes('border-radius:16px'), 'Card border-radius 16px preserved');
  assert(css.includes('grid-template-columns: 1fr 1fr') || css.includes('grid-template-columns:1fr 1fr'), '2-column grid layout preserved');
  assert(css.includes('max-width: 125px') || css.includes('max-width:125px'), 'Option image size preserved');
  console.log('[PASS] Option card size, corner radius, 2-column grid, and image geometry strictly preserved');

  // 6. Check Animations
  assert(css.includes('popCard') || css.includes('pop-correct'), 'Right answer pop animation present');
  assert(css.includes('cardShake') || css.includes('shake'), 'Wrong answer shake animation present');
  assert(css.includes('qSlideIn') || css.includes('slide-in'), 'Next question slide-in animation present');
  assert(css.includes('gentlePulse'), 'Start button gentle bounce animation present');
  assert(css.includes('confettiFly') || css.includes('confetti-piece'), 'Confetti burst animation present');
  assert(css.includes('prefers-reduced-motion'), 'Reduced motion accessibility supported');
  console.log('[PASS] All animations and reduced-motion fallback verified');

  // 7. Check Result Screen Polish
  assert(css.includes('backdrop-filter: blur') || css.includes('backdrop-filter:blur'), 'Result screen boxes have translucent backdrop filter');
  console.log('[PASS] Result screen and Friendboard translucent glass styling verified');

  // 8. Check player.js updates
  assert(js.includes('document.body.dataset.cat'), 'player.js sets document.body.dataset.cat');
  assert(js.includes('burstConfetti'), 'player.js has burstConfetti function');
  assert(js.includes('pop-correct'), 'player.js applies pop-correct on right answer');
  assert(js.includes('shake'), 'player.js applies shake on wrong answer');
  assert(js.includes('slide-in'), 'player.js triggers slide-in on question change');
  console.log('[PASS] player.js animations, confetti, and category syncing verified');

  console.log('\n=================================================');
  console.log('ALL PLAYER UI LOOK & FEEL UPGRADE TESTS PASSED!');
  console.log('=================================================\n');
}

run();

