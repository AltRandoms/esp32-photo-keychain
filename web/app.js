window.onerror=function(m,s,l){toast('Page error: '+m+' (line '+l+')','err');};
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const W=240;
function mk(){const c=document.createElement('canvas');c.width=c.height=W;return c;}
const cv=$('#cv'),ctx=cv.getContext('2d');
const baseC=mk(),bctx=baseC.getContext('2d',{willReadFrequently:true});
const adjC=mk(),actx=adjC.getContext('2d');
const drawC=mk(),dctx=drawC.getContext('2d',{willReadFrequently:true});
const LOGO=['#74ACC3','#1B71B9','#F26A35','#D3401F'];
const PRESETS=[...LOGO,'#FFFFFF','#000000','#A0A0A0','#6B7B87','#D65A4A','#C8465F','#8A3BA3','#5E3FA8','#4651A8','#5B93E3','#6DB6D0','#4E8D80',
 '#73A86A','#A1C46D','#D5DE72','#F7EA7B','#EEC45E','#E6A04E','#DF6E45','#735647'];
const QUICK=['#FFFFFF','#000000',...LOGO,'#F7EA7B','#4CAF7A'];
const ICON={x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',back:'<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------------- state ---------------- */
let S={base:null,bg:'#000000',xf:{rot:0,fh:false,fv:false,zoom:1,ox:0,oy:0},adj:{br:0,ct:0,sh:0,hl:0,sa:0,wa:0},texts:[]};
let tool=null,view=null,prevView=null,sel=-1,comparing=false,pickMode=false;
let brush={mode:'brush',color:'#FFFFFF',size:6};
let recent=[];

/* ---------------- rendering ---------------- */
function renderBase(){
  if(!S.base)return;
  if(S.base.type==='blank'){bctx.fillStyle=S.bg;bctx.fillRect(0,0,W,W);}
  else{
    const img=S.base.img,x=S.xf;
    bctx.fillStyle='#000';bctx.fillRect(0,0,W,W);
    const w=x.rot%2?img.height:img.width,h=x.rot%2?img.width:img.height;
    const s=Math.max(W/w,W/h)*x.zoom;
    bctx.save();bctx.imageSmoothingEnabled=true;bctx.imageSmoothingQuality='high';
    bctx.translate(W/2+x.ox,W/2+x.oy);bctx.scale(x.fh?-1:1,x.fv?-1:1);bctx.rotate(x.rot*Math.PI/2);bctx.scale(s,s);
    bctx.drawImage(img,-img.width/2,-img.height/2);bctx.restore();
  }
  applyAdjust();
}
function applyAdjust(){
  const a=S.adj,id=bctx.getImageData(0,0,W,W),d=id.data;
  if(a.br||a.ct||a.sh||a.hl||a.sa||a.wa){
    const br=a.br/100*90,cf=a.ct>=0?1+a.ct/100*1.2:1+a.ct/100*0.8,sh=a.sh/100*90,hl=a.hl/100*90,sa=1+a.sa/100,wa=a.wa/100*35;
    for(let i=0;i<d.length;i+=4){
      let r=d[i],g=d[i+1],b=d[i+2];
      const L=(0.299*r+0.587*g+0.114*b)/255,add=br+sh*(1-L)*(1-L)+hl*L*L;
      r=(r+add-128)*cf+128;g=(g+add-128)*cf+128;b=(b+add-128)*cf+128;
      const y=0.299*r+0.587*g+0.114*b;
      r=y+(r-y)*sa+wa;g=y+(g-y)*sa;b=y+(b-y)*sa-wa;
      d[i]=r;d[i+1]=g;d[i+2]=b; // Uint8ClampedArray clamps
    }
  }
  actx.putImageData(id,0,0);
}
const FONTS={bold:'-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
 round:'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold","Varela Round",Nunito,system-ui,sans-serif',
 serif:'ui-serif,Georgia,"Times New Roman","Noto Serif",serif',
 mono:'ui-monospace,"SF Mono",Menlo,"Courier New","Roboto Mono",monospace'};
function lum(hex){const[r,g,b]=hexRgb(hex);return(0.299*r+0.587*g+0.114*b)/255;}
function drawTexts(c,showSel){
  S.texts.forEach((t,i)=>{
    c.font='700 '+t.size+'px '+(FONTS[t.font]||FONTS.bold);
    c.textAlign='center';c.textBaseline='middle';
    const w=c.measureText(t.text||' ').width,h=t.size*1.1;
    t._b={x:t.x-w/2-6,y:t.y-h/2-6,w:w+12,h:h+12};
    if(t.outline){c.lineWidth=Math.max(2,t.size/7);c.lineJoin='round';c.strokeStyle=lum(t.color)>0.5?'#000':'#fff';c.strokeText(t.text,t.x,t.y);}
    c.fillStyle=t.color;c.fillText(t.text,t.x,t.y);
    if(showSel&&i===sel){
      const zs=(typeof vz!=='undefined'&&vz.s)||1;
      c.save();c.lineWidth=2/zs;c.strokeStyle='rgba(0,0,0,.7)';c.strokeRect(t._b.x,t._b.y,t._b.w,t._b.h);
      c.lineWidth=1/zs;c.strokeStyle='#fff';c.setLineDash([4/zs,3/zs]);c.strokeRect(t._b.x,t._b.y,t._b.w,t._b.h);c.setLineDash([]);
      const hr=Math.max(3,6/zs);t._h={x:t._b.x+t._b.w,y:t._b.y+t._b.h};
      c.beginPath();c.arc(t._h.x,t._h.y,hr,0,Math.PI*2);c.fillStyle='#fff';c.fill();c.lineWidth=2/zs;c.strokeStyle='#1B71B9';c.stroke();c.restore();
    }
  });
}
function compose(c){c.drawImage(adjC,0,0);c.drawImage(drawC,0,0);drawTexts(c,false);}
function render(){
  ctx.clearRect(0,0,W,W);
  if(!S.base){ctx.fillStyle='#000';ctx.fillRect(0,0,W,W);return;}
  if(comparing){ctx.drawImage(baseC,0,0);return;}
  ctx.drawImage(adjC,0,0);ctx.drawImage(drawC,0,0);drawTexts(ctx,tool==='text');
  if(typeof vz!=='undefined'&&vz.s>1.01)drawMini();
}
function updateUI(){
  $('#undo').disabled=hi<=0;$('#redo').disabled=hi>=hist.length-1;
  $('#send').disabled=$('#dl').disabled=!S.base;
  $('#send').classList.toggle('dirty',!!S.base&&hist[hi]!==sentSnap);
  $('#empty').classList.toggle('hide',!!S.base);$('#blankLink').classList.toggle('hide',!!S.base);
}

/* ---------------- history ---------------- */
let hist=[],hi=-1,openIdx=-1,sentSnap=null;
function snap(){return{base:S.base,bg:S.bg,xf:{...S.xf},adj:{...S.adj},texts:S.texts.map(t=>({...t})),draw:dctx.getImageData(0,0,W,W)};}
function commit(){hist=hist.slice(0,hi+1);hist.push(snap());if(hist.length>30){hist.shift();openIdx--;}hi=hist.length-1;updateUI();}
function restore(s){
  S.base=s.base;S.bg=s.bg;S.xf={...s.xf};S.adj={...s.adj};S.texts=s.texts.map(t=>({...t}));
  dctx.putImageData(s.draw,0,0);if(sel>=S.texts.length)sel=-1;
  renderBase();render();syncPanels();updateUI();
}
const sig=o=>JSON.stringify([o.base&&o.base.type,o.bg,o.xf,o.adj,o.texts.map(t=>[t.text,t.x,t.y,t.size,t.color,t.outline,t.font])]);
function commitIfChanged(){if(hist[hi]&&sig(hist[hi])===sig(S))return;commit();}
$('#undo').onclick=()=>{if(hi>0){hi--;restore(hist[hi]);}};
$('#redo').onclick=()=>{if(hi<hist.length-1){hi++;restore(hist[hi]);}};

/* ---------------- new photo / blank ---------------- */
function resetEdits(){S.xf={rot:0,fh:false,fv:false,zoom:1,ox:0,oy:0};S.adj={br:0,ct:0,sh:0,hl:0,sa:0,wa:0};S.texts=[];sel=-1;dctx.clearRect(0,0,W,W);}
function setPhoto(img){
  resetView();
  const m=Math.max(img.width,img.height),k=m>1200?1200/m:1;
  const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  resetEdits();S.base={type:'photo',img:c};renderBase();render();commit();
  if(tool==='new')closeSheet();
}
function setBlank(color){resetView();resetEdits();S.base={type:'blank'};S.bg=color;renderBase();render();commit();if(tool==='new')closeSheet();}
$('#file').onchange=e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  const i=new Image();
  i.onload=()=>{setPhoto(i);URL.revokeObjectURL(i.src);};
  i.onerror=()=>toast('Could not open that image','err');
  i.src=URL.createObjectURL(f);
};
$('#blankLink').onclick=()=>openTool('new');
const blankSw=$('#blankSw');
['#000000','#FFFFFF',...LOGO,'#F7EA7B'].forEach(c=>{const b=document.createElement('button');b.style.background=c;b.onclick=()=>setBlank(c);blankSw.appendChild(b);});
{const b=document.createElement('button');b.innerHTML='+';b.style.cssText='border:1.5px dashed #666;color:#aaa;font-size:20px';
 b.onclick=()=>openColor('#74ACC3',null,(c)=>setBlank(c));blankSw.appendChild(b);}

/* ---------------- sheet ---------------- */
const sheet=$('#sheet'),shTop=$('.sh-top'),stage=$('#stage'),wrap=$('#wrap');
const TITLES={settings:'Keychain settings',new:'New',crop:'Crop & Rotate',adjust:'Adjust',draw:'Draw',text:'Text',color:'Color'};
let sheetH=0;
function layout(){
  const top=58,bottom=tool?sheetH:$('#toolbar').offsetHeight;
  const avail=innerHeight-top-bottom;
  stage.style.height=avail+'px';
  const size=Math.max(110,Math.min(innerWidth-32,avail-24,460));
  wrap.style.width=wrap.style.height=size+'px';
}
function snaps(){
  const vh=innerHeight,peek=shTop.offsetHeight+6,nat=shTop.offsetHeight+$('#shBody').scrollHeight;
  const open=Math.max(peek,Math.min(nat,vh*0.5)),full=Math.max(peek,Math.min(nat,vh*0.88));
  return[...new Set([peek,open,full].map(Math.round))].sort((a,b)=>a-b);
}
function setSheet(h){sheetH=h;sheet.style.height=h+'px';layout();}
function sheetTo(w){const s=snaps();setSheet(w==='peek'?s[0]:w==='full'?s[s.length-1]:(s.length>2?s[1]:s[s.length-1]));}
function showView(v){
  view=v;$$('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+v));
  $('#shTitle').textContent=TITLES[v];
  $('#shLeft').innerHTML=v==='color'?ICON.back:ICON.x;
  $('#shRight').style.visibility=(v==='new'||v==='color'||v==='settings')?'hidden':'visible';
  syncPanels();
}
function openTool(t){
  if(t!=='new'&&t!=='settings'&&!S.base)t='new';
  if(t==='crop'&&S.base&&S.base.type==='blank'){toast('Crop & Rotate works on photos');return;}
  tool=t;openIdx=hi;$('#toolbar').classList.add('hide');showView(t);
  if(t==='crop')resetView();
  requestAnimationFrame(()=>sheetTo('open'));render();
  if(t==='settings')loadSettings();
  if(t==='new')fetchKc();
}
function closeSheet(){
  if(document.activeElement)document.activeElement.blur();
  tool=null;view=null;pickMode=false;sel=-1;$('#toolbar').classList.remove('hide');setSheet(0);render();
}
$$('#toolbar .tb').forEach(b=>b.onclick=()=>openTool(b.dataset.tool));
$('#shLeft').onclick=()=>{
  if(view==='color'){closeColor();return;}
  if(openIdx>=0&&hi>openIdx){hi=openIdx;hist=hist.slice(0,hi+1);restore(hist[hi]);}   // cancel = undo this tool's changes
  closeSheet();
};
$('#shRight').onclick=()=>{if(document.activeElement)document.activeElement.blur();closeSheet();};

let drg=null;
shTop.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drg={y:e.clientY,h:sheetH,m:false};shTop.setPointerCapture(e.pointerId);});
shTop.addEventListener('pointermove',e=>{
  if(!drg)return;const dy=e.clientY-drg.y;
  if(!drg.m&&Math.abs(dy)>5){drg.m=true;document.body.classList.add('dragging');}
  if(!drg.m)return;const s=snaps();setSheet(clamp(drg.h-dy,s[0],s[s.length-1]));
});
function dragEnd(){
  if(!drg)return;document.body.classList.remove('dragging');const s=snaps();
  if(!drg.m){const i=s.findIndex(v=>Math.abs(v-sheetH)<4);setSheet(s[(i+1)%s.length]);}       // tap handle: cycle sizes
  else{let best=s[0];for(const v of s)if(Math.abs(v-sheetH)<Math.abs(best-sheetH))best=v;setSheet(best);}
  drg=null;
}
shTop.addEventListener('pointerup',dragEnd);shTop.addEventListener('pointercancel',dragEnd);
addEventListener('resize',()=>{if(tool){const s=snaps();let best=s[0];for(const v of s)if(Math.abs(v-sheetH)<Math.abs(best-sheetH))best=v;setSheet(best);}else layout();});
if(window.visualViewport)visualViewport.addEventListener('resize',()=>{
  const kb=innerHeight-visualViewport.height-visualViewport.offsetTop;sheet.style.bottom=Math.max(0,kb)+'px';});

/* ---------------- canvas gestures ---------------- */
const ptrs=new Map();let gest=null,holdT=null,blockUntilUp=false;
const vz={s:1,x:0,y:0};
function applyView(){
  cv.style.transform=(vz.s<=1.001)?'':'translate('+(vz.x*100)+'%,'+(vz.y*100)+'%) scale('+vz.s+')';
  const on=vz.s>1.01;$('#mini').classList.toggle('hide',!on);
  if(on){const r=$('#miniR').style,f=100/vz.s;r.width=r.height=f+'%';r.left=(-vz.x/vz.s*100)+'%';r.top=(-vz.y/vz.s*100)+'%';
    $('#miniZ').textContent=(Math.round(vz.s*10)/10)+'\u00d7';drawMini();}
}
function clampView(){vz.s=clamp(vz.s,1,6);vz.x=clamp(vz.x,1-vz.s,0);vz.y=clamp(vz.y,1-vz.s,0);}
function resetView(){vz.s=1;vz.x=vz.y=0;applyView();}
$('#mini').onclick=resetView;
function drawMini(){const m=$('#miniC').getContext('2d');m.imageSmoothingEnabled=true;m.drawImage(cv,0,0,62,62);}
function cpos(e){const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*W/r.height};}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function twoFinger(){
  const v=[...ptrs.values()],r=wrap.getBoundingClientRect();
  return{m:{x:((v[0].x+v[1].x)/2-r.left)/r.width,y:((v[0].y+v[1].y)/2-r.top)/r.height},d:dist(v[0],v[1])||1};
}
function hitText(p){for(let i=S.texts.length-1;i>=0;i--){const b=S.texts[i]._b;if(b&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)return i;}return-1;}
function stopCompare(){clearTimeout(holdT);if(comparing){comparing=false;$('#badge').style.display='none';render();}}
cv.addEventListener('pointerdown',e=>{
  if(!S.base)return;
  cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2){
    stopCompare();
    if(tool==='crop'){const[a,b]=[...ptrs.values()];gest={t:'pinch',d:dist(a,b)||1,z:S.xf.zoom,ch:true};return;}
    if(gest&&gest.t==='draw'){dctx.putImageData(gest.before,0,0);render();}
    if(gest&&gest.t==='text'&&S.texts[sel]){S.texts[sel].x=gest.ox;S.texts[sel].y=gest.oy;render();}
    if(gest&&gest.t==='resize'&&S.texts[sel]){S.texts[sel].size=gest.os;syncPanels();render();}
    const tf=twoFinger();
    gest={t:'view',d0:tf.d,s0:vz.s,cx:(tf.m.x-vz.x)/vz.s,cy:(tf.m.y-vz.y)/vz.s};
    return;
  }
  if(ptrs.size>2||blockUntilUp)return;
  const p=cpos(e);
  if(pickMode){
    const c=mk(),x=c.getContext('2d');compose(x);
    const d=x.getImageData(clamp(p.x|0,0,W-1),clamp(p.y|0,0,W-1),1,1).data;
    pickMode=false;setHex(rgbHex(d[0],d[1],d[2]));sheetTo('full');toast('Color picked');return;
  }
  if(tool==='crop'){gest={t:'pan',last:p,ch:false};return;}
  if(tool==='draw'){
    if(brush.mode==='fill'){gest={t:'fill',p};return;}
    gest={t:'draw',last:p,before:dctx.getImageData(0,0,W,W)};seg(p,p);render();return;
  }
  if(tool==='text'){
    const st=S.texts[sel];
    if(st&&st._h&&dist(p,st._h)<=Math.max(8,16/vz.s)){
      gest={t:'resize',d0:Math.max(4,dist(p,{x:st.x,y:st.y})),s0:st.size,ch:false,os:st.size};return;
    }
    sel=hitText(p);
    if(sel>=0){const t=S.texts[sel];gest={t:'text',last:p,ch:false,ox:t.x,oy:t.y};}
    syncPanels();render();return;
  }
  holdT=setTimeout(()=>{comparing=true;$('#badge').style.display='block';render();},150);
});
cv.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!gest)return;
  if(gest.t==='view'){
    if(ptrs.size<2)return;const tf=twoFinger();
    vz.s=clamp(gest.s0*tf.d/gest.d0,1,6);vz.x=tf.m.x-gest.cx*vz.s;vz.y=tf.m.y-gest.cy*vz.s;
    clampView();applyView();return;
  }
  if(gest.t==='fill')return;
  const p=cpos(e);
  if(gest.t==='pan'){S.xf.ox+=p.x-gest.last.x;S.xf.oy+=p.y-gest.last.y;gest.last=p;gest.ch=true;renderBase();render();}
  else if(gest.t==='pinch'&&ptrs.size===2){const[a,b]=[...ptrs.values()];S.xf.zoom=clamp(gest.z*dist(a,b)/gest.d,0.5,4);syncPanels();renderBase();render();}
  else if(gest.t==='draw'){const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];for(const ev of evs){const q=cpos(ev);seg(gest.last,q);gest.last=q;}render();}
  else if(gest.t==='resize'&&S.texts[sel]){const t=S.texts[sel];const n=clamp(Math.round(gest.s0*dist(p,{x:t.x,y:t.y})/gest.d0),10,120);if(n!==t.size){t.size=n;gest.ch=true;syncPanels();render();}}
  else if(gest.t==='text'&&S.texts[sel]){const t=S.texts[sel];t.x+=p.x-gest.last.x;t.y+=p.y-gest.last.y;gest.last=p;gest.ch=true;render();}
});
function ptrEnd(e){
  const had=ptrs.delete(e.pointerId);stopCompare();
  if(!ptrs.size)blockUntilUp=false;
  if(!gest)return;
  if(gest.t==='view'){if(ptrs.size<2){gest=null;blockUntilUp=ptrs.size>0;}return;}
  if(gest.t==='fill'){const g=gest;gest=null;if(had&&e.type==='pointerup'&&flood(g.p))commit();return;}
  if(gest.t==='draw'){gest=null;commit();return;}
  if(gest.t==='pinch'&&ptrs.size===1){const v=[...ptrs.values()][0];gest={t:'pan',last:cpos({clientX:v.x,clientY:v.y}),ch:true};return;}
  if(ptrs.size===0){if(gest.ch)commit();gest=null;}
}
cv.addEventListener('pointerup',ptrEnd);cv.addEventListener('pointercancel',ptrEnd);
wrap.addEventListener('wheel',e=>{
  if(!S.base||tool==='crop')return;e.preventDefault();
  const r=wrap.getBoundingClientRect(),m={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
  const cx=(m.x-vz.x)/vz.s,cy=(m.y-vz.y)/vz.s;
  vz.s=clamp(vz.s*Math.exp(-e.deltaY*0.0025),1,6);vz.x=m.x-cx*vz.s;vz.y=m.y-cy*vz.s;clampView();applyView();
},{passive:false});

/* ---------------- crop ---------------- */
function xfChange(f){f(S.xf);renderBase();render();syncPanels();commit();}
$('#fh').onclick=()=>xfChange(x=>x.fh=!x.fh);
$('#fv').onclick=()=>xfChange(x=>x.fv=!x.fv);
$('#rl').onclick=()=>xfChange(x=>x.rot=(x.rot+3)%4);
$('#rr').onclick=()=>xfChange(x=>x.rot=(x.rot+1)%4);
$('#zoom').oninput=e=>{S.xf.zoom=+e.target.value;syncPanels();renderBase();render();};
$('#zoom').onchange=()=>commitIfChanged();
$('#zoomV').onclick=()=>xfChange(x=>{x.zoom=1;x.ox=0;x.oy=0;});

/* ---------------- adjust ---------------- */
const ACC=[
 {n:'Light',i:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  k:[['br','Brightness'],['ct','Contrast'],['sh','Shadows'],['hl','Highlights']]},
 {n:'Color',i:'<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
  k:[['sa','Saturation'],['wa','Warmth']]}];
$('#accs').innerHTML=ACC.map(a=>'<div class="acc"><button class="acc-h">'+a.i+a.n+
 '<svg class="chev" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button><div class="acc-b">'+
 a.k.map(([k,l])=>'<div class="srow"><span>'+l+'</span><input type="range" min="-100" max="100" value="0" data-k="'+k+'"><button class="val" data-r="'+k+'">0</button></div>').join('')+
 '</div></div>').join('');
$$('.acc-h').forEach(h=>h.onclick=()=>{h.parentNode.classList.toggle('closed');if(tool)sheetTo('open');});
function setAdj(k,v,c){S.adj[k]=v;syncPanels();renderBase();render();if(c)commit();}
$$('[data-k]').forEach(r=>{
  r.oninput=()=>setAdj(r.dataset.k,+r.value);
  r.onchange=()=>commitIfChanged();
  let lastTap=0;
  r.addEventListener('pointerdown',()=>{const n=Date.now();if(n-lastTap<300){setTimeout(()=>setAdj(r.dataset.k,0,true),0);}lastTap=n;});
});
$$('[data-r]').forEach(b=>b.onclick=()=>{if(S.adj[b.dataset.r])setAdj(b.dataset.r,0,true);});

/* ---------------- draw ---------------- */
function seg(a,b){
  dctx.globalCompositeOperation=brush.mode==='eraser'?'destination-out':'source-over';
  dctx.strokeStyle=dctx.fillStyle=brush.color;dctx.lineWidth=brush.size;dctx.lineCap=dctx.lineJoin='round';
  if(a.x===b.x&&a.y===b.y){dctx.beginPath();dctx.arc(a.x,a.y,brush.size/2,0,Math.PI*2);dctx.fill();}
  else{dctx.beginPath();dctx.moveTo(a.x,a.y);dctx.lineTo(b.x,b.y);dctx.stroke();}
  dctx.globalCompositeOperation='source-over';
}
function flood(p){
  const x0=clamp(p.x|0,0,W-1),y0=clamp(p.y|0,0,W-1);
  const c=mk(),x=c.getContext('2d',{willReadFrequently:true});compose(x);
  const src=x.getImageData(0,0,W,W).data,dl=dctx.getImageData(0,0,W,W),d=dl.data;
  const[r,g,b]=hexRgb(brush.color),i0=(y0*W+x0)*4,tr=src[i0],tg=src[i0+1],tb=src[i0+2];
  if(Math.abs(tr-r)+Math.abs(tg-g)+Math.abs(tb-b)<6)return false;
  const TOL=90,inside=new Uint8Array(W*W),seen=new Uint8Array(W*W),st=[x0,y0];
  while(st.length){
    const cy=st.pop(),cx=st.pop(),k=cy*W+cx;if(seen[k])continue;seen[k]=1;const i=k*4;
    if(Math.abs(src[i]-tr)+Math.abs(src[i+1]-tg)+Math.abs(src[i+2]-tb)>TOL)continue;
    inside[k]=1;
    if(cx>0)st.push(cx-1,cy);if(cx<W-1)st.push(cx+1,cy);if(cy>0)st.push(cx,cy-1);if(cy<W-1)st.push(cx,cy+1);
  }
  // Grow the fill 1 pixel under the outline and slide it beneath the outline's soft edge,
  // so no dark rim is left between the fill and the line.
  for(let y=0;y<W;y++)for(let xx=0;xx<W;xx++){
    const k=y*W+xx,i=k*4;
    if(inside[k]){d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=255;continue;}
    let near=false;
    for(let dy=-1;dy<=1&&!near;dy++){const yy=y+dy;if(yy<0||yy>=W)continue;
      for(let dx=-1;dx<=1;dx++){const x2=xx+dx;if(x2>=0&&x2<W&&inside[yy*W+x2]){near=true;break;}}}
    if(!near)continue;
    const a=d[i+3]/255;
    if(a<1){d[i]=d[i]*a+r*(1-a);d[i+1]=d[i+1]*a+g*(1-a);d[i+2]=d[i+2]*a+b*(1-a);d[i+3]=255;}
    else{
      // Opaque edge pixel (line drawn over an earlier fill): blend toward the new fill
      // by how close it still is to the old color.
      const dist0=Math.abs(src[i]-tr)+Math.abs(src[i+1]-tg)+Math.abs(src[i+2]-tb);
      if(dist0<TOL*3){const t=1-dist0/(TOL*3);d[i]=d[i]*(1-t)+r*t;d[i+1]=d[i+1]*(1-t)+g*t;d[i+2]=d[i+2]*(1-t)+b*t;}
    }
  }
  dctx.putImageData(dl,0,0);render();return true;
}
$$('#dMode button').forEach(b=>b.onclick=()=>{brush.mode=b.dataset.m;syncPanels();});
function setBrushColor(c){brush.color=c;if(brush.mode==='eraser')brush.mode='brush';syncPanels();}
$('#dChip').onclick=()=>openColor(brush.color,setBrushColor,null);
$('#dSize').oninput=e=>{brush.size=+e.target.value;syncPanels();};
$('#dClear').onclick=()=>{dctx.clearRect(0,0,W,W);render();commit();};
function quickRow(el,onPick){QUICK.forEach(c=>{const b=document.createElement('button');b.style.background=c;b.dataset.c=c;b.onclick=()=>onPick(c);el.appendChild(b);});}
quickRow($('#dQuick'),setBrushColor);

/* ---------------- text ---------------- */
function curT(){return S.texts[sel];}
function addText(){
  S.texts.push({text:'Text',x:W/2,y:W/2+(S.texts.length%3)*30-30,size:32,color:'#FFFFFF',outline:true,font:lastFont});
  sel=S.texts.length-1;render();commit();syncPanels();
  setTimeout(()=>{const i=$('#tIn');i.focus();i.select();},60);
}
let lastFont='bold';
$('#tAdd').onclick=$('#tAdd2').onclick=addText;
$$('#tFont button').forEach(b=>b.onclick=()=>{lastFont=b.dataset.f;if(curT()){curT().font=b.dataset.f;syncPanels();render();commit();}});
$('#tIn').oninput=e=>{if(curT()){curT().text=e.target.value;render();}};
$('#tIn').onchange=()=>commitIfChanged();
$('#tSize').oninput=e=>{if(curT()){curT().size=+e.target.value;syncPanels();render();}};
$('#tSize').onchange=()=>commitIfChanged();
$('#tOutline').onclick=()=>{if(curT()){curT().outline=!curT().outline;syncPanels();render();commit();}};
$('#tDel').onclick=()=>{if(sel>=0){S.texts.splice(sel,1);sel=-1;syncPanels();render();commit();}};
function setTextColor(c,save){if(curT()){curT().color=c;syncPanels();render();if(save)commit();}}
$('#tChip').onclick=()=>{if(curT())openColor(curT().color,c=>setTextColor(c,false),(c,changed)=>{if(changed)commit();});};
quickRow($('#tQuick'),c=>setTextColor(c,true));

/* ---------------- color picker ---------------- */
let hsv={h:0,s:0,v:1},colorCtx=null,colorStart='';
function hexRgb(h){return[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];}
function rgbHex(r,g,b){return'#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();}
function hex2hsv(hex){const[r,g,b]=hexRgb(hex).map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d){if(mx===r)h=((g-b)/d)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;if(h<0)h+=360;}
  return{h,s:mx?d/mx:0,v:mx};}
function hsv2hex(h,s,v){const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));};return rgbHex(f(5)*255,f(3)*255,f(1)*255);}
const curHex=()=>hsv2hex(hsv.h,hsv.s,hsv.v);
function paintPicker(){
  $('#sv').style.background='linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,hsl('+hsv.h+',100%,50%))';
  const k=$('#svK');k.style.left=hsv.s*100+'%';k.style.top=(1-hsv.v)*100+'%';k.style.background=curHex();
  const hk=$('#hueK');hk.style.left=hsv.h/360*100+'%';hk.style.background='hsl('+hsv.h+',100%,50%)';
  if(document.activeElement!==$('#hex'))$('#hex').value=curHex().slice(1);
}
function fireColor(){paintPicker();if(colorCtx&&colorCtx.cb)colorCtx.cb(curHex());}
function setHex(hex){const o=hex2hsv(hex);if(o.s===0||o.v===0)o.h=hsv.h;hsv=o;fireColor();}
function openColor(hex,cb,done){
  colorCtx={cb,done};colorStart=hex;prevView=view;
  const o=hex2hsv(hex);hsv=o;paintPicker();renderRecent();
  if(!tool){tool='color';$('#toolbar').classList.add('hide');}
  showView('color');requestAnimationFrame(()=>sheetTo('full'));
}
function closeColor(){
  const c=curHex(),changed=c!==colorStart;
  if(changed){recent=[c,...recent.filter(x=>x!==c)].slice(0,7);}
  const done=colorCtx&&colorCtx.done;colorCtx=null;pickMode=false;
  showView(prevView);requestAnimationFrame(()=>sheetTo('open'));
  if(done)done(c,changed);
}
function dragPad(el,fn){
  const go=e=>{const r=el.getBoundingClientRect();fn(clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1));};
  el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);el._d=1;go(e);});
  el.addEventListener('pointermove',e=>{if(el._d)go(e);});
  el.addEventListener('pointerup',()=>el._d=0);el.addEventListener('pointercancel',()=>el._d=0);
}
dragPad($('#sv'),(x,y)=>{hsv.s=x;hsv.v=1-y;fireColor();});
dragPad($('#hue'),x=>{hsv.h=Math.min(359.9,x*360);fireColor();});
$('#hex').oninput=e=>{const v=e.target.value.replace(/[^0-9a-f]/gi,'');if(v.length===6)setHex('#'+v.toUpperCase());};
$('#hex').onblur=()=>paintPicker();
$('#eye').onclick=()=>{pickMode=true;sheetTo('peek');toast('Tap the image to pick a color');};
function renderRecent(){
  const row=$('#recentRow');[...row.querySelectorAll('.rc')].forEach(b=>b.remove());
  recent.forEach(c=>{const b=document.createElement('button');b.className='rc';b.style.background=c;b.onclick=()=>setHex(c);row.appendChild(b);});
}
PRESETS.forEach(c=>{const b=document.createElement('button');b.style.background=c;b.onclick=()=>setHex(c);$('#presets').appendChild(b);});

/* ---------------- sync controls with state ---------------- */
function fillRange(r){r.style.setProperty('--p',((r.value-r.min)/(r.max-r.min)*100)+'%');}
function syncPanels(){
  const z=$('#zoom');z.value=S.xf.zoom;$('#zoomV').textContent=Math.round(S.xf.zoom*100)+'%';
  $('#fh').classList.toggle('on',S.xf.fh);$('#fv').classList.toggle('on',S.xf.fv);
  $$('[data-k]').forEach(r=>{r.value=S.adj[r.dataset.k];});
  $$('[data-r]').forEach(b=>{const v=S.adj[b.dataset.r];b.textContent=v>0?'+'+v:v;});
  $$('#dMode button').forEach(b=>b.classList.toggle('on',b.dataset.m===brush.mode));
  $('#dChip i').style.background=brush.color;$('#dChip span').textContent=brush.color;
  $$('#dQuick button').forEach(b=>b.classList.toggle('on',b.dataset.c===brush.color));
  $('#dSize').value=brush.size;$('#dSizeV').textContent=brush.size;
  const dp=Math.max(2,Math.min(40,brush.size*(cv.clientWidth||240)/240));
  $('#dDot').style.width=$('#dDot').style.height=dp+'px';$('#dDot').style.background=brush.mode==='eraser'?'#888':brush.color;
  const t=curT();$('#tNone').classList.toggle('hide',!!t);$('#tEdit').classList.toggle('hide',!t);
  if(t){
    if(document.activeElement!==$('#tIn'))$('#tIn').value=t.text;
    $('#tChip i').style.background=t.color;$('#tChip span').textContent=t.color;
    $$('#tQuick button').forEach(b=>b.classList.toggle('on',b.dataset.c===t.color));
    $('#tSize').value=t.size;$('#tSizeV').textContent=t.size;
    $$('#tFont button').forEach(b=>b.classList.toggle('on',b.dataset.f===(t.font||'bold')));$('#tOutline').textContent='Outline: '+(t.outline?'On':'Off');
  }
  $$('input[type=range]').forEach(fillRange);
}
document.addEventListener('input',e=>{if(e.target.type==='range')fillRange(e.target);});

/* ---------------- output ---------------- */
let toastT=null;
function toast(m,k){const t=$('#toast');t.textContent=m;t.className='on '+(k||'');clearTimeout(toastT);toastT=setTimeout(()=>t.className='',2200);}
function exportCanvas(){const c=mk(),x=c.getContext('2d');compose(x);return c;}
$('#dl').onclick=()=>{
  exportCanvas().toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='keychain.png';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);},'image/png');
};
let sending=false,statusAc=null,kcAc=null;
$('#send').onclick=()=>{
  if(!S.base||sending)return;
  sending=true;if(statusAc)statusAc.abort();if(kcAc&&kcBusy)kcAc.abort();
  const px=exportCanvas().getContext('2d').getImageData(0,0,W,W).data;
  const buf=new ArrayBuffer(W*W*2),dv=new DataView(buf);
  for(let i=0,j=0;i<px.length;i+=4,j+=2)dv.setUint16(j,((px[i]&0xF8)<<8)|((px[i+1]&0xFC)<<3)|(px[i+2]>>3),true);
  const fd=new FormData();fd.append('img',new Blob([buf]),'img.bin');
  const x=new XMLHttpRequest(),bar=$('#prog div');x.open('POST','/upload');
  x.upload.onprogress=e=>{if(e.lengthComputable)bar.style.width=(100*e.loaded/e.total)+'%';};
  x.onload=()=>{sending=false;$('#send').disabled=false;
    if(x.status===200){bar.style.width='100%';toast('Sent to keychain','ok');sentSnap=hist[hi];kcImg=from565(buf);kcNone=false;updateUI();setOnline(true);}else toast('Error: '+x.responseText,'err');
    setTimeout(()=>bar.style.width='0',700);};
  x.onerror=()=>{sending=false;$('#send').disabled=false;bar.style.width='0';toast('Connection lost, check the keychain Wi-Fi','err');setOnline(false);};
  x.timeout=20000;x.ontimeout=()=>{sending=false;$('#send').disabled=false;bar.style.width='0';toast('The keychain stopped answering. Check its Wi-Fi and try again.','err');};
  $('#send').disabled=true;bar.style.width='2%';x.send(fd);
};

/* ---------------- keychain settings ---------------- */
$('#gear').onclick=()=>openTool('settings');
const blTxt=v=>+v===0?'Off':v+'%';
function settingsErr(){$('#nameMsg').textContent="Couldn't reach the keychain. Check your phone is on its Wi-Fi.";}
function loadSettings(){
  $('#nameMsg').textContent='Loading…';
  fetch('/settings',{cache:'no-store'}).then(r=>{if(!r.ok)throw 0;return r.json();}).then(j=>{
    const b=$('#bright');b.value=j.brightness;$('#brightV').textContent=blTxt(j.brightness);fillRange(b);
    savedName=j.pending||j.name;keyCode=j.code;namePending=!!j.pending;
    $('#nameIn').value=savedName;$('#codeLbl').textContent='-'+j.code;$('#passLbl').textContent=j.password;
    $('#nameMsg').textContent=j.pending?('Saved \u2713 After the restart, join '+j.pending+'-'+j.code+' on your phone.'):('Currently '+j.ssid);
    setNameState(j.pending?'restart':'save');
    requestAnimationFrame(()=>{if(tool==='settings')sheetTo('open');});
  }).catch(settingsErr);
}
let bLast=0,bTimer=null;
function sendBright(v,save){
  fetch('/brightness?v='+v+(save?'&save=1':''),{method:'POST'})
    .then(r=>{if(save)toast(r.ok?'Brightness saved':'Brightness not saved',r.ok?'ok':'err');})
    .catch(()=>{if(save)toast("Couldn't reach the keychain",'err');});
}
$('#bright').oninput=e=>{
  const v=e.target.value;$('#brightV').textContent=blTxt(v);clearTimeout(bTimer);
  const wait=150-(Date.now()-bLast);
  if(wait<=0){bLast=Date.now();sendBright(v,false);}else bTimer=setTimeout(()=>{bLast=Date.now();sendBright(v,false);},wait);
};
$('#bright').onchange=e=>{clearTimeout(bTimer);sendBright(e.target.value,true);};
let savedName='',keyCode='',nameState='save',namePending=false;
const nameValid=v=>/^[A-Za-z0-9 _-]{1,20}$/.test(v)&&/[A-Za-z0-9_-]/.test(v);
function refreshNameBtn(){
  const b=$('#nameBtn'),v=$('#nameIn').value.trim();
  b.disabled=nameState==='save'?(!nameValid(v)||v===savedName):(nameState==='saving'||nameState==='restarting');
}
function setNameState(st){
  const b=$('#nameBtn');nameState=st;
  const apply=()=>{
    b.classList.toggle('primary',st==='restart'||st==='restarting');
    b.textContent=st==='saving'?'Saving…':st==='restart'?'Restart keychain now':st==='restarting'?'Restarting…':'Save name';
    refreshNameBtn();b.style.opacity='';
  };
  if(st==='restart'){b.style.opacity='0';setTimeout(apply,180);}else apply();
}
$('#nameIn').oninput=()=>{const v=$('#nameIn').value.trim();
  if(nameState==='restart'&&v!==savedName)setNameState('save');
  else if(nameState==='save'&&namePending&&v===savedName)setNameState('restart');
  else refreshNameBtn();};
$('#nameIn').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#nameBtn').click();}};
$('#nameBtn').onclick=()=>{
  if(nameState==='restart'){
    setNameState('restarting');fetch('/restart',{method:'POST'}).catch(()=>{});
    $('#nameMsg').textContent='Restarting… join '+savedName+'-'+keyCode+' on your phone in a few seconds.';
    toast('Restarting. Join '+savedName+'-'+keyCode,'ok');return;
  }
  if(nameState!=='save')return;
  const v=$('#nameIn').value.trim();
  if(!nameValid(v)){toast('Use 1-20 letters, numbers, spaces, - or _','err');return;}
  $('#nameIn').blur();setNameState('saving');
  fetch('/name?v='+encodeURIComponent(v),{method:'POST'}).then(r=>r.json().then(j=>({ok:r.ok,j}))).then(({ok,j})=>{
    if(!ok||!j.ok){setNameState('save');toast(j.error||'Name not saved','err');return;}
    savedName=v;namePending=true;$('#nameMsg').textContent='Saved ✓ After the restart, join '+j.ssid+' on your phone.';
    setNameState('restart');toast('Name saved','ok');
  }).catch(()=>{setNameState('save');toast("Couldn't reach the keychain",'err');});
};
let resetArm=0;
$('#resetBtn').onclick=()=>{
  const b=$('#resetBtn');
  if(Date.now()-resetArm>4000){resetArm=Date.now();b.textContent='Tap again to erase everything';
    setTimeout(()=>{if(Date.now()-resetArm>=3900)b.textContent='Reset everything';},4000);return;}
  resetArm=0;b.textContent='Reset everything';
  fetch('/reset',{method:'POST'}).then(()=>toast('Keychain reset. It will restart and show its QR code.','ok'))
    .catch(()=>toast('Keychain reset. It will restart and show its QR code.','ok'));
};

/* ---------------- load from keychain ---------------- */
let kcImg=null,kcNone=false,kcBusy=false;
function from565(ab){
  const dv=new DataView(ab),c=mk(),x=c.getContext('2d'),id=x.createImageData(W,W),d=id.data;
  for(let i=0;i<W*W;i++){const v=dv.getUint16(i*2,true),r=v>>11,g=(v>>5)&63,b=v&31,k=i*4;
    d[k]=(r<<3)|(r>>2);d[k+1]=(g<<2)|(g>>4);d[k+2]=(b<<3)|(b>>2);d[k+3]=255;}
  x.putImageData(id,0,0);return c;
}
function showKc(){
  const t=$('#kcThumb').getContext('2d');t.fillStyle='#000';t.fillRect(0,0,240,240);
  if(kcImg)t.drawImage(kcImg,0,0);
  $('#kcLoad').disabled=!kcImg;
  $('#kcMsg').textContent=kcBusy?'Checking the keychain…':kcImg?'':kcNone?'Nothing saved on the keychain yet.':"Couldn't reach the keychain.";
}
function fetchKc(){
  if(kcImg||kcBusy){showKc();return;}
  kcBusy=true;showKc();
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),9000);kcAc=ac;
  fetch('/current.bin',{cache:'no-store',signal:ac.signal}).then(r=>{
    if(r.status===404){kcNone=true;return null;}
    if(!r.ok)throw 0;return r.arrayBuffer();
  }).then(ab=>{if(ab&&ab.byteLength===W*W*2){kcImg=from565(ab);kcNone=false;}setOnline(true);})
    .catch(()=>{if(!sending)setOnline(false);})
    .finally(()=>{clearTimeout(tm);kcBusy=false;kcAc=null;if(view==='new')showKc();});
}
$('#kcLoad').onclick=()=>{
  if(!kcImg)return;setPhoto(kcImg);sentSnap=hist[hi];updateUI();toast('Loaded from keychain','ok');
};

/* ---------------- connection (logo) ---------------- */
let online=true;
function setOnline(v){online=v;$('.mark').classList.toggle('off',!v);}
function checkStatus(){
  if(document.hidden||sending)return;
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),4000);statusAc=ac;
  fetch('/status',{cache:'no-store',signal:ac.signal}).then(r=>setOnline(r.ok)).catch(()=>{if(!sending)setOnline(false);}).finally(()=>{clearTimeout(tm);statusAc=null;});
}
setInterval(checkStatus,10000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkStatus();});
checkStatus();

/* ---------------- safeguards ---------------- */
['gesturestart','gesturechange','gestureend'].forEach(ev=>document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));
document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input'))e.preventDefault();});
let lastPing=0;
function ping(e){if(sending||(e&&e.target&&e.target.closest&&e.target.closest('#send')))return;const n=Date.now();if(n-lastPing>30000){lastPing=n;fetch('/ping',{cache:'no-store'}).catch(()=>{});}}
document.addEventListener('pointerdown',ping,true);document.addEventListener('input',ping,true);

/* ---------------- start ---------------- */
layout();render();syncPanels();updateUI();
