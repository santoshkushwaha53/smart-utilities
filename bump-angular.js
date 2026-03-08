const fs = require('fs');

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const v = '20.3.17';

function bump(deps){
  if (!deps) return;
  for (const k of Object.keys(deps)) {
    if (k.startsWith('@angular/')) deps[k] = v;
  }
}

bump(pkg.dependencies);
bump(pkg.devDependencies);

fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2));
console.log('✅ Set all @angular/* to', v);
