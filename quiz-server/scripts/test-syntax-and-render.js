const fs = require('fs');
const path = require('path');

function checkFile(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const content = fs.readFileSync(fullPath, 'utf8');
  console.log(`Checking ${relPath}... Length: ${content.length}`);

  // Extract <script> blocks
  const scriptRegex = /<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi;
  let match;
  let sIndex = 0;
  while ((match = scriptRegex.exec(content)) !== null) {
    sIndex++;
    const js = match[1];
    if (!js.trim()) continue;
    try {
      new Function(js);
      console.log(`  ✓ Script block ${sIndex} valid JS syntax.`);
    } catch (err) {
      console.error(`  ✗ Script block ${sIndex} syntax error:`, err.message);
      process.exit(1);
    }
  }
}

checkFile('views/admin.html');
checkFile('public/index.html');
console.log('All files syntax checked successfully!');

