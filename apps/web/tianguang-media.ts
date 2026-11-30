import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const contentTypes: Record<string,string> = {'.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg','.json':'application/json'};
type RecordEntry = {path:string; sha256:string; bytes:number};

export function candidateMedia(): Plugin {
  const directory = realpathSync(fileURLToPath(new URL('../../art/tianguang/runtime/',import.meta.url)));
  const manifestFile=fileURLToPath(new URL('../../art/tianguang/manifest.json',import.meta.url));
  const manifest = JSON.parse(readFileSync(manifestFile,'utf8')) as {files:RecordEntry[]};
  const media = new Map<string,Buffer>();
  for (const file of manifest.files) {
    const source = realpathSync(resolve(directory,file.path));
    if (!source.startsWith(directory+sep) || !contentTypes[extname(source)] || media.has('/tianguang/'+file.path)) throw Error('Invalid R2 media path');
    const bytes = readFileSync(source);
    if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw Error('Stale R2 asset digest: '+file.path);
    media.set('/tianguang/'+file.path,bytes);
  }
  return {
    name:'tianguang-candidate-media',
    configureServer(server) {
      server.watcher.add(manifestFile);
      server.watcher.on('change',path=>{if(resolve(path)===manifestFile) void server.restart();});
      server.middlewares.use((req,res,next)=>{
        const path=req.url?.split('?')[0] ?? '';
        if(!path.startsWith('/tianguang/')) return next();
        const file=media.get(path);
        if(!file || (req.method!=='GET' && req.method!=='HEAD')) {res.statusCode=404;res.end();return;}
        res.setHeader('content-type',contentTypes[extname(path)]!);
        res.setHeader('content-length',file.length);
        res.end(req.method==='HEAD'?undefined:file);
      });
    },
    generateBundle() {
      for(const [path,source] of media) this.emitFile({type:'asset',fileName:path.slice(1),source});
    },
  };
}
