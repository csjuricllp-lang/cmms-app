const fs = require('fs');
const path = require('path');

const dir = path.join(process.cwd(), 'src/super-admin/controllers');
const files = fs.readdirSync(dir);

for (const f of files) {
  if (f.endsWith('.controller.ts')) {
    const fp = path.join(dir, f);
    let c = fs.readFileSync(fp, 'utf8');
    
    if (c.includes('@AllowAnyRole()')) {
      continue;
    }
    
    if (!c.includes('AllowAnyRole')) {
      c = "import { AllowAnyRole } from '../../auth/decorators/allow-any-role.decorator';\n" + c;
    }
    
    c = c.replace(/(@Controller\([^\)]*\)\r?\n)(@UseGuards\([^\)]*\)\r?\n)?(export class)/g, '$1$2@AllowAnyRole()\n$3');
    
    fs.writeFileSync(fp, c);
    console.log('Fixed ' + f);
  }
}
