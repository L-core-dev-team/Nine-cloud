import { describe,it,expect } from 'vitest';
import { valleyWeatherAt } from './weather.js';
import { retellAtMeeting, type Knowledge, type Listener } from './rumor.js';

describe('valley seasons and social rehearsal',()=>{
  it('keeps the air continuous at two-hour knots, day and front boundaries',()=>{
    for(const place of ['loc_luhuadu','loc_wangqitai','loc_zheguiping'] as const){
      for(let slot=1;slot<365*12;slot+=13) {
        const minute=slot*120, at=valleyWeatherAt(minute,place,3), before=valleyWeatherAt(minute-1,place,3);
        for(const key of Object.keys(at) as (keyof typeof at)[]){
          if(!Number.isFinite(at[key]) || Math.abs(at[key]-before[key])>.002)throw Error(place+' '+minute+' '+key);
        }
        if(place==='loc_zheguiping' && at.ripple!==0)throw Error('Water on dry ground');
      }
    }
    expect(valleyWeatherAt(480,'loc_luhuadu',3)).toEqual(valleyWeatherAt(480,'loc_luhuadu',3));
  });
  it('carries a second-hand report only through a second actual meeting',()=>{
    const fact='rockslide', first:Knowledge={fact,sourceEvent:'origin',learnedAt:300,via:'witnessed',confidence:1,belief:'supported'};
    const witness:Listener={id:'witness',place:'bank',canKnow:[fact],cannotKnow:[],memories:[first]};
    const courier:Listener={...witness,id:'courier',memories:[]};
    const walker:Listener={...courier,id:'walker',place:'hill'};
    let delivered=false;
    for(let seed=0;seed<128&&!delivered;seed++){
      const report=retellAtMeeting(String(seed),330,witness,courier,fact);
      if(!report)continue;
      const informed={...courier,memories:[report]};
      expect(retellAtMeeting(String(seed),510,informed,walker,fact)).toBeNull();
      const second=retellAtMeeting(String(seed),510,{...informed,place:'hill'},walker,fact);
      if(!second)continue;
      expect(second).toMatchObject({from:courier.id,sourceEvent:first.sourceEvent,via:'told',belief:'uncertain'});
      expect(second.confidence).toBeCloseTo(.64); delivered=true;
    }
    expect(delivered).toBe(true);
  });
  it('replays 10000 seeded meetings with source, confidence and denial boundaries',()=>{
    const memory:Knowledge={fact:'ferry-arrival',sourceEvent:'arrival-1',via:'witnessed',belief:'supported',confidence:1,learnedAt:300};
    const a:Listener={id:'fixture-a',place:'bank',canKnow:[memory.fact],cannotKnow:[],memories:[memory]};
    const b:Listener={...a,id:'fixture-b',memories:[]};
    let passed=0;
    for(let i=0;i<10000;i++){
      const seed=String(i),time=315+i;
      const first=retellAtMeeting(seed,time,a,b,memory.fact),again=retellAtMeeting(seed,time,a,b,memory.fact);
      if(JSON.stringify(first)!==JSON.stringify(again))throw Error('Replay drift');
      if(retellAtMeeting(seed,time,a,{...b,cannotKnow:[memory.fact]},memory.fact))throw Error('Forbidden fact');
      if(retellAtMeeting(seed,time,a,b,'private-name'))throw Error('Unwitnessed fact');
      if(!first)continue;passed++;
      if(first.sourceEvent!==memory.sourceEvent||first.via!=='told'||first.confidence!==.8||first.belief!=='uncertain')throw Error('Lost provenance');
      if(retellAtMeeting(seed,time,a,{...b,memories:[first]},memory.fact))throw Error('Repeated rumor');
    }
    expect(passed).toBeGreaterThan(0);expect(passed).toBeLessThan(10000);
    expect(retellAtMeeting('seed',299,a,b,memory.fact)).toBeNull();
    expect(retellAtMeeting('seed',400,a,{...b,place:'hill'},memory.fact)).toBeNull();
  });
});
