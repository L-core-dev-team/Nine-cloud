import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROLOGUE_PLACES, sunAtGameMinute } from '../../packages/world/dist/index.js';
const table = {};
for (const [place,geography] of Object.entries(PROLOGUE_PLACES)) {
  const rows = {};
  for (const minute of [300,350,370,500,570,700,840,860,1010,1030,1055,1110,1170]) rows[minute]=sunAtGameMinute(minute,geography);
  table[place]=rows;
}
writeFileSync(resolve(process.argv[2],'sun.json'),JSON.stringify(table)+'\n');
