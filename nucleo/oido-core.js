/* ==========================================================================
 * KHARO · OÍDO (0.19) — entrenamiento auditivo por grados
 * ==========================================================================
 *
 * Puerto del prototipo «Oído por grados» a Kharo. La lógica (generador de
 * melodías con forma y contorno, dictado de acordes, «Mis errores», cantar con
 * micrófono, estadísticas por grado) es la misma; cambian tres cosas:
 *
 *   1. La piel: desde la 0.24, las piezas del sistema. Los estilos, en oido.css.
 *   2. Los colores de cada grado son los del músico (style.intervalColors), así
 *      que el 5 del Oído es el mismo azul que el 5 del mástil.
 *   3. Suena con las muestras de vendor/sonidos (sin CDN: Kharo funciona sin
 *      internet). Sin http no se pueden leer y suena el sintetizador.
 *
 * 0.24: Oído vive dentro de Ejercicios. Cada ejercicio de oido-ejercicios.js
 * es una receta (qué tipo de dictado, qué grados, qué progresiones) y la piel
 * son las piezas .ks-* (estilos/oido.css).
 *
 * Script normal, sin JSX. Lo monta <PaginaOido> (pantallas/ejercicios.jsx):
 *     const o = OidoKharo.montar(nodo, { colores, receta, alCambiar, alComprobar });
 *     o.tocar(); o.ajustes(true); o.colores(nuevos); o.desmontar();
 *   alCambiar({ sonando, puede, tipo })     para la pegatina de la cabecera
 *   alComprobar({ ok, total, pct })         al corregir una ronda
 * Todo lo que guarda va en localStorage bajo kharo.oido.*.
 * ========================================================================== */
(function () {
'use strict';

const mod = (n, m) => ((n % m) + m) % m;
const pick = a => a[Math.floor(Math.random() * a.length)];
function wpick(pairs){ let t=0; for(const p of pairs) t+=p[1]; let r=Math.random()*t; for(const p of pairs){ r-=p[1]; if(r<=0) return p[0]; } return pairs[pairs.length-1][0]; }

/* ---------- teoría ---------- */
const MODES = {
  major:{ name:'mayor', scale:[0,2,4,5,7,9,11], labels:['1','2','3','4','5','6','7'],
    ints:['Tónica','2ª mayor','3ª mayor','4ª justa','5ª justa','6ª mayor','7ª mayor'],
    chords:['I','ii','iii','IV','V','vi','vii°'], leading:true,
    markov:{0:[[3,3],[4,3],[5,2.5],[1,1.5],[2,.5]],3:[[4,3],[0,2],[1,1.5],[5,1]],4:[[5,2],[0,2.5],[3,1]],5:[[3,3],[1,2],[4,1.5]],1:[[4,4],[3,.6]],2:[[5,3],[3,1]]},
    penult:[[4,5],[3,2]], pre:{4:1,3:5} },
  minor:{ name:'menor', scale:[0,2,3,5,7,8,10], labels:['1','2','♭3','4','5','♭6','♭7'],
    ints:['Tónica','2ª mayor','3ª menor','4ª justa','5ª justa','6ª menor','7ª menor'],
    chords:['i','ii°','III','iv','v','VI','VII'], leading:false,
    markov:{0:[[3,3],[5,3],[6,2],[2,1.5],[4,1]],3:[[0,2],[6,2],[4,1.5],[5,1]],4:[[5,2],[0,2],[3,1]],5:[[6,3],[3,2],[2,1.5]],6:[[0,3],[2,2],[5,1]],2:[[5,3],[3,1.5],[6,1.5]]},
    penult:[[6,3],[3,2],[4,2]], pre:{6:3,4:3,3:5} },
  minorH:{ name:'menor armónica', scale:[0,2,3,5,7,8,11], labels:['1','2','♭3','4','5','♭6','7'],
    ints:['Tónica','2ª mayor','3ª menor','4ª justa','5ª justa','6ª menor','7ª mayor'],
    chords:['i','ii°','III+','iv','V','VI','vii°'], leading:true,
    markov:{0:[[3,3],[5,3],[4,2.5],[1,1]],3:[[4,3],[0,1.5],[1,1.5]],4:[[0,3],[5,2]],5:[[3,2.5],[1,2],[4,2]],1:[[4,4]],2:[[5,2],[3,1]],6:[[0,3]]},
    penult:[[4,5],[3,2]], pre:{4:1,3:5} }
};
/* El color de cada grado sale del número del intervalo: el ♭3 es una
 * tercera y va con el color de las terceras, igual que en el mástil. */
const KEY_LABELS = ['Do','Re♭','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
const LETTERS = ['Do','Re','Mi','Fa','Sol','La','Si'], NAT = [0,2,4,5,7,9,11];
const SPELL = { major:[[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[5,-1],[5,0],[6,-1],[6,0]],
                minor:[[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[6,-1],[6,0]] };
SPELL.minorH = SPELL.minor;
const ACC = {'-2':'𝄫','-1':'♭','0':'','1':'♯','2':'𝄪'};
const keyName = (pc, mode) => { const [l,a]=SPELL[mode][pc]; return LETTERS[l]+ACC[a]; };
function noteNameOf(st, deg){
  const [l]=SPELL[st.mode][st.pc]; const letter=(l+deg)%7;
  const target=(st.pc+MODES[st.mode].scale[deg])%12;
  let a=mod(target-NAT[letter],12); if(a>6) a-=12; return LETTERS[letter]+(ACC[a]??'');
}
const semis = (p, scale) => 12*Math.floor(p/7) + scale[mod(p,7)];

/* ---------- generador ---------- */
const INTW = {
  step:{0:.45,1:4,2:1.1,3:.25,4:.12},
  mixed:{0:.4,1:3,2:2,3:1,4:.7,5:.3,7:.35},
  leap:{0:.3,1:1.8,2:2,3:1.6,4:1.4,5:.8,6:.25,7:.9}
};
// Ritmos en corcheas (8 por compás de 4/4)
const RH = {
  simple:{ body:[[2,2,2,2],[4,2,2],[2,2,4],[4,4],[2,4,2],[6,2],[3,1,2,2],[2,2,3,1],[2,1,1,2,2],[4,2,1,1]],
           end:[[4,4],[2,2,4],[8],[2,6],[3,1,4],[6,2]] },
  varied:{ body:[[2,2,2,2],[3,1,2,2],[2,1,1,2,2],[1,1,2,2,2],[2,2,1,1,2],[3,1,4],[1,1,1,1,4],[2,1,1,4],[4,2,2],[6,2],[2,4,2],
                 [3,3,2],[2,3,3],[1,2,1,4],[3,1,3,1],[1,1,2,1,1,2],[2,1,2,1,2],[1,2,1,2,2],[4,1,1,2]],
           end:[[4,4],[2,2,4],[3,1,4],[1,1,2,4],[2,1,1,4],[8],[1,2,1,4],[3,3,2]] }
};
const PROG_T = {
  major:[[[0],[3],[4],[0]],[[0],[5],[1,4],[0]],[[0],[3],[1,4],[0]],[[0],[5],[3,4],[0]],[[0],[2],[3,4],[0]],
         [[0],[0,3],[4],[0]],[[0],[3,0],[1,4],[0]],[[0],[4],[5],[3,0]],[[0],[1],[4],[0]],[[0],[5],[3],[4,0]]],
  minor:[[[0],[3],[4],[0]],[[0],[5],[6],[0]],[[0],[3],[6],[0]],[[0],[5],[3,6],[0]],[[0],[6],[5],[3,0]],
         [[0],[2,5],[3,4],[0]],[[0],[6,5],[6],[0]],[[0],[3],[6,2],[0]]],
  minorH:[[[0],[3],[4],[0]],[[0],[5],[1,4],[0]],[[0],[3],[1,4],[0]],[[0],[5],[3,4],[0]],[[0],[0,3],[4],[0]],
          [[0],[5],[3],[4,0]],[[0],[3,5],[1,4],[0]]]
};
const segsOf = arr => arr.map(b=>b.length===1?[{at:0,root:b[0]}]:[{at:0,root:b[0]},{at:4,root:b[1]}]);
function markovProg(bars, M){
  if(bars===1) return [[{at:0,root:0}]];
  if(bars===2) return [[{at:0,root:0},{at:4,root:wpick(M.penult)}],[{at:0,root:0}]];
  const segs=[]; let prev=0;
  for(let i=0;i<bars;i++){
    if(i===0 || i===bars-1){ segs.push([{at:0,root:0}]); continue; }
    if(i===bars-2){
      const opts=M.penult.filter(p=>p[0]!==prev); const r=wpick(opts.length?opts:M.penult);
      const pre=M.pre[r];
      if(pre!==undefined && pre!==prev && Math.random()<.4) segs.push([{at:0,root:pre},{at:4,root:r}]);
      else segs.push([{at:0,root:r}]);
      prev=r; continue;
    }
    const r=wpick(M.markov[prev]||[[0,1]]); segs.push([{at:0,root:r}]); prev=r;
  }
  return segs;
}
function buildProg(bars, M, mode){
  const T=PROG_T[mode];
  if(bars===4 && Math.random()<.8) return segsOf(pick(T));
  if(bars===8 && Math.random()<.8){ const a=pick(T).slice(0,3).concat([[4]]); return segsOf(a.concat(pick(T))); }
  if(bars===6 && Math.random()<.6){ const t=pick(T); return segsOf([[0],pick([[3],[5],[1],[6]])].concat(t)); }
  return markovProg(bars, M);
}
const chordAt = (segs, pos) => { let r=segs[0].root; for(const s of segs) if(s.at<=pos) r=s.root; return r; };
const triad = r => [r, r+2, r+4].map(x=>mod(x,7));
const FORMS = {
  1:[['E']],
  2:[['A','E'],['Av','E']],
  3:[['A','As','E'],['A','B','E'],['A','Av','E'],['A','Ai','E']],
  4:[['A','As','B','E'],['A','B','Av','E'],['A','As','Ass','E'],['A','B','As','E'],['A','Ai','B','E'],['A','B','C','E'],['A','Av','B','E'],['A','A','B','E']],
  6:[['A','As','B','Bs','C','E'],['A','B','As','Bv','C','E'],['A','Av','B','A','C','E'],['A','B','C','As','Bv','E']],
  8:[['A','As','B','H','A','As','C','E'],['A','B','Av','H','A','B','C','E'],['A','As','Ass','H','B','Bs','Av','E'],['A','B','A','H','C','Cs','B','E']]
};
const CONTOURS = {
  arco:t=>1.2+4.2*Math.sin(Math.PI*t), baja:t=>5.6-5*t, sube:t=>.2+5.4*t,
  valle:t=>4.6-3.8*Math.sin(Math.PI*t), ola:t=>3+2.4*Math.sin(2*Math.PI*t+.4), centro:t=>2.5+Math.sin(Math.PI*t)
};
const ONES=[1,1,1,1,1,1,1];

function choosePitch(prev, prevInt, chord, strong, cfg, M, penult, center, FOCUS){
  const lo = cfg.motion==='step' ? -2 : -3, hi = cfg.motion==='step' ? 8 : 9;
  const W = INTW[cfg.motion], opts=[];
  for(let p=lo;p<=hi;p++){
    const d=p-prev, ad=Math.abs(d); let w=W[ad]||0; if(!w || !enPool(cfg,p)) continue;
    const ct = chord.includes(mod(p,7));
    w *= ct ? (strong?4:1.6) : (strong?.25:(ad===1?1.3:.12));
    w *= Math.exp(-((p-center)**2)/14);
    w *= FOCUS[mod(p,7)];
    if(Math.abs(prevInt)>=3 && d!==0){ w *= Math.sign(d)!==Math.sign(prevInt) ? (ad<=2?2.5:.6) : .35; }
    const sd=Math.abs(semis(p,M.scale)-semis(prev,M.scale));
    if(ad>1 && sd===6) w*=.04;            // sin tritonos melódicos
    if(ad===1 && sd===3) w*=.12;          // evita la 2ª aumentada (menor armónica)
    if(M.leading && mod(prev,7)===6) w *= d===1 ? 5 : .4;
    if(d===0 && prevInt===0) w*=.1;
    if(penult){ const dt=Math.min(Math.abs(p),Math.abs(p-7)); w *= dt===0 ? .2 : dt<=2 ? 3 : .3; }
    if(w>0) opts.push([p,w]);
  }
  return opts.length ? wpick(opts) : prev;
}
// Los grados que admite la receta (todos, si no dice nada).
const enPool = (cfg,p) => !cfg.pool || cfg.pool.includes(mod(p,7));
const recentSigs=[];
let ultimaProg=null;
/* Una progresión: de las de la receta (sin repetir la anterior) o inventada. */
function progDe(cfg, bars, M, mode){
  if(!cfg.progs) return buildProg(bars,M,mode);
  const o = cfg.progs.length>1 ? cfg.progs.filter(x=>x!==ultimaProg) : cfg.progs;
  ultimaProg = pick(o); return segsOf(ultimaProg);
}
function genMelody(cfg, M, mode, FOCUS){
  let first=null;
  for(let k=0;k<14;k++){
    const r=genOnce(cfg,M,mode,FOCUS); first=first||r;
    const sig=r.notes.map(n=>mod(n.p,7)+':'+n.dur).join(',');
    if(goodMelody(r.notes,cfg) && !recentSigs.includes(sig)){ recentSigs.push(sig); if(recentSigs.length>60) recentSigs.shift(); return r; }
  }
  return first;
}
function goodMelody(notes,cfg){
  const ps=notes.map(n=>n.p), degs=new Set(ps.map(p=>mod(p,7)));
  if(degs.size < Math.min(4, notes.length-1, cfg.pool?cfg.pool.length:7)) return false;
  if(cfg.bars>=2 && !(cfg.pool && cfg.pool.length<4) && Math.max(...ps)-Math.min(...ps) < 3) return false;
  for(let i=2;i<ps.length;i++) if(ps[i]===ps[i-1] && ps[i-1]===ps[i-2]) return false;
  let sameDir=0; for(let i=2;i<ps.length;i++){ const a=ps[i-1]-ps[i-2], b=ps[i]-ps[i-1]; sameDir = (a&&b&&Math.sign(a)===Math.sign(b)) ? sameDir+1 : 0; if(sameDir>=5) return false; }
  return true;
}
function genOnce(cfg, M, mode, FOCUS){
  const bars=cfg.bars, prog=progDe(cfg,bars,M,mode), pool=RH[cfg.rhythm];
  const form=pick(FORMS[bars]), shape=CONTOURS[pick(Object.keys(CONTOURS))];
  const lo = cfg.motion==='step' ? -2 : -3, hi = cfg.motion==='step' ? 8 : 9, total=bars*8;
  const endPool = bars===1 ? pool.end.filter(r=>r.length>=3) : pool.end;
  const notes=[], motifs={}, rhythms={};
  let prev=null, prevInt=0;
  const rootOf = b => prog[b][0].root;
  const norm = d => { d=mod(d,7); return d>3 ? d-7 : d; };
  const inRange = ps => ps.every(p=>p>=lo && p<=hi);
  const fits = ps => inRange(ps) && (prev===null || Math.abs(ps[0]-prev)<=4);
  const nearestTone = (from, degs) => {
    let best=null, bd=99;
    for(let p=lo;p<=hi;p++) if(degs.includes(mod(p,7)) && enPool(cfg,p)){ const d=Math.abs(p-from)+Math.random()*.5; if(d<bd){ bd=d; best=p; } }
    return best;
  };
  function shift(ps){
    if(fits(ps)) return ps;
    for(const o of [7,-7]){ const c=ps.map(p=>p+o); if(fits(c)) return c; }
    return null;
  }
  function fill(b, rh, fixed, opt={}){
    let pos=0; const ps=[];
    rh.forEach((dur,k)=>{
      const chord=triad(chordAt(prog[b],pos)), strong=pos%4===0, start=b*8+pos;
      const last=k===rh.length-1, penult=k===rh.length-2, center=shape(start/total);
      let p = fixed && fixed[k]!=null && enPool(cfg,fixed[k]) ? fixed[k] : null;
      if(p===null){
        if(prev===null){ const c=[-3,0,2,4,7].filter(x=>x>=lo&&x<=hi&&enPool(cfg,x)); p=wpick(c.map(x=>[x,Math.exp(-((x-center)**2)/6)+(x===0?.3:0)])); }
        else if(opt.final && last) p = Math.abs(prev) <= Math.abs(prev-7) ? 0 : 7;
        else if(opt.half && last) p = nearestTone(prev, triad(chordAt(prog[b],pos))) ?? prev;
        else p = choosePitch(prev,prevInt,chord,strong,cfg,M,opt.final&&penult,center,FOCUS);
      }
      notes.push({p,dur,start,bar:b,answer:null,revealed:false});
      prevInt = prev===null ? 0 : p-prev; prev=p; pos+=dur; ps.push(p);
    });
    return ps;
  }
  form.forEach((role,b)=>{
    const base=role[0], kind=role.slice(1);
    if(role==='E'){ fill(b, pick(endPool), null, {final:true}); return; }
    if(role==='H'){ fill(b, pick(pool.end.filter(r=>r.length>=2)), null, {half:true}); return; }
    const src = kind==='ss' ? (motifs[base+'s']||motifs[base]) : motifs[base];
    if(!src){
      const rh = pick(pool.body); rhythms[base]=rh;
      motifs[base]={ps:fill(b,rh), bar:b}; return;
    }
    const rh = rhythms[base], delta = norm(rootOf(b)-rootOf(src.bar));
    let fixed=null;
    if(kind==='' || kind==='s' || kind==='ss'){
      if(delta!==0 || kind==='') fixed = shift(src.ps.map(p=>p+delta));
    } else if(kind==='i'){
      const f = nearestTone(prev??2, triad(rootOf(b)));
      if(f!==null) fixed = shift(src.ps.map(p=>f-(p-src.ps[0])));
    }
    if(!fixed){
      const t = shift(src.ps.map(p=>p+delta)) || src.ps;
      const keep = Math.ceil(t.length/2);
      fixed = t.map((p,k)=> k<keep ? p : null);
      if(prev!==null && Math.abs(fixed[0]-prev)>4) fixed=null;
    }
    const ps = fill(b, rh, fixed);
    if(kind==='s') motifs[base+'s']={ps, bar:b};
  });
  return {notes, prog};
}

/* ---------- ajustes ---------- */
const DEFAULTS = {ver:1,focus:true,key:'rand',mode:'rand',bars:4,listens:0,reveal:.25,motion:'mixed',rhythm:'simple',tempo:92,timbre:'piano',context:true,accomp:true,contour:false,echo:false};
const PRESETS = {
  easy:{bars:2,listens:0,reveal:.5,motion:'step',rhythm:'simple',accomp:true,contour:true},
  mid:{bars:4,listens:0,reveal:.25,motion:'mixed',rhythm:'simple',accomp:true,contour:false},
  hard:{bars:8,listens:2,reveal:0,motion:'leap',rhythm:'varied',accomp:false,contour:false}
};
const LIVE = ['tempo','timbre','context','accomp','contour','echo'];
/* Los ajustes, repartidos en pedales. Cada pedal tiene su color plano. */
const PEDALES = [
  { id:'tono', nombre:'Tono', sub:'Tonalidad y modo', color:'var(--plano-azul)', campos:[
    {id:'key',label:'Tonalidad',type:'select',options:[['rand','Al azar'],...KEY_LABELS.map((n,i)=>[String(i),n])]},
    {id:'mode',label:'Modo',type:'seg',options:[['major','Mayor'],['minor','Menor'],['minorH','Armónica'],['rand','Azar']]}
  ]},
  { id:'frase', nombre:'Frase', sub:'Lo que vas a oír', color:'var(--plano-morado)', campos:[
    {id:'bars',label:'Compases',type:'seg',options:[[1,'1'],[2,'2'],[3,'3'],[4,'4'],[6,'6'],[8,'8']]},
    {id:'motion',label:'Movimiento',type:'seg',options:[['step','Por grados'],['mixed','Mixto'],['leap','Saltos']]},
    {id:'rhythm',label:'Ritmo',type:'seg',options:[['simple','Sencillo'],['varied','Variado']]},
    {id:'reveal',label:'Notas que te damos',type:'seg',options:[[0,'0'],[.25,'¼'],[.5,'½'],[.75,'¾']]},
    {id:'listens',label:'Escuchas',type:'seg',options:[[1,'1'],[2,'2'],[3,'3'],[5,'5'],[0,'∞']]}
  ]},
  { id:'sonido', nombre:'Sonido', sub:'Cómo suena', color:'var(--plano-naranja)', campos:[
    {id:'tempo',label:'Tempo',type:'seg',options:[[70,'Lento'],[92,'Medio'],[116,'Ágil']]},
    {id:'timbre',label:'Melodía',type:'seg',options:[['piano','Piano'],['guitar','Guitarra'],['synth','Synth']]},
    {id:'accomp',label:'Acordes debajo',type:'toggle'},
    {id:'context',label:'ii–V–I y escala al empezar',type:'toggle'},
    {id:'echo',label:'Oír la nota que escribes',type:'toggle'}
  ]},
  { id:'ayuda', nombre:'Ayuda', sub:'Muletas', color:'var(--plano-cian)', campos:[
    {id:'contour',label:'Ver el contorno antes',type:'toggle'},
    {id:'focus',label:'Insistir en mis grados flojos',type:'toggle'}
  ]}
];
const store = {
  get(k,d){ try{ const v=localStorage.getItem('kharo.oido.'+k); return v?JSON.parse(v):d; }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem('kharo.oido.'+k,JSON.stringify(v)); }catch(e){} }
};
const emptyStats = () => ({rounds:0,notes:0,correct:0,streak:0,best:0,deg:Array.from({length:7},()=>({s:0,c:0})),conf:{}});
const FUNCS = {
  major:['Tónica','Supertónica','Mediante','Subdominante','Dominante','Superdominante','Sensible'],
  minor:['Tónica','Supertónica','Mediante','Subdominante','Dominante','Superdominante','Subtónica'],
  minorH:['Tónica','Supertónica','Mediante','Subdominante','Dominante','Superdominante','Sensible']
};
const ROMAN=['I','II','III','IV','V','VI','VII'];
const WORDS = {mel:{thing:'melodía',unit:'nota',units:'notas'}, drill:{thing:'ejercicio',unit:'nota',units:'notas'}, chords:{thing:'progresión',unit:'acorde',units:'acordes'}, sing:{thing:'grado',unit:'nota',units:'notas'}};
const cap = t => t[0].toUpperCase()+t.slice(1);
/* Lo que cada cual ajusta a su gusto en un ejercicio con receta. */
const PERSONALES = ['key','tempo','timbre','echo','context'];

/* ---------- sonido: muestras locales ----------
 * Los mismos juegos que usa el Taller (tonejs-instruments, CC BY 3.0). */
const NN=['C','Cs','D','Ds','E','F','Fs','G','Gs','A','As','B'];
const midiDe = n => { const m=/^([A-G]s?)(\d)$/.exec(n); return NN.indexOf(m[1]) + (Number(m[2])+1)*12; };
const juego = (dir, nombres, rel, vel, min) => {
  const notas = nombres.map(midiDe).sort((a,b)=>a-b), archivo = {};
  nombres.forEach(n=>{ archivo[midiDe(n)] = n+'.mp3'; });
  return {dir, notes:notas, archivo, rel, vel, min};
};
const INST = {
  piano: juego('vendor/sonidos/piano', ['A1','A2','A3','A4','A5','C2','C3','C4','C5','C6','Ds2','Ds3','Ds4','Ds5','Fs2','Fs3','Fs4','Fs5'], .45, 1),
  guitar: juego('vendor/sonidos/guitar-nylon', ['A2','A3','A4','A5','As5','B1','B2','B3','B4','Cs3','Cs4','Cs5','D2','D3','D5','Ds4','E2','E3','E4','E5','Fs2','Fs3','Fs4','Fs5','G3','G5','Gs2','Gs4','Gs5'], .35, 1.1),
  bass: juego('vendor/sonidos/bass-electric', ['Cs1','E1','G1','As1','Cs2','E2','G2','As2','Cs3','E3','G3','As3','Cs4','E4','G4','As4'], .15, .9)
};
/* Lo de audio vive fuera del montaje: al volver a la sección, las muestras
 * ya están decodificadas y el contexto sólo hay que reanudarlo. */
let ctx=null, master=null;
const loading=new Map(), bufs=new Map();
const mtof = m => 440*Math.pow(2,(m-69)/12);
function audio(){
  if(!ctx){
    const AC=window.AudioContext||window.webkitAudioContext; ctx=new AC({latencyHint:'interactive'});
    const comp=ctx.createDynamicsCompressor(); comp.threshold.value=-14; comp.ratio.value=3; comp.connect(ctx.destination);
    master=ctx.createGain(); master.gain.value=.9; master.connect(comp);
    const conv=ctx.createConvolver(), len=Math.floor(ctx.sampleRate*2.4), buf=ctx.createBuffer(2,len,ctx.sampleRate);
    for(let c=0;c<2;c++){ const d=buf.getChannelData(c); for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2); }
    conv.buffer=buf; const wet=ctx.createGain(); wet.gain.value=.22; master.connect(conv); conv.connect(wet); wet.connect(comp);
    try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch(e){}
  }
  if(ctx.state!=='running'){ try{ const p=ctx.resume(); if(p&&p.catch) p.catch(()=>{}); }catch(e){} }
  return ctx;
}
const fit=(name,m)=>{ const I=INST[name]; if(I.min) while(m<I.min) m+=12; return m; };
function nearest(I,m){ let b=I.notes[0]; for(const n of I.notes) if(Math.abs(n-m)<Math.abs(b-m)) b=n; return b; }
function loadSample(key){
  if(loading.has(key)) return loading.get(key);
  const [name,n]=key.split(':'), I=INST[name];
  const pr=fetch(I.dir+'/'+I.archivo[n]).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.arrayBuffer(); })
    .then(ab=>new Promise((res,rej)=>ctx.decodeAudioData(ab,res,rej)))
    .then(buf=>{ bufs.set(key,buf); return buf; });
  pr.catch(()=>{ /* sin http o sin archivo: suena el sintetizador */ });
  loading.set(key,pr); return pr;
}

/* Tinta legible sobre un color: la que más contraste dé (WCAG). */
function tintaPara(hex){
  const m=/^#?([0-9a-f]{6})$/i.exec(String(hex||'').trim()); if(!m) return 'var(--tinta)';
  const v=parseInt(m[1],16), ch=[v>>16&255,v>>8&255,v&255].map(c=>{ c/=255; return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4); });
  const L=.2126*ch[0]+.7152*ch[1]+.0722*ch[2];
  return (L+.05)/(.0101+.05) >= 1.05/(L+.05) ? 'var(--tinta)' : 'var(--blanco)';
}

const PLAY_ICON='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z"/></svg>';
const STOP_ICON='<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="2.5" y="2.5" width="9" height="9" rx="1"/></svg>';
const PIANO_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 4v16M15.5 4v16" stroke="currentColor" stroke-width="1.6"/><rect x="6.6" y="4" width="3.8" height="9" rx="1" fill="currentColor"/><rect x="13.6" y="4" width="3.8" height="9" rx="1" fill="currentColor"/></svg>';

function marcado(libre){
  return `
<div class="ko-ajustes" data-id="side" role="region" aria-label="Ajustes y tu oído" hidden>
  <div class="ko-pedales">
    ${libre?`<section class="ks-pedal" style="--p:var(--plano-amarillo)" data-id="nivel">
      <div class="ks-pedal__cabeza"><div><span class="ks-pedal__nombre">Nivel</span><span class="ks-pedal__sub">un toque y listo</span></div></div>
      <div class="ks-fila-pedal"><div class="ks-seg" role="group" aria-label="Nivel">
        <button type="button" class="ks-opcion" data-preset="easy">fácil</button><button type="button" class="ks-opcion" data-preset="mid">medio</button><button type="button" class="ks-opcion" data-preset="hard">difícil</button>
      </div></div>
    </section>`:''}
    <div data-id="settings" class="ko-pedales__suyos"></div>
    <section class="ks-pedal ko-tuoido" style="--p:var(--plano-claro)">
      <div class="ks-pedal__cabeza"><div><span class="ks-pedal__nombre" data-id="statTitle">Tu oído</span><span class="ks-pedal__sub" data-id="degTitle">acierto por grado</span></div></div>
      <div class="ko-kpis">
        <div><b data-id="kRounds">0</b><small>rondas</small></div>
        <div><b data-id="kAcc">–</b><small>acierto</small></div>
        <div><b data-id="streakNow">0</b><small>racha</small></div>
      </div>
      <div class="ko-eq" data-id="degbars"></div>
      <ul class="ko-confusiones" data-id="conf"></ul>
      <button type="button" class="ko-borrar" data-id="resetStats">borrar historial</button>
    </section>
  </div>
</div>

<div class="ko-barra">
  <h2 class="ko-tono__nombre" data-id="keyName">Do mayor</h2>
  <span class="ko-tono__meta" data-id="meta"></span>
  <span class="ko-escuchas" data-id="listens"><span class="ko-puntos" data-id="dots"></span></span>
  <span class="ko-visor" data-id="status" aria-live="polite"></span>
  <span class="ko-barra__der">
    <button type="button" class="ks-boton ks-boton--fantasma" data-id="refBtn" title="ii–V–I y la escala">contexto</button>
    <button type="button" class="ks-boton ks-boton--fantasma" data-id="fromBtn" title="Suena desde la casilla elegida">desde aquí</button>
    <button type="button" class="ks-boton ks-boton--fantasma" data-id="pianoFab" aria-expanded="false" title="Un piano pequeño para probar los grados">${PIANO_ICON}<span>pianito</span></button>
  </span>
</div>

<div class="ko-dictado" data-id="dictUI">
  <p class="ko-aviso" data-id="audioWarn" role="alert" hidden>El navegador no deja sonar el audio. Mira que la pestaña no esté silenciada y el volumen del equipo; en iPhone, quita el modo silencio. Luego vuelve a pulsar escuchar.</p>
  <div class="ko-trabajo" data-id="work">
    <div class="ko-contexto" data-id="ctxVis" hidden aria-hidden="true">
      <div class="ko-contexto__acordes" data-id="cvChords"></div>
      <div class="ko-contexto__escala" data-id="cvScale"></div>
    </div>
    <div class="ko-partitura" data-id="score" aria-live="polite"></div>
  </div>
  <div class="ko-teclado" data-id="pad" aria-label="Grados"></div>
  <div class="ko-acciones">
    <button type="button" class="ks-boton ks-boton--fantasma" data-id="clearBtn">borrar</button>
    <span class="ko-pendiente" data-id="pending" hidden>Los ajustes nuevos entran en la próxima</span>
    <span class="ko-acciones__der">
      <button type="button" class="ks-boton" data-id="newBtn">nueva</button>
      <button type="button" class="ks-boton ks-boton--principal" data-id="checkBtn">comprobar</button>
    </span>
  </div>
  <div class="ko-resultado" data-id="result" hidden></div>
</div>

<div class="ko-cantar" data-id="singUI" hidden>
  <div class="ko-cantar__main">
    <div class="ko-cantar__meta"><div class="ko-cantar__chip" data-id="singChip"></div><span class="ko-cantar__nombre" data-id="singName"></span></div>
    <div class="ko-cantar__medidor">
      <div class="ko-cantar__tira" data-id="singStrip"></div>
      <div class="ko-cantar__cents"><i class="ko-aguja" data-id="singNeedle"></i><span>−50¢</span><span>0</span><span>+50¢</span></div>
      <p class="ko-cantar__lectura" data-id="singRead"></p>
      <div class="ko-sosten" aria-hidden="true"><i data-id="singHold"></i></div>
    </div>
  </div>
  <div class="ko-acciones">
    <button type="button" class="ks-boton ks-boton--principal" data-id="micBtn">micrófono</button>
    <button type="button" class="ks-boton" data-id="singTonic">tónica</button>
    <button type="button" class="ks-boton" data-id="singHint">oír la nota</button>
    <button type="button" class="ks-boton" data-id="singNext">otro</button>
  </div>
  <div class="ko-autoeval" data-id="selfEval" hidden><span>¿Te salió igual?</span><button type="button" class="ks-boton" data-id="seYes">sí</button><button type="button" class="ks-boton" data-id="seNo">no</button></div>
  <p class="ko-nota" data-id="micNote" hidden></p>
  <div class="ko-cantar__cuenta"><span>aciertos <b data-id="sgOk">0</b></span><span>racha <b data-id="sgStreak">0</b></span><span>intentos <b data-id="sgTries">0</b></span></div>
</div>

<div class="ko-pianito" data-id="miniPiano" role="dialog" aria-label="Pianito para probar los grados" hidden>
  <div class="ko-pianito__cabeza"><div><b>Pianito</b><span data-id="mpKey"></span></div><button type="button" class="ks-icono-boton" data-id="mpClose" aria-label="Cerrar el pianito">×</button></div>
  <div class="ko-pianito__teclas" data-id="mpKeys"></div>
</div>`;
}

/* ========================================================================== */
function montar(raiz, opciones){
  opciones = opciones || {};
  raiz.classList.add('ko');
  const receta = opciones.receta || { tipo:'mel', libre:true };
  const libre = !!receta.libre;
  raiz.innerHTML = marcado(libre && receta.tipo!=='sing');
  const $ = id => raiz.querySelector(`[data-id="${id}"]`);
  const $$ = s => raiz.querySelectorAll(s);
  let vivo = true;

  function colores(c){
    c = c || {};
    for(let i=1;i<=7;i++){
      const col = c[String(i)] || ['#dc2626','#f97316','#eab308','#a855f7','#2563eb','#06b6d4','#db2777'][i-1];
      raiz.style.setProperty('--d'+i, col);
      raiz.style.setProperty('--d'+i+'i', tintaPara(col));
    }
  }
  colores(opciones.colores);
  const cv = d => `--c:var(--d${d+1});--ci:var(--d${d+1}i)`;
  const setC = (el,d) => { el.style.setProperty('--c',`var(--d${d+1})`); el.style.setProperty('--ci',`var(--d${d+1}i)`); };

  // Libre: los ajustes de siempre. Con receta: manda ella y lo personal se recuerda aparte.
  let cfg = libre ? Object.assign({}, DEFAULTS, store.get('cfg',{}))
                  : Object.assign({}, DEFAULTS, store.get('personal',{}), receta.cfg||{});
  if(!['piano','guitar','synth'].includes(cfg.timbre)) cfg.timbre='piano';
  let stats = Object.assign(emptyStats(), store.get('stats',{}));
  let statsCh = Object.assign(emptyStats(), store.get('stats-ch',{}));
  let singStats = Object.assign({ok:0,tries:0,streak:0}, store.get('cantar',{}));
  const kind = ['mel','drill','chords','sing'].includes(receta.tipo) ? receta.tipo : 'mel';
  let drillRun = {n:0, ok:0, tot:0};
  const S = () => kind==='chords' ? statsCh : stats;
  const saveS = () => kind==='chords' ? store.set('stats-ch',statsCh) : store.set('stats',stats);
  let st = null, session=null, raf=0, samplesFailed=false;
  const timers = new Set();
  const later = (fn,ms) => { const t=setTimeout(()=>{ timers.delete(t); if(vivo) fn(); },ms); timers.add(t); return t; };
  const isCh = () => !!st && st.kind==='chords';
  const L = () => isCh() ? st.M.chords : st.M.labels;
  const INTS = () => isCh() ? FUNCS[st.mode] : st.M.ints;
  const noteName = d => noteNameOf(st,d);
  function chordName(d){ const lab=st.M.chords[d]; const suf = lab.includes('°')?'°':lab.includes('+')?'+':(lab[0]===lab[0].toLowerCase()?'m':''); return noteName(d)+suf; }
  const NM = d => isCh() ? chordName(d) : noteName(d);
  const W = () => WORDS[st ? st.kind : kind];

  function weakness(){
    return stats.deg.map((d,i)=>{
      const acc = d.s>=3 ? d.c/d.s : .8;
      let conf=0; for(const [k,v] of Object.entries(stats.conf)){ const [t,a]=k.split('>').map(Number); if(t===i) conf+=v; else if(a===i) conf+=v*.5; }
      return 1 + (1-acc)*4 + Math.min(2, conf*.2);
    });
  }
  const hasData = () => stats.notes >= 12;
  const weakList = (n=3) => weakness().map((w,i)=>[i,w]).sort((a,b)=>b[1]-a[1]).slice(0,n).map(x=>x[0]);
  function genDrill(){
    const weak = hasData() ? weakList(3) : [];
    const partners=new Set(); for(const k of Object.keys(stats.conf)){ const [t,a]=k.split('>').map(Number); if(weak.includes(t)) partners.add(a); }
    const w=[0,1,2,3,4,5,6].map(d => weak.length ? (weak.includes(d)?4 : partners.has(d)?2 : .6) : 1);
    for(let tries=0;;tries++){
      const n = Math.random()<.35 ? 4 : 3, rh = n===4 ? [2,2,2,2] : pick([[2,2,4],[2,4,2],[4,2,2]]);
      const notes=[]; let prev=null, prevD=null, pos=0;
      for(let k=0;k<n;k++){
        const d=wpick([0,1,2,3,4,5,6].filter(x=>x!==prevD).map(x=>[x,w[x]]));
        const c=[d-7,d,d+7].filter(p=>p>=-3&&p<=9), ref=prev===null?2:prev;
        const p=c.reduce((a,b)=>Math.abs(b-ref)<Math.abs(a-ref)?b:a);
        notes.push({p,dur:rh[k],start:pos,bar:0,answer:null,revealed:false}); pos+=rh[k]; prev=p; prevD=d;
      }
      if(!weak.length || tries>6 || notes.some(n=>weak.includes(mod(n.p,7)))) return {notes, prog:[[{at:0,root:0}]], weak};
    }
  }
  function genChords(M, mode){
    const bars=Math.max(2,cfg.bars);
    const prog = cfg.progs ? progDe(cfg,bars,M,mode) : Math.random()<.55 ? buildProg(bars,M,mode) : markovProg(bars,M);
    const notes=[];
    prog.forEach((segs,b)=>segs.forEach((sg,k)=>{ const z=k+1<segs.length?segs[k+1].at:8; notes.push({p:sg.root,dur:z-sg.at,start:b*8+sg.at,bar:b,answer:null,revealed:false}); }));
    return {notes, prog};
  }

  /* ---------- estado ---------- */
  function newRound(){
    stopSession();
    const mode = Array.isArray(cfg.mode) ? pick(cfg.mode) : cfg.mode==='rand' ? wpick([['major',.45],['minor',.33],['minorH',.22]]) : cfg.mode;
    const pc = cfg.key==='rand' ? Math.floor(Math.random()*12) : Number(cfg.key);
    const M = MODES[mode], tonic = 60+pc-(pc>=7?12:0);
    if(kind==='sing'){
      st = { kind, mode, pc, M, tonic, notes:[], prog:[[{at:0,root:0}]], bars:1, listensLeft:0, unlimited:true, checked:false, heard:true, sel:null, playing:null, pending:false };
      newSingTarget(false); renderAll(); return;
    }
    if(kind==='drill' && drillRun.n>=10) drillRun={n:0,ok:0,tot:0};
    let gen;
    if(kind==='drill') gen=genDrill();
    else if(kind==='chords') gen=genChords(M,mode);
    else { const F = cfg.focus && hasData() ? weakness().map(w=>Math.pow(w,.8)) : ONES; gen=genMelody(cfg, M, mode, F); }
    const {notes, prog} = gen;
    if(kind==='chords'){
      notes[0].revealed=true;
      const rest=notes.map((_,i)=>i).slice(1).sort(()=>Math.random()-.5);
      rest.slice(0,Math.round((notes.length-1)*cfg.reveal*.6)).forEach(i=>notes[i].revealed=true);
    } else if(kind==='mel'){
      const k = Math.round(notes.length*cfg.reveal);
      notes.map((_,i)=>i).sort(()=>Math.random()-.5).slice(0,k).forEach(i=>notes[i].revealed=true);
    }
    const drill = kind==='drill';
    st = { kind, mode, pc, M, tonic, notes, prog, bars:prog.length, weak:gen.weak||null,
           listensLeft: drill?0:cfg.listens, unlimited: drill || cfg.listens===0, checked:false, heard:false, sel:null, playing:null, pending:false };
    st.sel = nextOpen(-1);
    renderAll();
    if(ctx) prepare(planMelody(true), true);
  }
  const isOpen = n => !n.revealed;
  function nextOpen(from, wantEmpty=true){
    const N=st.notes;
    for(let i=from+1;i<N.length;i++) if(isOpen(N[i]) && (!wantEmpty || N[i].answer===null)) return i;
    if(wantEmpty) for(let i=0;i<=from && i<N.length;i++) if(isOpen(N[i]) && N[i].answer===null) return i;
    return wantEmpty ? null : from;
  }
  function prevOpen(from){ for(let i=from-1;i>=0;i--) if(isOpen(st.notes[i])) return i; return from; }

  /* ---------- pintar ---------- */
  function renderAll(){
    const singing = kind==='sing';
    $('dictUI').hidden=singing; $('singUI').hidden=!singing;
    renderHead(); renderMiniPiano();
    if(singing){ renderSing(); return; }
    renderScore(); renderPad(); renderButtons(); renderResult();
  }
  // Dos octavas: 1–8 la grave (8 = el 1 de arriba); Shift + 1–8 la aguda.
  const MP_ROWS=[
    {title:'Aguda', hint:'Shift + 1–8', keys:['⇧1 · 8','⇧2','⇧3','⇧4','⇧5','⇧6','⇧7','⇧8'], start:7, cls:'hi'},
    {title:'Grave', hint:'1–8', keys:['1','2','3','4','5','6','7'], start:0, cls:'lo'}
  ];
  let shiftHeld=false;
  function setShift(v){ if(shiftHeld===v) return; shiftHeld=v; const k=$('mpKeys'); if(k) k.classList.toggle('shift',v); }
  function mpIndex(e){
    const m=/^(?:Digit|Numpad)([1-8])$/.exec(e.code||'') || (/^[1-8]$/.test(e.key) ? [null,e.key] : null);
    if(!m) return undefined;
    const d=+m[1];
    return (e.shiftKey||shiftHeld) ? 7+d-1 : d-1;
  }
  const mpPitch = i => i - 7;
  function renderMiniPiano(){
    const box=$('mpKeys'); box.innerHTML=''; box.classList.toggle('shift',shiftHeld);
    $('mpKey').textContent = `${keyName(st.pc,st.mode)} ${st.M.name}`;
    MP_ROWS.forEach(r=>{
      const lab=document.createElement('div'); lab.className='ko-pianito__fila-rotulo '+r.cls; lab.innerHTML=`<b>${r.title}</b><span>${r.hint}</span>`;
      const row=document.createElement('div'); row.className='ko-pianito__fila '+r.cls;
      r.keys.forEach((k,j)=>{
        const i=r.start+j, d=i%7, b=document.createElement('button');
        b.type='button'; b.className='ko-tecla'; b.dataset.mi=i; setC(b,d);
        b.innerHTML=`<kbd>${k}</kbd><span class="ko-tecla__nota">${noteName(d)}</span><b>${st.M.labels[d]}</b>`;
        b.setAttribute('aria-label',`Grado ${st.M.labels[d]}, ${r.title.toLowerCase()}${i===14?', el más agudo':''}`);
        b.addEventListener('pointerdown',e=>{ e.preventDefault(); pressMini(i); });
        b.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); e.stopPropagation(); pressMini(i); } });
        row.append(b);
      });
      box.append(lab,row);
    });
  }
  function pressMini(i){
    playFree(mpPitch(i));
    const b=raiz.querySelector(`.ko-tecla[data-mi="${i}"]`); if(!b) return;
    b.classList.remove('ko-golpe'); void b.offsetWidth; b.classList.add('ko-golpe');
  }
  function toggleMiniPiano(open){
    const mp=$('miniPiano'), fab=$('pianoFab');
    const show = open===undefined ? mp.hidden : open;
    mp.hidden=!show; fab.setAttribute('aria-expanded',String(show)); fab.setAttribute('aria-pressed',String(show));
  }
  function renderHead(){
    $('keyName').textContent = `${keyName(st.pc,st.mode)} ${st.M.name}`;
    const n=st.notes.length, w=W();
    const d=$('dots'); d.innerHTML='';
    $('listens').hidden = st.unlimited || st.checked;
    if(st.kind==='sing'){ $('meta').textContent=''; return; }
    if(st.kind==='drill') $('meta').textContent = `${Math.min(drillRun.n+(st.checked?0:1),10)}/10` + (st.weak&&st.weak.length ? ' · flojos: '+st.weak.map(x=>st.M.labels[x]).join(' ') : '');
    else $('meta').textContent = `${st.bars} ${st.bars===1?'compás':'compases'} · ${n} ${w.units}`;
    if(st.unlimited || st.checked) return;
    for(let i=0;i<cfg.listens;i++){ const e=document.createElement('i'); if(i<st.listensLeft) e.className='on'; d.append(e); }
  }
  function renderScore(){
    const sc=$('score'); sc.innerHTML='';
    // Las animaciones de entrada y de corrección, solo la primera vez que se pintan.
    const nueva=!st.pintada, corregida=st.checked && !st.corregida; st.pintada=true; st.corregida=st.checked;
    sc.classList.toggle('is-nueva',nueva); $('pad').classList.toggle('is-nueva',nueva); sc.classList.toggle('is-corregida',corregida); sc.classList.toggle('ko-partitura--acordes',isCh());
    const ps=st.notes.map(n=>n.p), lo=Math.min(...ps), hi=Math.max(...ps);
    const showContour = (cfg.contour || st.checked) && !isCh();
    for(let b=0;b<st.bars;b++){
      const bar=document.createElement('div'); bar.className='ko-compas'+(b===st.bars-1?' ko-compas--final':''); bar.style.setProperty('--i',b);
      const chords = st.checked && st.kind==='mel' ? st.prog[b].map(s=>st.M.chords[s.root]).join(' → ') : '';
      bar.innerHTML=`<div class="ko-compas__cabeza"><button type="button" class="ko-compas__oir" title="Oír el compás ${b+1}" aria-label="Oír el compás ${b+1}">${PLAY_ICON}${b+1}</button><span class="ko-compas__acordes">${chords}</span></div>`;
      bar.querySelector('.ko-compas__oir').addEventListener('click',()=>playBar(b));
      const row=document.createElement('div'); row.className='ko-casillas';
      st.notes.forEach((n,i)=>{
        if(n.bar!==b) return;
        const deg=mod(n.p,7);
        const btn=document.createElement('button'); btn.type='button'; btn.className='ko-casilla'; btn.dataset.i=i; btn.style.setProperty('--k',i);
        if(i===st.recien) btn.classList.add('is-recien');
        btn.style.flexGrow=n.dur;
        let shown=null, meta='';
        if(n.revealed){ btn.classList.add('is-dada'); shown=deg; btn.disabled = !st.checked && !isCh(); }
        else if(st.checked){
          btn.classList.add('is-vista'); shown=deg;
          if(n.answer===deg) btn.classList.add('is-bien');
          else { btn.classList.add('is-mal'); shown = n.answer; meta=NM(deg); }
        } else if(n.answer!==null){ btn.classList.add('is-llena'); shown=n.answer; }
        if(!st.checked && i===st.sel) btn.classList.add('is-elegida');
        if(i===st.playing) btn.classList.add('is-suena');
        if(shown!==null) setC(btn,shown);
        const pct = hi===lo ? 50 : (n.p-lo)/(hi-lo)*100;
        const isWrong = st.checked && !n.revealed && n.answer!==deg;
        const sticker = isWrong ? `<span class="ko-sticker" style="${cv(deg)}"><small>era</small>${L()[deg]}</span>` : '';
        btn.innerHTML = (showContour?`<span class="ko-contorno"><i style="bottom:calc(${pct}% * .72)"></i></span>`:'')
          + `<span class="ko-celda"><span class="ko-celda__lab">${shown===null?'':L()[shown]}</span>${sticker}</span><span class="ko-casilla__meta">${meta}</span>`;
        const U=W().unit;
        btn.setAttribute('aria-label', st.checked && !n.revealed
          ? `Compás ${b+1}, ${U} ${i+1}: ${n.answer===deg?'correcto':'incorrecto'}, era ${L()[deg]}${n.answer!==null&&n.answer!==deg?', pusiste '+L()[n.answer]:''}`
          : `Compás ${b+1}, ${U} ${i+1}${shown!==null?', '+L()[shown]:', vacía'}`);
        btn.addEventListener('click',()=>onSlot(i));
        row.append(btn);
      });
      bar.append(row); sc.append(bar);
    }
  }
  function renderPad(){
    const pad=$('pad'); pad.innerHTML=''; pad.classList.toggle('ko-teclado--acordes',isCh());
    const caben=L().map((_,i)=>i).filter(i=>enPool(cfg,i));
    pad.style.setProperty('--n',caben.length);
    L().forEach((l,i)=>{
      if(!caben.includes(i)) return;
      const b=document.createElement('button'); b.type='button'; b.className='ko-grado'; setC(b,i);
      b.innerHTML=`<kbd>${i+1}</kbd><b>${l}</b><small>${INTS()[i]}</small>`; b.title=INTS()[i];
      b.disabled = st.checked || st.sel===null;
      b.setAttribute('aria-label',`${isCh()?'Acorde':'Grado'} ${l}, ${INTS()[i]}`);
      b.addEventListener('click',()=>answer(i));
      pad.append(b);
    });
  }
  function renderGuide(){
    if(!st || st.kind==='sing') return;
    const missing=st.notes.filter(n=>isOpen(n)&&n.answer===null).length, el=$('status');
    let t='';
    if(session) t='♪ '+(session.phase||'…');
    else if(st.checked) t='';
    else if(!st.heard) t='Dale a escuchar';
    else if(missing>0) t=`Faltan ${missing}`;
    else t='Listo para comprobar';
    el.textContent=t; el.classList.toggle('is-vivo',!!session);
  }
  const puedeTocar = () => !!st && (st.kind==='sing' || st.checked || st.unlimited || st.listensLeft>0);
  const sonandoMel = () => !!(session && session.kind==='melody');
  let ultimoAviso='';
  function avisar(){
    if(!opciones.alCambiar || !st) return;
    const e={ sonando:sonandoMel(), puede:sonandoMel()||puedeTocar(), tipo:st.kind }, k=JSON.stringify(e);
    if(k!==ultimoAviso){ ultimoAviso=k; opciones.alCambiar(e); }
  }
  function renderButtons(){
    renderGuide(); avisar();
    if(st.kind==='sing') return;
    $('newBtn').textContent = st.kind==='drill' && drillRun.n<10 ? 'siguiente' : st.checked ? 'otra' : 'nueva';
    $('clearBtn').disabled = st.checked || !st.notes.some(n=>isOpen(n)&&n.answer!==null);
    const cb=$('checkBtn'); cb.hidden = st.checked;
    cb.disabled = !st.notes.some(n=>isOpen(n));
    $('newBtn').className = 'ks-boton' + (st.checked?' ks-boton--principal':'');
    $('pending').hidden = !st.pending;
  }
  function renderResult(){
    const r=$('result');
    if(!st.checked){ r.hidden=true; return; }
    const scored=st.notes.map((n,i)=>({n,i})).filter(x=>isOpen(x.n));
    const bad=scored.filter(x=>x.n.answer!==mod(x.n.p,7)), ok=scored.length-bad.length;
    const pct = scored.length ? Math.round(ok/scored.length*100) : 100;
    const chip=(d,cls='')=>`<span class="ko-ficha ${cls}" style="${cv(d)}">${L()[d]}</span>`;
    let html=`<div class="ko-resultado__cabeza"><span class="ko-resultado__nota">${ok}/${scored.length}</span><span class="ko-resultado__pct">${pct} %</span>`;
    if(st.kind==='drill'){ const pc2=drillRun.tot?Math.round(drillRun.ok/drillRun.tot*100):0; html+=`<span class="ko-resultado__pct">· serie ${drillRun.n}/10 · ${pc2} %</span>`; }
    if(!bad.length) html+=`<span class="ko-resultado__remate">Limpio. Otra.</span>`;
    html+='</div>';
    if(bad.length){
      html+='<ol class="ko-errores">';
      bad.forEach(({n,i})=>{
        const deg=mod(n.p,7);
        html+=`<li style="--i:${bad.findIndex(x=>x.i===i)}"><span class="ko-errores__donde">c.${n.bar+1}</span>`+
          `<span class="ko-errores__par">${n.answer===null?'<span class="ko-ficha ko-ficha--vacia">–</span>':chip(n.answer,'ko-ficha--mal')}<span class="ko-errores__flecha">→</span><span class="ko-sticker ko-sticker--suelto" style="${cv(deg)}"><small>era</small>${L()[deg]}</span></span>`+
          `<span class="ko-errores__nombre">${n.answer===null?'':NM(n.answer)+' → '}${NM(deg)}</span>`+
          `<button type="button" class="ks-icono-boton ko-errores__oir" data-cmp="${i}" aria-label="Comparar lo que pusiste con lo que era">${PLAY_ICON}</button></li>`;
      });
      html+='</ol>';
    }
    r.innerHTML=html; r.hidden=false;
    r.querySelectorAll('[data-cmp]').forEach(btn=>btn.addEventListener('click',()=>playCompare(+btn.dataset.cmp)));
  }
  function renderStats(){
    const sts=S(), ch=kind==='chords', lab = i => ch ? ROMAN[i] : i+1;
    $('statTitle').textContent = 'Tu oído';
    $('degTitle').textContent = ch ? 'acierto por acorde' : 'acierto por grado';
    $('streakNow').textContent=sts.streak;
    $('kRounds').textContent=sts.rounds;
    $('kAcc').textContent = sts.notes ? Math.round(sts.correct/sts.notes*100)+'%' : '–';
    const db=$('degbars'); db.innerHTML='';
    sts.deg.forEach((d,i)=>{
      const pct = d.s ? Math.round(d.c/d.s*100) : null;
      const col=document.createElement('div'); col.className='ko-eq__banda'; setC(col,i);
      col.innerHTML=`<span class="ko-eq__valor">${pct===null?'–':pct}</span><span class="ko-eq__riel"><i style="height:${pct??0}%"></i></span><span class="ko-eq__chip">${lab(i)}</span>`;
      col.title = pct===null ? 'Aún sin datos' : `${pct} % de ${d.s}`;
      db.append(col);
    });
    const c=$('conf'); c.innerHTML='';
    const top=Object.entries(sts.conf).sort((a,b)=>b[1]-a[1]).slice(0,3);
    if(!top.length){ c.innerHTML=`<li><span>Cuando falles, aquí sale qué ${ch?'acordes':'grados'} mezclas.</span></li>`; return; }
    top.forEach(([k,v])=>{ const [t,a]=k.split('>'); const li=document.createElement('li');
      li.innerHTML=`<span>Suena <b>${lab(+t)}</b>, escribes <b>${lab(+a)}</b></span><span>${v} ${v===1?'vez':'veces'}</span>`; c.append(li); });
  }
  /* Con receta solo se tocan el tono, el sonido y el contorno: lo demás es el ejercicio. */
  function pedalesVisibles(){
    const quita = kind==='sing' ? ['bars','motion','rhythm','reveal','listens','accomp','context','echo','contour','tempo']
      : kind==='chords' ? ['motion','rhythm','accomp','contour','focus'] : kind==='drill' ? ['bars','motion','rhythm','reveal','listens','accomp','context'] : [];
    const deja = libre ? null : ['key','tempo','timbre','accomp','context','echo','contour'];
    return PEDALES.map(p=>({...p, campos:p.campos.filter(c=>!quita.includes(c.id) && (!deja || deja.includes(c.id)))})).filter(p=>p.campos.length);
  }
  function renderSettings(){
    const box=$('settings'); box.innerHTML='';
    pedalesVisibles().forEach(p=>{
      const ped=document.createElement('section'); ped.className='ks-pedal'; ped.style.setProperty('--p',p.color);
      ped.innerHTML=`<div class="ks-pedal__cabeza"><div><span class="ks-pedal__nombre">${p.nombre}</span><span class="ks-pedal__sub">${p.sub.toLowerCase()}</span></div></div>`;
      p.campos.forEach(s=>{
        const f=document.createElement('div'); f.className='ko-campo';
        if(s.type==='select'){
          f.innerHTML=`<label class="ks-rot" for="ko-${s.id}">${s.label.toLowerCase()}</label><select class="ks-campo ko-select" id="ko-${s.id}">${s.options.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>`;
          const sel=f.querySelector('select'); sel.value=String(cfg[s.id]); sel.addEventListener('change',()=>setCfg(s.id,sel.value));
        } else if(s.type==='seg'){
          f.innerHTML=`<span class="ks-rot">${s.label.toLowerCase()}</span><div class="ks-seg" role="group" aria-label="${s.label}">`+
            s.options.map(([v,l])=>`<button type="button" class="ks-opcion" aria-pressed="${String(cfg[s.id])===String(v)}" data-v="${v}">${l.toLowerCase()}</button>`).join('')+`</div>`;
          f.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{ setCfg(s.id,b.dataset.v); f.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); }));
        } else {
          f.className='ks-interruptor-fila';
          f.innerHTML=`<button type="button" role="switch" aria-checked="${!!cfg[s.id]}" class="ks-interruptor-fila__boton"><span>${s.id==='context'&&kind!=='sing'?s.label:s.label.toLowerCase()}</span><span class="ks-interruptor" aria-hidden="true"></span></button>`;
          const bt=f.querySelector('button'); bt.addEventListener('click',()=>{ setCfg(s.id,!cfg[s.id]); bt.setAttribute('aria-checked',String(!!cfg[s.id])); });
        }
        ped.append(f);
      });
      box.append(ped);
    });
    if(window.KharoMov) box.querySelectorAll('.ks-seg').forEach(window.KharoMov.deslizar);
  }
  function guardarCfg(id){
    if(libre){ store.set('cfg',cfg); return; }
    if(id && PERSONALES.includes(id)) store.set('personal',Object.assign(store.get('personal',{}),{[id]:cfg[id]}));
  }
  function setCfg(id,v){
    const d=DEFAULTS[id];
    cfg[id] = typeof d==='number' ? Number(v) : typeof d==='boolean' ? !!v : v;
    guardarCfg(id);
    if(!LIVE.includes(id)) st.pending=true;
    if(kind==='sing'){ renderAll(); return; }
    if(id==='tempo') renderHead();
    renderScore(); renderButtons();
  }

  /* ---------- interacción ---------- */
  function onSlot(i){
    const n=st.notes[i]; st.cursor=i;
    if(st.checked && !n.revealed && n.answer!==mod(n.p,7)){ playCompare(i); return; }
    if(st.checked || n.revealed){ playSingle(n.p); return; }
    st.sel=i; renderScore(); renderPad();
  }
  function answer(deg){
    if(st.checked || st.sel===null || !enPool(cfg,deg)) return;
    const n=st.notes[st.sel]; if(n.revealed) return;
    n.answer=deg; st.recien=st.sel;
    if(cfg.echo){ playFree(isCh() ? deg : n.p-mod(n.p,7)+deg, isCh()); }
    const nx=nextOpen(st.sel,true); if(nx!==null) st.sel=nx;
    renderScore(); renderPad(); renderButtons(); st.recien=null;
  }
  function clearAnswers(){ st.notes.forEach(n=>{ if(isOpen(n)) n.answer=null; }); st.sel=nextOpen(-1); renderAll(); }
  function check(){
    if(st.checked) return;
    st.checked=true;
    const sts=S();
    const scored=st.notes.filter(isOpen); let ok=0;
    scored.forEach(n=>{
      const deg=mod(n.p,7); sts.deg[deg].s++;
      if(n.answer===deg){ ok++; sts.deg[deg].c++; }
      else if(n.answer!==null){ const k=`${deg}>${n.answer}`; sts.conf[k]=(sts.conf[k]||0)+1; }
    });
    if(scored.length){
      sts.rounds++; sts.notes+=scored.length; sts.correct+=ok;
      if(ok===scored.length){ sts.streak++; sts.best=Math.max(sts.best,sts.streak); } else sts.streak=0;
      saveS();
    }
    if(st.kind==='drill'){ drillRun.n++; drillRun.ok+=ok; drillRun.tot+=scored.length; }
    renderAll(); renderStats();
    if(opciones.alComprobar && scored.length) opciones.alComprobar({ ok, total:scored.length, pct:Math.round(ok/scored.length*100), serie: st.kind==='drill' ? {...drillRun} : null });
    const r=$('result'); if(r && !r.hidden) requestAnimationFrame(()=>{ if(vivo) r.scrollIntoView({block:'nearest',behavior:'smooth'}); });
  }

  /* ---------- audio ---------- */
  function whenAudio(fn){
    audio();
    if(ctx.state==='running'){ hideAudioWarn(); fn(); return; }
    let done=false;
    const go=()=>{ if(done||!vivo) return; if(ctx.state==='running'){ done=true; hideAudioWarn(); fn(); } };
    ctx.resume().then(go).catch(()=>{});
    later(()=>{ go(); if(!done) showAudioWarn(); },700);
  }
  function showAudioWarn(){ $('audioWarn').hidden=false; }
  function hideAudioWarn(){ $('audioWarn').hidden=true; }
  function newSession(k){
    stopSession();
    const g=ctx.createGain(); g.connect(master);
    session={g,oscs:[],kind:k,phase:null}; return session;
  }
  function stopSession(){
    cancelAnimationFrame(raf);
    if(!session) return;
    const s=session; session=null;
    const t=ctx.currentTime; s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(s.g.gain.value,t); s.g.gain.linearRampToValueAtTime(0,t+.06);
    setTimeout(()=>{ s.oscs.forEach(o=>{ try{o.stop();}catch(e){} }); s.g.disconnect(); },140);
    if(vivo){ $('ctxVis').hidden=true; if(st){ st.playing=null; renderScore(); renderButtons(); } }
  }
  const instFor = k => cfg.timbre==='synth' ? null : k==='mel' ? cfg.timbre : k==='bass' ? 'bass' : 'piano';
  function keysFor(P){
    const need=new Set();
    for(const x of P.ev){ const name=instFor(x.k); if(!name) continue;
      (Array.isArray(x.m)?x.m:[x.m]).forEach(m=>need.add(name+':'+nearest(INST[name],fit(name,m)))); }
    return [...need];
  }
  function prepare(P, quiet){
    if(!ctx) return Promise.resolve();
    const miss=keysFor(P).filter(k=>!bufs.has(k));
    if(!miss.length) return Promise.resolve();
    if(!quiet && session){ session.phase='Cargando sonidos…'; renderGuide(); }
    const all=Promise.allSettled(miss.map(loadSample));
    return Promise.race([all,new Promise(r=>setTimeout(r,6000))]).then(()=>{
      if(!quiet) samplesFailed = miss.some(k=>!bufs.has(k));
    });
  }
  function samp(s,name,m,t,d,vel){
    const I=INST[name]; m=fit(name,m); const n=nearest(I,m), buf=bufs.get(name+':'+n); if(!buf) return false;
    const src=ctx.createBufferSource(); src.buffer=buf; src.playbackRate.value=Math.pow(2,(m-n)/12);
    const g=ctx.createGain(); src.connect(g); g.connect(s.g);
    const off=t+Math.max(.06,d), end=off+I.rel, v=vel*I.vel;
    g.gain.setValueAtTime(v,t); g.gain.setValueAtTime(v,off); g.gain.exponentialRampToValueAtTime(.0001,end);
    src.start(t); src.stop(end+.02); s.oscs.push(src); return true;
  }
  function osc(s,type,f,t,end){ const o=ctx.createOscillator(); o.type=type; o.frequency.value=f; o.start(t); o.stop(end); s.oscs.push(o); return o; }
  function synthVoice(s,midi,t,dur,vel=.3){
    const f=mtof(midi), out=ctx.createGain(), G=out.gain; out.connect(s.g);
    const end=t+Math.min(1.6,.6+dur);
    const a=osc(s,'sine',f,t,end), b=osc(s,'sine',f*3.98,t,t+.15), gb=ctx.createGain();
    gb.gain.setValueAtTime(vel*.5,t); gb.gain.exponentialRampToValueAtTime(.0001,t+.12);
    a.connect(out); b.connect(gb); gb.connect(out);
    G.setValueAtTime(.0001,t); G.exponentialRampToValueAtTime(vel,t+.005); G.exponentialRampToValueAtTime(.0001,end);
  }
  function synthPad(s,midis,t,dur,lvl=.032){
    const out=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=1150; lp.connect(out); out.connect(s.g);
    const end=t+dur+.4;
    midis.forEach(m=>[-6,6].forEach(dt=>{ const o=osc(s,'triangle',mtof(m),t,end); o.detune.value=dt; o.connect(lp); }));
    const G=out.gain; G.setValueAtTime(0,t); G.linearRampToValueAtTime(lvl,t+.1); G.setValueAtTime(lvl,t+Math.max(.11,dur-.05)); G.linearRampToValueAtTime(0,end);
  }
  function synthBass(s,midi,t,dur){
    const o=osc(s,'triangle',mtof(midi),t,t+dur+.25), g=ctx.createGain(); o.connect(g); g.connect(s.g);
    g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.17,t+.01); g.gain.exponentialRampToValueAtTime(.06,t+Math.min(.6,dur*.8)); g.gain.exponentialRampToValueAtTime(.0001,t+dur+.22);
  }

  /* --- el plan: una lista de eventos con tiempos relativos --- */
  const melMidi = p => st.tonic + semis(p, st.M.scale);
  function chordMidis(root){ return [0,2,4].map(k=>{ let m=st.tonic-12+semis(root+k,st.M.scale); while(m>st.tonic-3) m-=12; while(m<st.tonic-15) m+=12; return m; }); }
  function bassMidi(root){ let m=st.tonic-24+st.M.scale[root]; while(m>st.tonic-14) m-=12; return m; }
  const CTX_SEMIS = { major:[[2,5,9],[7,11,14],[0,4,7]], minor:[[2,5,8],[7,11,14],[0,3,7]] }; CTX_SEMIS.minorH=CTX_SEMIS.minor;
  function voiceLead(ofs){ return ofs.map(o=>{ let m=st.tonic-12+o; while(m>st.tonic-3) m-=12; while(m<st.tonic-15) m+=12; return m; }); }
  function bassSemi(o){ let m=st.tonic-24+o; while(m>st.tonic-14) m-=12; return m; }
  const newPlan = () => ({ev:[],phases:[],sched:[],vis:[],end:0,ctxEnd:0});
  const CTX_INFO = {
    major:[{name:'ii',deg:1,tones:'2 · 4 · 6'},{name:'V',deg:4,tones:'5 · 7 · 2'},{name:'I',deg:0,tones:'1 · 3 · 5'}],
    minor:[{name:'ii°',deg:1,tones:'2 · 4 · ♭6'},{name:'V',deg:4,tones:'5 · 7 · 2'},{name:'i',deg:0,tones:'1 · ♭3 · 5'}]
  };
  CTX_INFO.minorH = CTX_INFO.minor;
  const SCALE_SEQ=[0,1,2,3,4,5,6,5,4,3,2,1,0];
  function buildCtxVis(P){
    const ch=$('cvChords'), sc=$('cvScale'); ch.innerHTML=''; sc.innerHTML='';
    const chips=st.M.labels.map((l,d)=>{ const el=document.createElement('span'); el.className='ko-cv-nota'; setC(el,d); el.textContent=l; sc.append(el); return el; });
    P.vis.forEach(v=>{
      if(v.kind==='chord'){
        const c=CTX_INFO[st.mode][v.idx], el=document.createElement('span');
        el.className='ko-cv-acorde'; setC(el,c.deg);
        el.innerHTML=`<b>${c.name}</b><small>grado ${c.deg+1}</small><i>${c.tones}</i>`;
        ch.append(el);
        if(v.idx<2){ const ar=document.createElement('span'); ar.className='ko-cv-flecha'; ar.textContent='→'; ch.append(ar); }
        v.el=el;
      } else v.el=chips[SCALE_SEQ[v.idx]];
    });
  }
  function planContext(P,t0){
    const q=60/cfg.tempo; let t=t0;
    P.phases.push({t,label:'Contexto '+(st.mode!=='major'?'ii°–V–i':'ii–V–I')});
    CTX_SEMIS[st.mode].forEach((c,k)=>{
      const d=k===2?q*3:q*2;
      P.ev.push({k:'chord',m:voiceLead(c),t,d,v:1.8}); P.ev.push({k:'bass',m:bassSemi(c[0]),t,d,v:1});
      P.vis.push({kind:'chord',idx:k,t,end:t+d});
      if(k===2) P.ev.push({k:'mel',m:st.tonic,t,d:d*.9,v:.8});
      t+=d;
    });
    t+=q;
    P.phases.push({t,label:'Escala'});
    SCALE_SEQ.forEach((p,i,a)=>{ const d=i===a.length-1?q*1.5:q/2; P.ev.push({k:'mel',m:melMidi(p),t,d:d*.95,v:.85}); P.vis.push({kind:'scale',idx:i,t,end:t+d}); t+=d; });
    P.ctxEnd=t+q;
    return t+q*2;
  }
  function planPass(P,t0,label){
    const e=30/cfg.tempo;
    P.phases.push({t:t0,label});
    if(st.kind==='chords'){
      st.notes.forEach((n,i)=>{ const t=t0+n.start*e, d=n.dur*e; P.ev.push({k:'chord',m:chordMidis(n.p),t,d:d*.96,v:2.6}); P.ev.push({k:'bass',m:bassMidi(n.p),t,d,v:1}); P.sched.push({i,t,end:t+d}); });
      return t0+st.bars*8*e;
    }
    if(cfg.accomp && st.kind==='mel') st.prog.forEach((segs,b)=>segs.forEach((sg,k)=>{
      const a=b*8+sg.at, z=k+1<segs.length ? b*8+segs[k+1].at : (b+1)*8;
      P.ev.push({k:'chord',m:chordMidis(sg.root),t:t0+a*e,d:(z-a)*e,v:1}); P.ev.push({k:'bass',m:bassMidi(sg.root),t:t0+a*e,d:(z-a)*e,v:.8});
    }));
    st.notes.forEach((n,i)=>{ const t=t0+n.start*e; P.ev.push({k:'mel',m:melMidi(n.p),t,d:n.dur*e*.95,v:1}); P.sched.push({i,t,end:t+n.dur*e}); });
    return t0+st.bars*8*e;
  }
  function planMelody(first){
    const P=newPlan(), q=60/cfg.tempo; let t=0;
    if(st.kind==='drill'){
      P.phases.push({t:0,label:'Tónica'});
      P.ev.push({k:'chord',m:voiceLead(CTX_SEMIS[st.mode][2]),t:0,d:q*2,v:1.6}); P.ev.push({k:'bass',m:bassSemi(0),t:0,d:q*2,v:1}); P.ev.push({k:'mel',m:st.tonic,t:0,d:q*1.8,v:.8});
      t=planPass(P,q*3,'Ejercicio'); P.end=t+.3; return P;
    }
    const w=W();
    if(first && cfg.context) t=planContext(P,0);
    t=planPass(P,t, first ? `${cap(w.thing)} 1/2` : cap(w.thing));
    if(first){ t+=q*3; P.phases.push({t:t-q*3+.3,label:'Pausa'}); t=planPass(P,t,`${cap(w.thing)} 2/2`); }
    P.end=t+.3; return P;
  }
  function realize(s,P,t0){
    for(const x of P.ev){
      const t=t0+x.t, name=instFor(x.k);
      if(x.k==='chord'){ let ok=!!name; if(ok) x.m.forEach(m=>{ ok = samp(s,name,m,t,x.d,.2*x.v) && ok; }); if(!ok) synthPad(s,x.m,t,x.d,.032*x.v); }
      else if(x.k==='bass'){ if(!(name && samp(s,name,x.m,t,x.d,.6*x.v))) synthBass(s,x.m,t,x.d); }
      else { if(!(name && samp(s,name,x.m,t,x.d,.55*x.v))) synthVoice(s,x.m,t,x.d,.3*x.v); }
    }
  }
  function run(k,P,before){
    const s=newSession(k); renderButtons();
    prepare(P).then(()=>{
      if(session!==s || !vivo) return;
      if(before) before();
      const t0=ctx.currentTime+.08; realize(s,P,t0);
      if(P.vis.length) buildCtxVis(P);
      follow(s,P,t0);
    });
  }
  function playMelody(){
    if(session && session.kind==='melody'){ stopSession(); return; }
    if(!st.checked && !st.unlimited && st.listensLeft<=0) return;
    const first=!st.heard;
    whenAudio(()=>run('melody',planMelody(first),()=>{
      if(!st.checked && !st.unlimited) st.listensLeft=Math.max(0,st.listensLeft-1);
      st.heard=true; renderHead(); renderButtons();
    }));
  }
  function planRange(i0,i1,label){
    const P=newPlan(), e=30/cfg.tempo, N=st.notes, u0=N[i0].start, u1=N[i1].start+N[i1].dur;
    P.phases.push({t:0,label});
    if(isCh()){
      for(let i=i0;i<=i1;i++){ const n=N[i], t=(n.start-u0)*e, d=n.dur*e; P.ev.push({k:'chord',m:chordMidis(n.p),t,d:d*.96,v:2.6}); P.ev.push({k:'bass',m:bassMidi(n.p),t,d,v:1}); P.sched.push({i,t,end:t+d}); }
    } else {
      if(cfg.accomp && st.kind==='mel') st.prog.forEach((segs,b)=>segs.forEach((sg,k)=>{
        const a=b*8+sg.at, z=k+1<segs.length?b*8+segs[k+1].at:(b+1)*8, s0=Math.max(a,u0), s1=Math.min(z,u1);
        if(s1>s0){ const t=(s0-u0)*e, d=(s1-s0)*e; P.ev.push({k:'chord',m:chordMidis(sg.root),t,d,v:1}); P.ev.push({k:'bass',m:bassMidi(sg.root),t,d,v:.8}); }
      }));
      for(let i=i0;i<=i1;i++){ const n=N[i], t=(n.start-u0)*e; P.ev.push({k:'mel',m:melMidi(n.p),t,d:n.dur*e*.95,v:1}); P.sched.push({i,t,end:t+n.dur*e}); }
    }
    P.end=(u1-u0)*e+.3; return P;
  }
  function playPart(i0,i1,label){
    if(!st.notes.length) return;
    whenAudio(()=>run('melody',planRange(i0,i1,label),()=>{ st.heard=true; renderButtons(); }));
  }
  function playBar(b){
    const idx=st.notes.map((n,i)=>n.bar===b?i:-1).filter(i=>i>=0);
    if(idx.length) playPart(idx[0],idx[idx.length-1],`Compás ${b+1}`);
  }
  function playFrom(){
    const i = st.sel ?? st.cursor ?? 0;
    playPart(i, st.notes.length-1, `Desde ${i+1}`);
  }
  function playFree(p, chord){
    whenAudio(()=>{
      const P=newPlan();
      if(chord){ const r=mod(p,7); P.ev.push({k:'chord',m:chordMidis(r),t:0,d:1,v:2.2}); P.ev.push({k:'bass',m:bassMidi(r),t:0,d:1,v:.8}); }
      else P.ev.push({k:'mel',m:melMidi(p),t:0,d:.9,v:1});
      prepare(P,true).then(()=>{ if(!vivo) return; const g=ctx.createGain(); g.connect(master); realize({g,oscs:[]},P,ctx.currentTime+.01); setTimeout(()=>g.disconnect(),3500); });
    });
  }
  function playReference(){ whenAudio(()=>{ const P=newPlan(); P.end=planContext(P,0); run('ref',P); }); }
  function playSingle(p){ whenAudio(()=>{ const P=newPlan();
    if(isCh()){ const r=mod(p,7); P.ev.push({k:'chord',m:chordMidis(r),t:0,d:1.1,v:2.6}); P.ev.push({k:'bass',m:bassMidi(r),t:0,d:1.1,v:1}); P.end=1.5; }
    else { P.ev.push({k:'mel',m:melMidi(p),t:0,d:.6,v:1}); P.end=.9; }
    run('single',P); }); }
  function playCompare(i){
    const n=st.notes[i], deg=mod(n.p,7);
    if(isCh()){
      whenAudio(()=>{
        const P=newPlan(), ch=(r,t,d)=>{ P.ev.push({k:'chord',m:chordMidis(r),t,d,v:2.6}); P.ev.push({k:'bass',m:bassMidi(r),t,d,v:1}); };
        if(n.answer===null){ P.phases.push({t:0,label:`Era ${L()[deg]} (${NM(deg)})`}); ch(deg,0,1.2); P.sched.push({i,t:0,end:1.2}); P.end=1.6; }
        else {
          P.phases.push({t:0,label:`Tú: ${L()[n.answer]} (${NM(n.answer)})`}); ch(n.answer,0,1.1);
          P.phases.push({t:1.4,label:`Era: ${L()[deg]} (${NM(deg)})`}); ch(deg,1.4,1.2); P.sched.push({i,t:1.4,end:2.6}); P.end=3;
        }
        run('single',P);
      });
      return;
    }
    whenAudio(()=>{
      const P=newPlan();
      if(n.answer===null){
        P.phases.push({t:0,label:`Era: ${st.M.labels[deg]}`});
        P.ev.push({k:'chord',m:voiceLead(CTX_SEMIS[st.mode][2]),t:0,d:1.2,v:.9});
        P.ev.push({k:'mel',m:melMidi(n.p),t:0,d:1,v:1}); P.sched.push({i,t:0,end:1}); P.end=1.4;
      } else {
        let diff=mod(deg-n.answer,7); if(diff>3) diff-=7;
        const pa=n.p-diff;
        P.ev.push({k:'chord',m:voiceLead(CTX_SEMIS[st.mode][2]),t:0,d:2.3,v:.9});
        P.phases.push({t:0,label:`Tú: ${st.M.labels[n.answer]}`});
        P.ev.push({k:'mel',m:melMidi(pa),t:0,d:.9,v:1});
        P.phases.push({t:1.15,label:`Era: ${st.M.labels[deg]}`});
        P.ev.push({k:'mel',m:melMidi(n.p),t:1.15,d:1,v:1}); P.sched.push({i,t:1.15,end:2.2}); P.end=2.6;
      }
      run('single',P);
    });
  }
  /* El reloj es el del AudioContext; la pantalla sólo lo sigue. */
  function follow(s, P, t0){
    cancelAnimationFrame(raf);
    const tick=()=>{
      if(session!==s || !vivo) return;
      const rel=ctx.currentTime-t0; let act=null, ph=null;
      for(const x of P.sched) if(rel>=x.t && rel<x.end) act=x.i;
      for(const x of P.phases) if(rel>=x.t-.02) ph=x.label;
      if(ph!==s.phase){ s.phase=ph; renderGuide(); }
      if(P.vis.length){
        const box=$('ctxVis'), show=rel<P.ctxEnd; if(box.hidden===show){ box.hidden=!show; if(show) $('work').scrollTop=0; }
        const on=new Set(); for(const v of P.vis) if(rel>=v.t&&rel<v.end) on.add(v.el);
        for(const v of P.vis){ v.el.classList.toggle('is-on',on.has(v.el)); if(v.kind==='chord') v.el.classList.toggle('is-paso',rel>=v.end); }
      }
      if(act!==st.playing){
        $$('.ko-casilla.is-suena').forEach(el=>el.classList.remove('is-suena'));
        if(act!==null){ const el=raiz.querySelector(`.ko-casilla[data-i="${act}"]`); if(el) el.classList.add('is-suena'); }
        st.playing=act;
      }
      if(rel<P.end) raf=requestAnimationFrame(tick);
      else { session=null; st.playing=null; muteUntil=performance.now()+450; $('ctxVis').hidden=true; $$('.ko-casilla.is-suena').forEach(el=>el.classList.remove('is-suena')); renderButtons(); }
    };
    raf=requestAnimationFrame(tick);
  }

  /* ---------- cantar ---------- */
  let mic=null, micBlocked=false, muteUntil=0;
  const sing={target:0, holdMs:0, last:0, done:false, hinted:false, timer:0};
  const HOLD_MS=700;
  function newSingTarget(play){
    const w = hasData() ? weakness() : ONES;
    sing.target = wpick([0,1,2,3,4,5,6].filter(d=>d!==sing.target).map(d=>[d,w[d]]));
    sing.holdMs=0; sing.done=false; sing.hinted=false;
    if(st && st.kind==='sing') renderSing();
    if(play) playTonicCue();
  }
  function playTonicCue(){
    if(!st) return;
    whenAudio(()=>{
      const P=newPlan(), q=.5;
      P.phases.push({t:0,label:'Tónica'});
      P.ev.push({k:'chord',m:voiceLead(CTX_SEMIS[st.mode][2]),t:0,d:q*3,v:1.6}); P.ev.push({k:'bass',m:bassSemi(0),t:0,d:q*3,v:1}); P.ev.push({k:'mel',m:st.tonic,t:0,d:q*2.6,v:.9});
      P.end=q*3+.2; run('single',P);
    });
  }
  function playSingTarget(){
    whenAudio(()=>{
      const P=newPlan(), t=sing.target;
      P.ev.push({k:'chord',m:voiceLead(CTX_SEMIS[st.mode][2]),t:0,d:1.4,v:.9});
      P.ev.push({k:'mel',m:melMidi(t),t:0,d:1.2,v:1}); P.end=1.6; run('single',P);
    });
    sing.hinted=true; renderSing();
  }
  function singResult(ok){
    singStats.tries++;
    if(ok){ singStats.ok++; singStats.streak++; } else singStats.streak=0;
    store.set('cantar',singStats);
    if(ok && singStats.streak && singStats.streak%10===0 && opciones.alComprobar) opciones.alComprobar({ ok:10, total:10, pct:100, serie:{ n:10, ok:10, tot:10 } });
  }
  function singSuccess(){
    sing.done=true; singResult(true); renderSing();
    const c=$('singChip'); c.classList.remove('is-bien'); void c.offsetWidth; c.classList.add('is-bien');
    clearTimeout(sing.timer); sing.timer=later(()=>{ if(kind==='sing') newSingTarget(true); },1200);
  }
  function skipSing(){ if(!sing.done) singResult(false); clearTimeout(sing.timer); newSingTarget(true); }
  function renderSing(){
    if(!st || st.kind!=='sing') return;
    const t=sing.target, chip=$('singChip');
    chip.textContent=st.M.labels[t]; setC(chip,t);
    $('singName').textContent=`${noteName(t)} · ${st.M.ints[t].toLowerCase()}`;
    const strip=$('singStrip');
    if(strip.children.length!==7 || strip.dataset.mode!==st.mode){
      strip.innerHTML=''; strip.dataset.mode=st.mode;
      st.M.labels.forEach((l,d)=>{ const sp=document.createElement('span'); sp.textContent=l; setC(sp,d); strip.append(sp); });
    }
    [...strip.children].forEach((sp,d)=>sp.classList.toggle('is-meta',d===t));
    const mb=$('micBtn'); mb.textContent = mic ? 'apagar el micro' : micBlocked ? 'sin micrófono' : 'micrófono'; mb.disabled = micBlocked && !mic;
    mb.className = 'ks-boton' + (mic||micBlocked ? '' : ' ks-boton--principal'); avisar();
    if(!mic){ $('singRead').textContent = micBlocked ? 'Canta y pulsa «Oír la nota» para comparar' : 'Enciende el micrófono o canta y compara'; $('singNeedle').classList.remove('is-on'); [...strip.children].forEach(sp=>sp.classList.remove('is-ahora')); $('singHold').style.width='0'; }
    $('selfEval').hidden = !( !mic && sing.hinted && !sing.done );
    $('sgOk').textContent=singStats.ok; $('sgStreak').textContent=singStats.streak; $('sgTries').textContent=singStats.tries;
  }
  function showRead(r, msg){
    const strip=$('singStrip'), nd=$('singNeedle');
    [...strip.children].forEach((sp,d)=>sp.classList.toggle('is-ahora', !!r && r.inScale && d===r.d));
    $('singHold').style.width = Math.min(100, sing.holdMs/HOLD_MS*100)+'%';
    if(!r){ nd.classList.remove('is-on'); $('singRead').textContent = sing.done ? '¡Eso! Ese era.' : (msg||'Canta…'); return; }
    nd.classList.add('is-on'); nd.style.left = (50+Math.max(-50,Math.min(50,r.cents)))+'%';
    $('singRead').textContent = sing.done ? '¡Eso! Ese era.' : r.inScale
      ? `Cantas el ${st.M.labels[r.d]} (${noteName(r.d)}) ${r.cents>0?'+':''}${r.cents}¢${r.d===sing.target ? (Math.abs(r.cents)<=35?' · ¡sostenlo!':' · casi, afina') : ''}`
      : 'Entre dos grados (fuera de la escala)';
  }
  function detectPitch(buf, sr){
    const N=buf.length; let r0=0; for(let i=0;i<N;i++) r0+=buf[i]*buf[i];
    if(Math.sqrt(r0/N)<0.012) return null;
    const minLag=Math.floor(sr/1000), maxLag=Math.floor(sr/70), corr=new Float32Array(maxLag+2);
    let max=0;
    for(let lag=minLag;lag<=maxLag+1;lag++){ let s=0; for(let i=0;i<N-lag;i++) s+=buf[i]*buf[i+lag]; corr[lag]=s*N/(N-lag); if(lag<=maxLag && s>max) max=corr[lag]; }
    if(max < r0*0.45) return null;
    let lag=-1; for(let l=minLag+1;l<maxLag;l++){ if(corr[l]>0.9*max && corr[l]>=corr[l-1] && corr[l]>=corr[l+1]){ lag=l; break; } }
    if(lag<0) return null;
    const a=corr[lag-1], b=corr[lag], c=corr[lag+1], den=a-2*b+c, sh = den ? (a-c)/(2*den) : 0;
    return sr/(lag+sh);
  }
  function micTick(){
    if(!mic || kind!=='sing' || !st || st.kind!=='sing') return;
    const now=performance.now(), dt=Math.min(200, now-(sing.last||now)); sing.last=now;
    if(sing.done) return;
    if(session || now<muteUntil){ showRead(null,'…'); return; }
    mic.an.getFloatTimeDomainData(mic.buf);
    const f=detectPitch(mic.buf, ctx.sampleRate);
    if(!f){ sing.holdMs=Math.max(0,sing.holdMs-dt*2); showRead(null); return; }
    const rel=mod(69+12*Math.log2(f/440)-st.tonic,12);
    let bd=0, bx=99; st.M.scale.forEach((sc,d)=>{ let x=rel-sc; if(x>6) x-=12; if(x<-6) x+=12; if(Math.abs(x)<Math.abs(bx)){ bx=x; bd=d; } });
    const cents=Math.round(bx*100), inScale=Math.abs(cents)<=50;
    const hit = inScale && bd===sing.target && Math.abs(cents)<=35;
    sing.holdMs = hit ? sing.holdMs+dt : Math.max(0,sing.holdMs-dt*1.5);
    showRead({d:bd,cents,inScale});
    if(sing.holdMs>=HOLD_MS) singSuccess();
  }
  async function startMic(){
    if(mic){ stopMic(); return; }
    audio();
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ micFail('Aquí no hay micrófono disponible (hace falta http o https).'); return; }
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(!vivo){ stream.getTracks().forEach(t=>t.stop()); return; }
      const src=ctx.createMediaStreamSource(stream), an=ctx.createAnalyser(); an.fftSize=2048; src.connect(an);
      mic={stream,src,an,buf:new Float32Array(2048),timer:setInterval(micTick,50)};
      $('micNote').hidden=true; renderSing();
    }catch(err){
      micFail(err && (err.name==='NotAllowedError'||err.name==='SecurityError') ? 'El navegador bloqueó el micrófono.' : 'No se pudo abrir el micrófono.');
    }
  }
  function stopMic(){ if(!mic) return; clearInterval(mic.timer); try{ mic.src.disconnect(); }catch(e){} mic.stream.getTracks().forEach(t=>t.stop()); mic=null; if(vivo) renderSing(); }
  function micFail(msg){ micBlocked=true; const n=$('micNote'); n.hidden=false; n.textContent=msg; renderSing(); }

  /* ---------- eventos ---------- */
  function toggleSide(open){
    const side=$('side'), show = open===undefined ? side.hidden : open;
    side.hidden=!show; return show;
  }
  $('micBtn').addEventListener('click',startMic);
  $('singTonic').addEventListener('click',playTonicCue);
  $('singHint').addEventListener('click',playSingTarget);
  $('singNext').addEventListener('click',skipSing);
  const autoeval = ok => { if(sing.done) return; sing.done=true; singResult(ok); renderSing(); clearTimeout(sing.timer); sing.timer=later(()=>newSingTarget(true),500); };
  $('seYes').addEventListener('click',()=>autoeval(true));
  $('seNo').addEventListener('click',()=>autoeval(false));
  $('pianoFab').addEventListener('click',()=>toggleMiniPiano());
  $('mpClose').addEventListener('click',()=>{ toggleMiniPiano(false); $('pianoFab').focus(); });
  $('refBtn').addEventListener('click',playReference);
  $('fromBtn').addEventListener('click',playFrom);
  $('clearBtn').addEventListener('click',clearAnswers);
  $('checkBtn').addEventListener('click',check);
  $('newBtn').addEventListener('click',newRound);
  $$('[data-preset]').forEach(b=>b.addEventListener('click',()=>{
    Object.assign(cfg,PRESETS[b.dataset.preset]); guardarCfg();
    $$('[data-preset]').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); renderSettings(); newRound();
  }));
  let armed=null;
  $('resetStats').addEventListener('click',e=>{
    const b=e.currentTarget;
    if(!armed){ b.textContent='pulsa otra vez'; b.classList.add('is-armado'); armed=later(()=>{ armed=null; b.textContent='borrar historial'; b.classList.remove('is-armado'); },3000); return; }
    clearTimeout(armed); armed=null; b.textContent='borrar historial'; b.classList.remove('is-armado');
    if(kind==='chords'){ statsCh=emptyStats(); store.set('stats-ch',statsCh); }
    else if(kind==='sing'){ singStats={ok:0,tries:0,streak:0}; store.set('cantar',singStats); renderSing(); }
    else { stats=emptyStats(); store.set('stats',stats); }
    renderStats();
  });

  const onShiftDown = e=>{ if(e.key==='Shift') setShift(true); };
  const onShiftUp = e=>{ if(e.key==='Shift') setShift(false); };
  const onBlur = ()=>setShift(false);
  const onKey = e=>{
    const tag=e.target.tagName;
    if(tag==='SELECT'||tag==='INPUT'||tag==='TEXTAREA'||e.target.isContentEditable||e.metaKey||e.ctrlKey||e.altKey) return;
    // Un diálogo de la app por encima (atajos, exportar…) manda él.
    if(document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    if(e.key==='Escape' && !$('miniPiano').hidden){ toggleMiniPiano(false); $('pianoFab').focus(); return; }
    if(!$('miniPiano').hidden){
      const i=mpIndex(e);
      if(i!==undefined){ e.preventDefault(); if(!e.repeat) pressMini(i); return; }
    }
    if(kind==='sing'){
      if(e.key===' '){ e.preventDefault(); playTonicCue(); }
      else if(e.key==='Enter' && tag!=='BUTTON'){ e.preventDefault(); skipSing(); }
      return;
    }
    if(e.key>='1' && e.key<='7'){ e.preventDefault(); answer(+e.key-1); return; }
    if(e.key===' '){ e.preventDefault(); if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); if(sonandoMel()||puedeTocar()) playMelody(); return; }
    if(e.key==='Enter'){ if(tag==='BUTTON') return; e.preventDefault(); st.checked ? newRound() : check(); return; }
    if(st.checked || st.sel===null) return;
    if(e.key==='ArrowRight'){ e.preventDefault(); st.sel=nextOpen(st.sel,false); renderScore(); }
    else if(e.key==='ArrowLeft'){ e.preventDefault(); st.sel=prevOpen(st.sel); renderScore(); }
    else if(e.key==='Backspace'||e.key==='Delete'){
      e.preventDefault();
      const n=st.notes[st.sel];
      if(n.answer!==null) n.answer=null; else { st.sel=prevOpen(st.sel); st.notes[st.sel].answer=null; }
      renderScore(); renderButtons();
    }
  };
  document.addEventListener('keydown',onShiftDown);
  document.addEventListener('keyup',onShiftUp);
  window.addEventListener('blur',onBlur);
  document.addEventListener('keydown',onKey);

  renderSettings(); renderStats(); newRound();

  return {
    colores,
    tocar(){ kind==='sing' ? playTonicCue() : playMelody(); },
    ajustes: toggleSide,
    desmontar(){
      vivo=false;
      stopSession(); stopMic();
      timers.forEach(clearTimeout); timers.clear();
      document.removeEventListener('keydown',onShiftDown);
      document.removeEventListener('keyup',onShiftUp);
      window.removeEventListener('blur',onBlur);
      document.removeEventListener('keydown',onKey);
      raiz.innerHTML=''; raiz.classList.remove('ko');
      // Fuera de la sección no tiene que sonar nada: se suspende el contexto.
      if(ctx && ctx.state==='running') setTimeout(()=>{ if(!vivo && ctx) ctx.suspend().catch(()=>{}); },200);
    },
    // Para probar desde la consola sin oído: { st, cfg }.
    estado(){ return { st, cfg, kind }; }
  };
}

window.OidoKharo = { montar, MODES, tintaPara };
})();
