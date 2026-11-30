import { execFileSync } from 'node:child_process';

export async function dedicatedBytes(browser) {
  if(process.platform!=='win32') return null;
  const cdp=await browser.newBrowserCDPSession();
  try {
    const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
    const gpu=processInfo.find(row=>row.type==='GPU');
    if(!gpu||!Number.isSafeInteger(gpu.id)) return null;
    const command="(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Where-Object Name -like 'pid_"+gpu.id+"_*' | Measure-Object DedicatedUsage -Sum).Sum";
    const value=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8',windowsHide:true}).trim();
    return value ? Number(value) : null;
  } finally {await cdp.detach();}
}

export async function profile(page,browser,frames,tier,blankBytes) {
  const measurements=await page.evaluate(async ({frames,tier})=>{
    const canvas=document.querySelector('#plate');
    const gl=tier==='T1' ? canvas.getContext('webgl2') : null;
    const context=tier==='T2' ? canvas.getContext('webgpu') : null;
    const device=context?.getConfiguration()?.device;
    if(!gl&&!device) throw Error('Unable to synchronize the graphics device.');
    const durations=[];
    for(let i=0;i<65;i++){
      const t=performance.now();
      await window.stage.update(frames[i%frames.length]);
      if(gl) gl.finish(); else await device.queue.onSubmittedWorkDone();
      if(i>=5) durations.push(performance.now()-t);
    }
    durations.sort((a,b)=>a-b);
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return {medianMs:durations[30],p95Ms:durations[56],maxMs:durations.at(-1),samples:durations.length,
      backing:[canvas.width,canvas.height],adapter:gl?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):device.adapterInfo?.vendor};
  },{frames,tier});
  return {...measurements,browserGpuProcessDedicatedBytes:{blank:blankBytes,loaded:await dedicatedBytes(browser)}};
}
