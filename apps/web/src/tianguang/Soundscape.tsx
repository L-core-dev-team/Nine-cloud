import type { SceneSpec } from '@jiuxiao/scene';
type Weather = SceneSpec['light']['weather'];
import { useEffect, useRef, useState } from 'react';

type PlaceAudio = { river: number; wind: number; reeds: number; pan: number; description: string };
const field: Record<string, PlaceAudio> = {
  loc_luhuadu: { river: .82, wind: .27, reeds: .4, pan: -.55, description: '近水，岸边有风' },
  loc_wangqitai: { river: .25, wind: .73, reeds: .17, pan: .32, description: '风过高台，水声在远处' },
  loc_zheguiping: { river: .1, wind: .45, reeds: .55, pan: -.25, description: '风吹草叶' },
};

async function startSceneAudio(ctx: AudioContext, signal: AbortSignal) {
  const load = async (name: string) => {
    const response = await fetch('/tianguang/sound/' + name + '.mp3', { signal });
    if (!response.ok) throw new Error('SOUND_LOAD_FAILED');
    return ctx.decodeAudioData(await response.arrayBuffer());
  };
  const [river, wind, leaves] = await Promise.all(['river','wind','leaves'].map(load));
  signal.throwIfAborted();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const distance = ctx.createBiquadFilter();
  distance.type = 'lowpass';
  distance.connect(master);
  const bank = ctx.createStereoPanner();
  bank.connect(distance);
  function bed(buffer: AudioBuffer, destination: AudioNode) {
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    level.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    source.connect(level).connect(destination);
    source.start();
    return level;
  }
  const waterLevel = bed(river!, bank);
  const windLevel = bed(wind!, distance);
  let rustle = 0;
  let timer: ReturnType<typeof setTimeout>;
  let motif: number[] = [], phrase = 0, nextNote = 0;
  let rainBed: GainNode | null = null;
  function stir() {
    if (signal.aborted) return;
    if (ctx.state === 'running' && rustle > 0) {
      const sound = ctx.createBufferSource();
      const gain = ctx.createGain();
      const position = ctx.createStereoPanner();
      position.pan.value = Math.random() * 1.1 - .55;
      sound.buffer = leaves!;
      sound.playbackRate.value = .8 + Math.random() * .38;
      gain.gain.value = rustle;
      sound.connect(gain).connect(position).connect(distance);
      sound.onended = () => { sound.disconnect(); gain.disconnect(); position.disconnect(); };
      sound.start();
    }
    if(ctx.state==='running' && motif.length && ctx.currentTime>=nextNote) {
      cue(.2, motif[phrase++ % motif.length]!, .028, 2.8);
      nextNote=ctx.currentTime+12+phrase%3*4;
    }
    timer = setTimeout(stir, 4500 + Math.random() * 7800);
  }
  stir();
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  function cue(horizontal:number, frequency=196, strength=.068, decay=.63) {
    // A stopped string marks the instant a written word reaches a known object.
    const t=ctx.currentTime, note=ctx.createOscillator(), level=ctx.createGain(), pan=ctx.createStereoPanner();
    note.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(6),new Float32Array([0,1,.32,.14,.07,.03])));
    note.frequency.value=frequency;
    level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(strength,t+.012);
    level.gain.exponentialRampToValueAtTime(.0001,t+decay);
    pan.pan.value=Math.max(-1,Math.min(1,horizontal));
    note.connect(level).connect(pan).connect(master);
    note.onended=()=>{note.disconnect();level.disconnect();pan.disconnect();};
    note.start(t);note.stop(t+decay+.03);
  }
  function mix(place: PlaceAudio | undefined, minute: number, volume: number, listening:boolean, weather:Weather, body:boolean, music:boolean) {
    const time = ctx.currentTime;
    const hour = ((minute % 1440) + 1440) % 1440 / 60;
    const dusk = hour >= 17 || hour < 5;
    if(weather && !rainBed) {
      const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const samples=buffer.getChannelData(0);
      let seed=313, previous=0;
      for(let i=0;i<samples.length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const white=seed/2147483648-1;
        samples[i]=(white-previous)*.45;previous=white;
      }
      rainBed=bed(buffer,distance);
    }
    rainBed?.gain.setTargetAtTime((weather?.rain??0)*.23,time,.9);
    motif=weather && music && !listening ? (body?[146.83,220,196]:dusk?[196,146.83,164.81]:[220,246.94,196,293.66]) : [];
    waterLevel.gain.setTargetAtTime((place?.river ?? 0)*(1+(weather?.ripple??0)*.22), time, .55);
    windLevel.gain.setTargetAtTime((place?.wind ?? 0) * (dusk ? .65 : 1)*(weather ? .45+weather.wind : 1), time, .8);
    bank.pan.setTargetAtTime(place?.pan ?? 0, time, .45);
    distance.frequency.setTargetAtTime(dusk ? 1700 : 5600, time, .65);
    rustle = (place?.reeds ?? 0) * (dusk ? .45 : 1);
    master.gain.setTargetAtTime(volume / 100 * (listening ? .68 : 1), time, .2);
  }
  return {mix,cue};
}

export function Soundscape({placeId,gameMinute,listening=false,landing,pan=0,weather=null,body=false}:{
  placeId:string;gameMinute:number;listening?:boolean;landing?:string|undefined;pan?:number;weather?:Weather;body?:boolean;
}) {
  const [status, setStatus] = useState<'off'|'loading'|'on'|'failed'>('off');
  const [music,setMusic]=useState(true);
  const [volume, setVolume] = useState(54);
  const audio = useRef<{ ctx: AudioContext; controller: AbortController } | null>(null);
  const apply = useRef<Awaited<ReturnType<typeof startSceneAudio>> | null>(null);
  const scene = field[placeId];
  function stop() {
    const session = audio.current;
    audio.current = null;
    apply.current = null;
    session?.controller.abort();
    if (session) void session.ctx.close().catch(() => {});
  }
  useEffect(() => {
    const stopForShell = () => { stop(); setStatus('off'); };
    const hide = () => { if (document.hidden) stopForShell(); };
    window.addEventListener('jx:shell-audio-start', stopForShell);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('jx:shell-audio-start', stopForShell);
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, []);
  useEffect(() => { apply.current?.mix(scene,gameMinute,volume,listening,weather,body,music); }, [scene,gameMinute,volume,status,listening,weather,body,music]);
  const lastLanding=useRef<string|undefined>(undefined);
  useEffect(()=>{if(landing && landing!==lastLanding.current) apply.current?.cue(pan);lastLanding.current=landing;},[landing,pan]);
  async function toggle() {
    if (audio.current) { stop(); setStatus('off'); return; }
    try {
      window.dispatchEvent(new Event('jx:scene-audio-start'));
      const ctx = new AudioContext();
      const controller = new AbortController();
      audio.current = { ctx, controller };
      setStatus('loading');
      try {
        await ctx.resume();
        const update = await startSceneAudio(ctx, controller.signal);
        if (controller.signal.aborted) return;
        apply.current = update;
        setStatus('on');
      } catch (error) { if (!controller.signal.aborted) throw error; }
    } catch { stop(); setStatus('failed'); }
  }
  return <div className="tg-sound" data-sound-status={status}>
    <button type="button" aria-pressed={status === 'on'} onClick={() => void toggle()} disabled={!scene}>
      {status === 'on' ? '收声' : status === 'loading' ? '取消载入' : '听山水'}
    </button>
    {status === 'on' && <label>环境音量 <input aria-label="天光环境音量" type="range" min="0" max="100" value={volume} onChange={e => setVolume(Number(e.target.value))}/></label>}
    {weather && status==="on" && <label><input type="checkbox" checked={music} onChange={e=>setMusic(e.target.checked)}/>疏弦</label>}
    <span role="status">{status === 'on' ? scene?.description : status === 'failed' ? '环境声音暂时不可用' : ''}</span>
  </div>;
}
