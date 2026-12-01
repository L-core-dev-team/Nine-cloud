import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { base64, CardError, hash, parseFile } from './parser.js';

export const backupLimit = 64 * 1024 * 1024;
const uid = z.uuid();
const index = z.int().min(0).max(1000);
const safeText = (length:number) => z.string().max(length).refine(s=>!s.includes('\0'));
const file = z.strictObject({id:uid, kind:z.enum(['card','worldbook','attachment']), filename:safeText(255).regex(/^[^/\\:]+$/).refine(s=>s!=='.'&&s!=='..'), bytes:z.string().max(11200000)});
const card = z.strictObject({id:uid,file:uid,links:z.array(z.strictObject({uri:safeText(2048),file:uid})).max(32)});
const persona = z.strictObject({id:uid,name:safeText(256),description:safeText(8000),extensions:z.record(z.string(),z.unknown()).refine(e=>Buffer.byteLength(JSON.stringify(e))<=16000)});
const member = z.strictObject({id:uid,card:uid,name:safeText(256),books:z.array(uid).max(100)});
const reply = z.strictObject({speaker:uid,text:safeText(8000).min(1)});
const turn = z.strictObject({key:uid,action:safeText(8000),text:safeText(32000),mode:z.enum(['auto','manual','multi']).nullable(),selected:z.array(uid).max(3),replies:z.array(reply).max(12)});
const volume = z.strictObject({id:uid,card:uid,title:safeText(120),archived:z.boolean(),previous:uid.nullable(),fork:uid.nullable(),cut:index.nullable(),greeting:z.int().min(-1).max(100000),recursive:z.boolean(),persona:uid.nullable(),books:z.array(uid).max(100),members:z.array(member).max(3),strategy:z.enum(['manual','auto']).nullable(),turns:z.array(turn).max(1000)});
const data = z.strictObject({root:uid,files:z.array(file).max(100),cards:z.array(card).max(300),personas:z.array(persona).max(100),volumes:z.array(volume).min(1).max(100)});
type Data = z.infer<typeof data>;
type Volume = z.infer<typeof volume>;
export type StoryArchive = {format:'jiuxiao-tavern-story';version:1;sha256:string;story:Data};
function check(ok:unknown): asserts ok {if(!ok) throw new CardError('INVALID_STORY_BACKUP',400);}
function unique<T>(values:T[]){check(new Set(values).size===values.length);}
function indexById<T extends {id:string}>(rows:T[]) {unique(rows.map(r=>r.id));return new Map(rows.map(r=>[r.id,r]));}
function inspect(story:Data) {
  const files=indexById(story.files),cards=indexById(story.cards),personas=indexById(story.personas),volumes=indexById(story.volumes);
  const assets=new Map(story.files.map(f=>{
    const bytes=base64(f.bytes);
    return [f.id,{bytes,parsed:parseFile(bytes,f.kind)}] as const;
  }));
  for(const c of cards.values()){
    check(files.get(c.file)?.kind==='card');unique(c.links.map(l=>l.uri));
    for(const l of c.links) check(['attachment','worldbook'].includes(files.get(l.file)?.kind??''));
    const links=new Set(c.links.map(l=>l.uri));
    check(assets.get(c.file)!.parsed.assetRefs.every(ref=>links.has(ref)));
  }
  const ordered:Volume[]=[],seen=new Set<string>();
  function visit(v:Volume,stack:Set<string>){
    if(seen.has(v.id))return;
    check(!stack.has(v.id));stack.add(v.id);
    const parent=v.previous??v.fork;
    check(!(v.previous&&v.fork) && (!!v.fork===(v.cut!==null)));
    if(parent){const p=volumes.get(parent);check(p);visit(p,stack);check(v.card===p.card && v.persona===p.persona);
      check(JSON.stringify(v.members)===JSON.stringify(p.members)&&JSON.stringify(v.books)===JSON.stringify(p.books)&&v.greeting===p.greeting&&v.recursive===p.recursive);
      if(v.cut!==null){check(v.cut<=p.turns.length && v.cut<=v.turns.length);
        for(let i=0;i<v.cut;i++)check(JSON.stringify(v.turns[i])===JSON.stringify(p.turns[i]));
      }
    }else check(v.id===story.root);
    seen.add(v.id);ordered.push(v);
  }
  for(const v of volumes.values()){
    visit(v,new Set());check(cards.has(v.card) && (!v.persona||personas.has(v.persona)));
    check((v.members.length===0 && v.strategy===null)||(v.members.length>=2&&v.strategy!==null&&v.members[0]?.card===v.card));
    const ids=new Set(v.members.map(m=>m.id));unique(v.members.map(m=>m.id));unique(v.members.map(m=>m.card));unique(v.books);unique(v.turns.map(t=>t.key));
    for(const m of v.members){check(cards.has(m.card));unique(m.books);}
    for(const id of [...v.books,...v.members.flatMap(m=>m.books)])check(files.get(id)?.kind==='worldbook');
    for(const t of v.turns){
      if(v.members.length){check(t.mode&&t.selected.length&&t.replies.length&&t.selected.every(x=>ids.has(x))&&t.replies.every(r=>t.selected.includes(r.speaker)));}
      else check(!t.mode&&!t.selected.length&&!t.replies.length);
    }
  }
  const usedCards=new Set(ordered.flatMap(v=>[v.card,...v.members.map(m=>m.card)]));
  const usedPersonas=new Set(ordered.flatMap(v=>v.persona?[v.persona]:[]));
  const usedFiles=new Set([...story.cards.flatMap(c=>[c.file,...c.links.map(l=>l.file)]),...ordered.flatMap(v=>[...v.books,...v.members.flatMap(m=>m.books)])]);
  check(usedCards.size===cards.size && usedPersonas.size===personas.size && usedFiles.size===files.size);
  check(volumes.has(story.root));
  return {assets,ordered};
}
export function openArchive(input:unknown){
  const envelope=z.strictObject({format:z.literal('jiuxiao-tavern-story'),version:z.literal(1),sha256:z.string().regex(/^[a-f0-9]{64}$/),story:data}).safeParse(input);
  check(envelope.success);
  const archive=envelope.data;
  check(hash(JSON.stringify(archive.story))===archive.sha256);
  return {archive,...inspect(archive.story)};
}
export async function restoreStory(c:PoolClient,owner:string,opened:ReturnType<typeof openArchive>) {
  const {archive,assets,ordered}=opened;
  const existing=(await c.query('SELECT id FROM card_import.sessions WHERE owner_id=$1 AND backup_digest=$2',[owner,archive.sha256])).rows[0];
  if(existing)return {id:existing.id};
  const story=archive.story;
  const count=(await c.query('SELECT count(*)::int AS n FROM card_import.sessions WHERE owner_id=$1',[owner])).rows[0].n;
  if(count+ordered.length>100)throw new CardError('SESSION_QUOTA',413);
  const usage=(await c.query('SELECT count(*)::int AS n,COALESCE(sum(octet_length(original)),0)::int AS bytes FROM card_import.imports WHERE owner_id=$1',[owner])).rows[0];
  const fileIds=new Map<string,string>(),cardIds=new Map<string,string>(),personaIds=new Map<string,string>();
  for(const f of story.files){
    const {bytes,parsed}=assets.get(f.id)!;
    const digest=hash(bytes);
    const known=(await c.query('SELECT id FROM card_import.imports WHERE owner_id=$1 AND kind=$2 AND sha256=$3',[owner,f.kind,digest])).rows[0];
    if(known){fileIds.set(f.id,known.id);continue;}
    usage.n++;usage.bytes+=bytes.length;
    if(usage.n>100||usage.bytes>32*1024*1024)throw new CardError('IMPORT_QUOTA',413);
    const id=randomUUID();fileIds.set(f.id,id);
    await c.query('INSERT INTO card_import.imports(owner_id,id,sha256,kind,filename,original,parsed) VALUES($1,$2,$3,$4,$5,$6,$7)',[owner,id,digest,f.kind,f.filename,bytes,JSON.stringify(parsed)]);
  }
  for(const card of story.cards){
    const id=randomUUID();cardIds.set(card.id,id);
    const links=card.links.map(l=>({uri:l.uri,importId:fileIds.get(l.file)!}));
    const metadata={source:'故事备份',notes:'',parentId:null,importId:fileIds.get(card.file),links};
    await c.query('INSERT INTO card_import.cards(owner_id,id,import_id,metadata) VALUES($1,$2,$3,$4)',[owner,id,metadata.importId,JSON.stringify(metadata)]);
    for(const l of links)await c.query('INSERT INTO card_import.links(owner_id,card_id,import_id,uri) VALUES($1,$2,$3,$4)',[owner,id,l.importId,l.uri]);
  }
  for(const p of story.personas){
    const id=randomUUID(),version=randomUUID();personaIds.set(p.id,version);
    await c.query('INSERT INTO card_import.personas(owner_id,id) VALUES($1,$2)',[owner,id]);
    await c.query('INSERT INTO card_import.persona_versions(owner_id,id,persona_id,name,description,extensions) VALUES($1,$2,$3,$4,$5,$6)',[owner,version,id,p.name,p.description,JSON.stringify(p.extensions)]);
  }
  const sessions=new Map(ordered.map(v=>[v.id,randomUUID()])),earlier=new Map<string,string|null>();
  for(const v of ordered){
    const id=sessions.get(v.id)!;
    const previous=v.previous?sessions.get(v.previous):null;
    const inherited=v.fork?earlier.get(v.fork):null;
    earlier.set(v.id,previous??inherited??null);
    await c.query(`INSERT INTO card_import.sessions(owner_id,id,card_id,title,archived,previous_id,fork_source,fork_revision,inherited_volume,revision,greeting_index,recursive_worldbook,backup_digest)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[owner,id,cardIds.get(v.card),v.title,v.archived,previous,v.fork?sessions.get(v.fork):null,v.cut,inherited,v.turns.length,v.greeting,v.recursive,v.id===story.root?archive.sha256:null]);
    if(v.persona)await c.query('INSERT INTO card_import.session_personas(owner_id,session_id,version_id) VALUES($1,$2,$3)',[owner,id,personaIds.get(v.persona)]);
    for(const book of v.books)await c.query('INSERT INTO card_import.session_worldbooks(owner_id,session_id,import_id) VALUES($1,$2,$3)',[owner,id,fileIds.get(book)]);
    if(v.strategy)await c.query('INSERT INTO card_import.group_settings(owner_id,session_id,strategy) VALUES($1,$2,$3)',[owner,id,v.strategy]);
    for(const [i,m] of v.members.entries()){
      await c.query('INSERT INTO card_import.group_participants(owner_id,session_id,id,card_id,ordinal,display_name) VALUES($1,$2,$3,$4,$5,$6)',[owner,id,m.id,cardIds.get(m.card),i,m.name]);
      for(const book of m.books)await c.query('INSERT INTO card_import.group_participant_worldbooks(owner_id,session_id,participant_id,import_id) VALUES($1,$2,$3,$4)',[owner,id,m.id,fileIds.get(book)]);
    }
    for(const [i,t] of v.turns.entries()){
      await c.query(`INSERT INTO card_import.requests(owner_id,session_id,key,fingerprint,expected_revision,action,status,narrative,resulting_revision,expires_at)
        VALUES($1,$2,$3,'imported',$4,$5,'completed',$6,$7,now())`,[owner,id,t.key,i,t.action,t.text,i+1]);
      if(t.mode)await c.query('INSERT INTO card_import.group_turns(owner_id,session_id,key,mode,selected) VALUES($1,$2,$3,$4,$5)',[owner,id,t.key,t.mode,JSON.stringify(t.selected)]);
      for(const [n,r] of t.replies.entries())await c.query('INSERT INTO card_import.group_messages(owner_id,session_id,key,ordinal,participant_id,body) VALUES($1,$2,$3,$4,$5,$6)',[owner,id,t.key,n,r.speaker,r.text]);
    }
  }
  return {id:sessions.get(story.root)!};
}

export async function packStory(c:PoolClient,owner:string,id:string,whole:boolean):Promise<StoryArchive>{
  const rows=async(sql:string,args:unknown[]=[]) => (await c.query(sql,[owner,...args])).rows;
  const all=await rows('SELECT id,card_id,title,archived,previous_id,fork_source,fork_revision,greeting_index,recursive_worldbook,revision FROM card_import.sessions WHERE owner_id=$1 ORDER BY id FOR SHARE');
  const byId=new Map(all.map(v=>[v.id,v]));
  if(!byId.has(id))throw new CardError('NOT_FOUND',404);
  const path=(key:string)=>{const chain=new Set<string>();let row=byId.get(key);while(row){check(!chain.has(row.id));chain.add(row.id);row=byId.get(row.previous_id??row.fork_source);}return [...chain];};
  const lineage=path(id),root=lineage.at(-1)!;
  const selected=all.filter(v=>whole?path(v.id).at(-1)===root:lineage.includes(v.id));
  const story:Data={root,files:[],cards:[],personas:[],volumes:[]};
  const fileIds=new Set<string>(),cardIds=new Set<string>(),personaIds=new Set<string>();
  let used=0;const accountSize=(value:unknown)=>{used+=Buffer.byteLength(JSON.stringify(value));if(used>backupLimit-2048)throw new CardError('STORY_BACKUP_TOO_LARGE',413);};
  for(const s of selected){
    const load=(sql:string)=>rows(sql,[s.id]);
    if((await load("SELECT 1 FROM card_import.requests WHERE owner_id=$1 AND session_id=$2 AND status='pending'")).length)throw new CardError('REQUEST_PENDING',409);
    if((await load("SELECT 1 FROM card_import.model_calls WHERE owner_id=$1 AND session_id=$2 AND outcome='unknown' LIMIT 1")).length)throw new CardError('MODEL_OUTCOME_UNKNOWN',409);
    const books=(await load('SELECT import_id FROM card_import.session_worldbooks WHERE owner_id=$1 AND session_id=$2 ORDER BY import_id')).map(x=>x.import_id);
    const members=await load('SELECT id,card_id AS card,display_name AS name,ARRAY(SELECT import_id FROM card_import.group_participant_worldbooks b WHERE (b.owner_id,b.session_id,b.participant_id)=(p.owner_id,p.session_id,p.id) ORDER BY import_id) AS books FROM card_import.group_participants p WHERE owner_id=$1 AND session_id=$2 ORDER BY ordinal');
    const persona=(await load('SELECT version_id FROM card_import.session_personas WHERE owner_id=$1 AND session_id=$2'))[0]?.version_id??null;
    const strategy=(await load('SELECT strategy FROM card_import.group_settings WHERE owner_id=$1 AND session_id=$2'))[0]?.strategy??null;
    const turns=await load(`SELECT r.key,r.action,r.narrative AS text,t.mode,COALESCE(t.selected,'[]') AS selected,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('speaker',m.participant_id,'text',m.body) ORDER BY m.ordinal) FROM card_import.group_messages m WHERE (m.owner_id,m.session_id,m.key)=(r.owner_id,r.session_id,r.key)),'[]') AS replies
      FROM card_import.requests r LEFT JOIN card_import.group_turns t USING(owner_id,session_id,key) WHERE r.owner_id=$1 AND r.session_id=$2 AND r.status='completed' ORDER BY r.resulting_revision`);
    check(turns.length===s.revision);
    const v=volume.parse({id:s.id,card:s.card_id,title:s.title,archived:s.archived,previous:s.previous_id,fork:s.fork_source,cut:s.fork_revision,greeting:s.greeting_index,recursive:s.recursive_worldbook,persona,books,members,strategy,turns});
    accountSize(v);story.volumes.push(v);cardIds.add(v.card);if(persona)personaIds.add(persona);
    for(const m of v.members)cardIds.add(m.card);
    for(const book of [...books,...v.members.flatMap(m=>m.books)])fileIds.add(book);
  }
  for(const id of [...cardIds].sort()){
    const row=(await rows('SELECT id,import_id AS file FROM card_import.cards WHERE owner_id=$1 AND id=$2',[id]))[0];
    check(row);const links=await rows('SELECT uri,import_id AS file FROM card_import.links WHERE owner_id=$1 AND card_id=$2 ORDER BY uri',[id]);
    const item=card.parse({...row,links});story.cards.push(item);fileIds.add(item.file);for(const l of item.links)fileIds.add(l.file);
  }
  for(const id of [...personaIds].sort())story.personas.push(persona.parse((await rows('SELECT id,name,description,extensions FROM card_import.persona_versions WHERE owner_id=$1 AND id=$2',[id]))[0]));
  for(const id of [...fileIds].sort()){
    const row=(await rows('SELECT id,kind,filename,original FROM card_import.imports WHERE owner_id=$1 AND id=$2',[id]))[0];check(row);
    const item=file.parse({id,kind:row.kind,filename:row.filename.split(/[\\/]/).pop(),bytes:row.original.toString('base64')});accountSize(item);story.files.push(item);
  }
  return {format:'jiuxiao-tavern-story',version:1,sha256:hash(JSON.stringify(story)),story};
}
