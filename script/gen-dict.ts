import * as fs from 'fs';
import * as path from 'path';
(() => {
    let length = 10000;
    let str = ``;
    for (let i = 0; i < length; i++) {
        str += `index-${i}\r\n`;
        str += new Array(10).fill(`<div>index-${i}-${(Math.random() * 100000000000000000).toString(16)}</div>\r\n`).join('');
        str +=i===length-1?'</>': `</>\r\n`;
    }
    fs.writeFileSync(path.resolve(process.cwd(), 'test/gen.txt'), str);
})();
