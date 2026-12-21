'use strict';
const byId=id=>document.getElementById(id);
const poems=[...document.querySelectorAll('article.poem')];
const search=byId('search'),chapter=byId('chapter-filter');
const tokens=s=>s.toLowerCase().match(/\b[a-z]+(?:[’'][a-z]+)?\b/g)||[];
const poemText=p=>p.querySelector('h3').textContent+' '+p.querySelector('.verse').textContent;
let exact=false;
function filter(){
  const q=search.value.trim().toLowerCase(),c=chapter.value;
  let n=0;
  for(const p of poems){
    const s=poemText(p).toLowerCase();
    p.hidden=(!c||p.dataset.chapter===c)&&(!q||(exact?tokens(s).includes(q):s.includes(q)))?false:true;
    if(!p.hidden)n++;
  }
  document.querySelectorAll('.chapter').forEach(el=>el.hidden=![...el.querySelectorAll('.poem')].some(p=>!p.hidden));
  byId('count').textContent=n+' / 100 poems';
}
function reset(){search.value='';chapter.value='';exact=false;filter()}
search.addEventListener('input',()=>{exact=false;filter()});chapter.addEventListener('change',filter);byId('clear').addEventListener('click',reset);
document.querySelectorAll('[data-motif]').forEach(b=>b.addEventListener('click',()=>{search.value=b.dataset.motif;chapter.value='';exact=true;filter()}));
function compare(){
  const a=byId(byId('left').value),b=byId(byId('right').value);
  if(!a||!b)return;
  for(const [side,p] of [['left',a],['right',b]]){
    byId(side+'-text').textContent=p.querySelector('.verse').textContent;
    byId(side+'-link').href='#'+p.id;
  }
  const x=new Set(tokens(a.querySelector('.verse').textContent)),y=new Set(tokens(b.querySelector('.verse').textContent));
  const common=[...x].filter(w=>y.has(w)).length,union=new Set([...x,...y]).size;
  byId('similarity').textContent=common+' shared distinct words / '+union+' combined distinct words · '+(100*common/Math.max(1,union)).toFixed(1)+'% lexical Jaccard overlap (descriptive, not authorship evidence).';
}
byId('left').value='urn-059';byId('right').value='urn-061';compare();
for(const id of ['left','right'])byId(id).addEventListener('change',compare);
document.querySelectorAll('[data-pair]').forEach(b=>b.addEventListener('click',()=>{const [a,c]=b.dataset.pair.split(',');byId('left').value=a;byId('right').value=c;compare()}));
for(const a of document.querySelectorAll('a[href^="#urn-"],a[href^="#chapter-"]'))a.addEventListener('click',reset);
window.addEventListener('hashchange',()=>{if(/^#(?:urn-|chapter-)/.test(location.hash))reset()});
let audioUrl;
const voice=byId('voice'),player=byId('player');
function unpair(){player.pause();if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=undefined;player.removeAttribute('src');player.load();player.hidden=true;voice.value=''}
voice.addEventListener('change',()=>{const file=voice.files[0];if(!file)return;if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(file);player.src=audioUrl;player.hidden=false});
byId('unpair').addEventListener('click',unpair);
filter();
