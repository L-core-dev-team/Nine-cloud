import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it, expect } from 'vitest';
import { baseScene, baseWorld } from '../fixtures.js';
import { initSpendLedger, readSpendLedgerState } from './l4d-spend-ledger.js';

const exec = promisify(execFile);
const api = fileURLToPath(new URL('../../../', import.meta.url));
describe('sealed final CLI with synthetic transport', () => {
  for (const stop of ['sent', 'settled', 'complete']) {
    it(stop + ': concurrent and restarted contenders cannot send the same set', async () => {
      const dir = await mkdtemp(join(tmpdir(), 'l4d-seal-'));
      try {
        const path = (name: string) => join(dir, name);
        const ledger = path('ledger.json');
        await initSpendLedger({path: ledger, caps: {currency:'CNY', totalCny:2,totalUnlimited:false,
          providers:{google:{maxCny:2,unlimited:false}}}});
        await writeFile(path('cases.json'), JSON.stringify(Array.from({length:12}, (_,i)=>({
          id:'fixture-'+i,subset:'final',world:baseWorld([]),scene:baseScene(),prose:'雨停。'
        }))));
        await writeFile(path('config.json'), JSON.stringify({auditor:{protocol:'gemini-content',provider:'google',
          model:'fixture',modelVersion:'fixture',baseUrl:'https://fixture.invalid',keyEnv:'NARRATIVE_KEY_SEAL_FIXTURE',
          budget:{maxCny:2,maxCalls:20,unlimited:false},maxOutputTokens:512,
          price:{inputCnyPerMTok:1,outputCnyPerMTok:2}}}));
        await writeFile(path('mock.mjs'), `
          import {appendFileSync, mkdirSync} from 'node:fs';
          let count=0;
          globalThis.fetch=async()=>{
            appendFileSync(process.env.SENDS,'sent\\n');
            if(process.env.STOP==='sent') process.exit(81);
            if(++count===12 && process.env.STOP==='settled') mkdirSync(process.env.REPORT);
            return new Response(JSON.stringify({modelVersion:'fixture',candidates:[{content:{parts:[{text:'{"claims":[]}'}]}}],
              usageMetadata:{promptTokenCount:12,candidatesTokenCount:5}}),{status:200});
          };
        `);
        const run = (name: string) => exec(process.execPath, ['--import','tsx','--import',pathToFileURL(path('mock.mjs')).href,
          'scripts/narrative-engine/l4d-audit.ts','--live','--cases',path('cases.json'),'--subset','final','--sealed',
          '--seal-receipt',path(name+'.seal'),'--out',path(name+'.json'),'--config',path('config.json'),
          '--max-cost','2','--spend-ledger',ledger],{cwd:api,env:{...process.env,NARRATIVE_KEY_SEAL_FIXTURE:'fixture',
          SENDS:path('sends'),REPORT:path(name+'.json'),STOP:stop}});
        const results=await Promise.allSettled([run('first'),run('second')]);
        const expected=stop==='sent'?1:12;
        const sends=async()=>{
          try { return (await readFile(path('sends'),'utf8')).trim().split('\n').filter(Boolean).length; }
          catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
            throw error;
          }
        };
        // Child processes exit after their last synchronous append, but Windows
        // file visibility can lag the process close under parallel load. Wait
        // for the expected count without weakening the exact-count assertion.
        const waitForSends=async()=>{
          const deadline=Date.now()+3000;
          let count=await sends();
          while (count<expected && Date.now()<deadline) {
            await new Promise(resolve=>setTimeout(resolve,25));
            count=await sends();
          }
          return count;
        };
        expect(await waitForSends()).toBe(expected);
        expect(results.filter(row=>row.status==='fulfilled')).toHaveLength(stop==='complete'?1:0);
        const before=await readSpendLedgerState(ledger);
        expect(Object.keys(before.reservations)).toHaveLength(stop==='sent'?1:0);
        expect(before.total.spentCny>0).toBe(stop!=='sent');
        for(const name of ['first','renamed']) await expect(run(name)).rejects.toThrow();
        expect(await waitForSends()).toBe(expected);
        expect(await readSpendLedgerState(ledger)).toEqual(before);
      } finally { await rm(dir,{recursive:true,force:true}); }
    }, 30000);
  }
});
