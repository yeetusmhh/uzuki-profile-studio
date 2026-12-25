import { parseGIF, decompressFrames } from 'gifuct-js';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h; return c;
}
async function decodeGif(buffer) {
  const parsed = parseGIF(buffer);
  const w = parsed.lsd.width, h = parsed.lsd.height;
  const count = parsed.frames.filter(f => f.image).length;
  if (!w || !h || !count || w > 4096 || h > 4096 || count > 500 || w*h*count*4 > 268435456)
    throw new Error('This GIF is too large to preview. Try a smaller GIF.');
  const patches = decompressFrames(parsed, true);
  const surface = canvas(w,h), ctx = surface.getContext('2d');
  const patchCanvas = canvas(1,1), patchCtx = patchCanvas.getContext('2d');
  const frames = []; let total = 0;
  for (const frame of patches) {
    const d = frame.dims;
    const previous = frame.disposalType === 3 ? ctx.getImageData(0,0,w,h) : null;
    patchCanvas.width = d.width; patchCanvas.height = d.height;
    patchCtx.putImageData(new ImageData(frame.patch, d.width, d.height),0,0);
    ctx.drawImage(patchCanvas,d.left,d.top);
    const image = canvas(w,h); image.getContext('2d').drawImage(surface,0,0);
    total += Math.max(20, frame.delay || 100);
    frames.push({ image, end: total });
    if (frame.disposalType === 2) ctx.clearRect(d.left,d.top,d.width,d.height);
    if (previous) ctx.putImageData(previous,0,0);
  }
  return { frames, duration: total, width: w, height: h };
}
function frameAt(animation, ms) {
  if (!animation || !animation.frames.length) return null;
  const t = ((ms % animation.duration) + animation.duration) % animation.duration;
  let lo = 0, hi = animation.frames.length - 1;
  while (lo < hi) {
    const mid = (lo+hi) >> 1;
    if (t < animation.frames[mid].end) hi = mid; else lo = mid+1;
  }
  return animation.frames[lo].image;
}
const yieldUI = () => new Promise(resolve => setTimeout(resolve,0));
async function exportGif(render, w, h, duration, progress, cancelled) {
  const fps = 20, count = Math.max(1, Math.ceil(duration * fps / 1000));
  const sample = canvas(192,192), sc = sample.getContext('2d',{willReadFrequently:true});
  const samples = [];
  for (let n=0; n<Math.min(8,count); n++) {
    const i = Math.floor(n * count / Math.min(8,count));
    sc.clearRect(0,0,192,192); sc.drawImage(render(i*1000/fps),0,0,192,192);
    samples.push(sc.getImageData(0,0,192,192).data);
  }
  const all = new Uint8Array(samples.reduce((n,a)=>n+a.length,0));
  let offset=0; for (const a of samples) { all.set(a,offset); offset+=a.length; }
  const colors = quantize(all,255), palette = [[0,0,0],...colors];
  // Map RGB565 values to the shared palette once to keep long exports responsive.
  const lookup = new Uint8Array(65536);
  for (let n=0;n<65536;n++) {
    const r=((n>>11)&31)*255/31, g=((n>>5)&63)*255/63, b=(n&31)*255/31;
    let best=0, distance=Infinity;
    for (let j=0;j<colors.length;j++) {
      const c=colors[j], d=2*(r-c[0])**2+4*(g-c[1])**2+(b-c[2])**2;
      if (d<distance) { distance=d; best=j; }
    }
    lookup[n]=best+1;
  }
  const gif = GIFEncoder();
  for (let i=0; i<count; i++) {
    if (cancelled()) throw new Error('Export cancelled');
    const c=render(i*1000/fps), rgba=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
    const indices=new Uint8Array(w*h);
    for (let p=0; p<indices.length; p++) {
      const j=p*4;
      indices[p]=rgba[j+3]<128 ? 0 : lookup[((rgba[j]>>3)<<11)|((rgba[j+1]>>2)<<5)|(rgba[j+2]>>3)];
    }
    gif.writeFrame(indices,w,h,{palette,transparent:true,transparentIndex:0,delay:50,repeat:0,dispose:2});
    progress((i+1)/count);
    if (i%3===0) await yieldUI();
  }
  gif.finish(); return new Blob([gif.bytes()],{type:'image/gif'});
}
async function recordMp4(render, w, h, duration, progress, cancelled) {
  const mime=['video/mp4;codecs=avc1.42001f','video/mp4;codecs=avc1','video/mp4']
    .find(t=>typeof MediaRecorder!=='undefined' && MediaRecorder.isTypeSupported(t));
  if (!mime || !HTMLCanvasElement.prototype.captureStream)
    throw new Error('MP4 encoding is unavailable on this computer. Update WebView2 or export GIF or PNG.');
  const output=canvas(w+(w%2),h+(h%2)), ctx=output.getContext('2d');
  const stream=output.captureStream(30), chunks=[];
  const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.min(40000000,Math.max(5000000,w*h*6.6))});
  const finished=new Promise((resolve,reject)=>{
    recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
    recorder.onerror=e=>reject(e.error || new Error('MP4 recording failed'));
    recorder.onstop=()=>resolve(new Blob(chunks,{type:'video/mp4'}));
  });
  try {
    recorder.start();
    const start=performance.now();
    while (true) {
      if (cancelled()) throw new Error('Export cancelled');
      const elapsed=Math.min(duration,performance.now()-start);
      ctx.fillStyle='#141419'; ctx.fillRect(0,0,output.width,output.height);
      ctx.drawImage(render(elapsed),0,0); progress(elapsed/duration);
      if (elapsed>=duration) break;
      await new Promise(resolve=>setTimeout(resolve,33));
    }
    recorder.stop(); return await finished;
  } finally {
    if (recorder.state==='recording') recorder.stop();
    stream.getTracks().forEach(t=>t.stop());
  }
}
async function exportMp4(render, w, h, duration, progress, cancelled) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined')
    return recordMp4(render,w,h,duration,progress,cancelled);
  const fps=30, width=w+(w%2), height=h+(h%2);
  const bitrate=Math.min(40000000,Math.max(5000000,Math.round(width*height*fps*.22)));
  let config;
  for (const codec of ['avc1.640034','avc1.640033','avc1.4d0032','avc1.420034','avc1.42001f']) {
    const candidate={codec,width,height,bitrate,framerate:fps,latencyMode:'quality',avc:{format:'avc'}};
    try { if ((await VideoEncoder.isConfigSupported(candidate)).supported) { config=candidate; break; } } catch (_) {}
  }
  if (!config) return recordMp4(render,w,h,duration,progress,cancelled);
  const target=new ArrayBufferTarget();
  const muxer=new Muxer({target,video:{codec:'avc',width,height,frameRate:fps},fastStart:'in-memory'});
  let error=null;
  const encoder=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:e=>{error=e;}});
  const flattened=canvas(width,height), ctx=flattened.getContext('2d');
  const count=Math.max(1,Math.ceil(duration*fps/1000));
  try {
    encoder.configure(config);
    for (let i=0;i<count;i++) {
      if (cancelled()) throw new Error('Export cancelled');
      if (error) throw error;
      const c=render(i*1000/fps);
      ctx.fillStyle='#141419'; ctx.fillRect(0,0,width,height); ctx.drawImage(c,0,0);
      const timestamp=Math.round(i*1000000/fps), next=Math.round((i+1)*1000000/fps);
      const frame=new VideoFrame(flattened,{timestamp,duration:next-timestamp});
      encoder.encode(frame,{keyFrame:i%60===0}); frame.close();
      if (encoder.encodeQueueSize>8) await encoder.flush();
      progress((i+1)/count);
      if (i%3===0) await yieldUI();
    }
    await encoder.flush(); if (error) throw error;
    muxer.finalize();
    return new Blob([target.buffer],{type:'video/mp4'});
  } finally { if (encoder.state !== 'closed') encoder.close(); }
}
window.StudioCodecs={decodeGif,frameAt,exportGif,exportMp4};
