// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {SaveEnvelope} from '@jiuxiao/contracts';
import {CloudHttpError} from '../cloud-sync';
import {OmegaReading} from './OmegaReading';

const scope={saveId:'game-'+'1'.repeat(64),branchId:'root',deletionEpoch:0,
  ruleVersion:'omega-ferry-dev-v1',canonVersion:'omega-test-canon',
  canonArtifactHash:'sha256:'+'a'.repeat(64),visibilityPolicyVersion:'omega-test-view'};
// This component consumes identity/revision only. Rule settlement is tested in PostgreSQL separately.
const save:SaveEnvelope={schemaVersion:3,saveId:scope.saveId,branchId:'root',canonVersion:scope.canonVersion,
  canonArtifactHash:scope.canonArtifactHash,ruleVersion:scope.ruleVersion,revision:1,parentBranchId:null,
  forkRevision:0,createdPolicyVersion:'test-memory',sourceMigrationId:null,memoryPolicyVersion:'test-memory',memoryMode:'continue',
  memoryPolicy:{mode:'continue',policyVersion:'test-memory',schemaVersion:1,clockBasis:'game-minute+npc-grant-sequence-v1',
    policyArtifactHash:scope.canonArtifactHash,cueDictionaryHash:scope.canonArtifactHash,normalizerVersion:'test',
    retrievalVersion:'test',visibilityPolicyVersion:scope.visibilityPolicyVersion,visibilityPolicyHash:scope.canonArtifactHash,createdAtRevision:0},
  state:{playerId:'test-player',locationId:'loc_luhuadu',elapsedMinutes:0,facts:{gameMinute:300}}};
function page(text='已发布的原正文。') {
  return {revision:1,scope:{...scope},story:{nextBefore:null,items:[{exposed:true,readCodepoints:0,
    text,feedback:['岑九的答复。'],presentation:{scope:{...scope},worldRevision:1,turnId:'turn-1',
      receiptDigest:'sha256:'+'b'.repeat(64),taskId:'task-1',status:'published',generationMode:'fixture',
      policyVersion:'omega-test',presentationRevision:2,
      publication:{publicationId:'publication-1',contentHash:'sha256:'+'c'.repeat(64),bodyProtocol:'plain-text-v2'}}}]}};
}
describe('Omega reading recovery and scope fences',()=>{
  let root:Root,container:HTMLDivElement;
  beforeEach(()=>{
    vi.useFakeTimers();vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    container=document.createElement('div');document.body.append(container);root=createRoot(container);
  });
  afterEach(async()=>{await act(async()=>root.unmount());container.remove();vi.useRealTimers();vi.unstubAllGlobals();});
  const advance=async(ms:number)=>act(async()=>{await vi.advanceTimersByTimeAsync(ms);});
  async function render(read:(path:string)=>Promise<Record<string,unknown>>,nextSave=save) {
    await act(async()=>{root.render(<OmegaReading save={nextSave} read={read}/>);});
  }
  it.each([new CloudHttpError(503),new TypeError('Failed to fetch'),new DOMException('Timed out','TimeoutError')])(
    'preserves published prose and resumes polling after a transient failure: %s',async failure=>{
      const newer=page('后来送达的原正文。');newer.story.items[0]!.presentation.presentationRevision=3;
      newer.story.items[0]!.presentation.publication.publicationId='publication-2';
      const read=vi.fn().mockResolvedValueOnce(page()).mockRejectedValueOnce(failure).mockResolvedValue(newer);
      await render(read);expect(container.textContent).toContain('已发布的原正文。');
      await advance(5000);expect(container.textContent).toContain('已发布的原正文。');
      await advance(1000);expect(read).toHaveBeenCalledTimes(3);
      expect(container.textContent).toContain('后来送达的原正文。');
    });
  it('recovers the first load and caps exponential retries without another world action',async()=>{
    const read=vi.fn().mockRejectedValue(new CloudHttpError(503));await render(read);
    for(const delay of [1000,2000,4000,8000,15000,15000])await advance(delay);
    expect(read).toHaveBeenCalledTimes(7);
    expect(read.mock.calls.every(([path])=>path==='/api/games/'+scope.saveId+'/experience')).toBe(true);
    read.mockResolvedValue(page());await advance(15000);
    expect(container.textContent).toContain('已发布的原正文。');
  });
  it.each([new CloudHttpError(401),new CloudHttpError(403),new CloudHttpError(404),new Error('GAME_SESSION_CHANGED')])(
    'clears prose and stops retries after authorization or session failure: %s',async failure=>{
      const read=vi.fn().mockResolvedValueOnce(page()).mockRejectedValue(failure);
      await render(read);await advance(5000);
      expect(container.textContent).not.toContain('已发布的原正文。');
      await advance(60000);expect(read).toHaveBeenCalledTimes(2);
    });
  it('clears mismatched responses and does not display old Canon content while a new scope loads',async()=>{
    const read=vi.fn().mockResolvedValueOnce(page()).mockImplementation(()=>new Promise(()=>{}));
    await render(read);expect(container.textContent).toContain('已发布的原正文。');
    await render(read,{...save,canonArtifactHash:'sha256:'+'d'.repeat(64)} as SaveEnvelope);
    expect(container.textContent).not.toContain('已发布的原正文。');
  });
  it('a higher revoked presentation removes prose and a late older publication cannot restore it',async()=>{
    const revoked:Record<string,unknown>=page();
    const row=(revoked.story as ReturnType<typeof page>['story']).items[0]!;
    Object.assign(row,{text:null});Object.assign(row.presentation,{status:'revoked',publication:null,presentationRevision:3});
    const read=vi.fn().mockResolvedValueOnce(page()).mockResolvedValueOnce(revoked).mockResolvedValue(page());
    await render(read);await advance(5000);expect(container.textContent).not.toContain('已发布的原正文。');
    await advance(5000);expect(container.textContent).not.toContain('已发布的原正文。');
  });
  it('an old in-flight response cannot overwrite the newly selected save',async()=>{
    let finish!:(value:Record<string,unknown>)=>void;
    const next=page('另一份存档的正文。');const nextId='game-'+'2'.repeat(64);
    next.scope.saveId=nextId;next.story.items[0]!.presentation.scope.saveId=nextId;
    const read=vi.fn().mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockResolvedValue(next);
    await render(read);await render(read,{...save,saveId:nextId});
    await act(async()=>finish(page()));
    expect(container.textContent).toContain('另一份存档的正文。');
    expect(container.textContent).not.toContain('已发布的原正文。');
  });
});
