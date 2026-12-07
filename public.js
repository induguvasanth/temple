'use strict';
const config=window.TEMPLE_CONFIG;
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const url=value=>{
  try {const parsed=new URL(value);return parsed.protocol==='https:'?esc(parsed.href):'';} catch {return '';}
};
const sorted=items=>[...(Array.isArray(items)?items:[])].sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)||String(a.title||'').localeCompare(String(b.title||'')));
const driveId=value=>String(value||'').match(/(?:drive\.google\.com\/file\/d\/|[?&]id=)([\w-]+)/)?.[1]||'';
function thumbnail(value) {
  const id=driveId(value);
  if(!id) return '';
  return 'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1600';
}
const photoCache=new Map();
function getPhoto(id) {
  if(!photoCache.has(id)){
    const endpoint=new URL(config.endpoint);
    endpoint.searchParams.set('view','image');endpoint.searchParams.set('id',id);
    photoCache.set(id,fetch(endpoint,{credentials:'omit',signal:AbortSignal.timeout(8000)})
      .then(r=>r.ok?r.json():null).then(r=>/^data:image\/(?:jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(r?.image||'')?r.image:'').catch(()=>''));
  }
  return photoCache.get(id);
}
function media(record,photoSection) {
  const external=url(record.url), drive=url(record.media);
  let markup='';
  if(external) {
    const parsed=new URL(record.url);
    const video=parsed.hostname==='youtu.be'?parsed.pathname.slice(1):
      ['www.youtube.com','youtube.com','m.youtube.com'].includes(parsed.hostname)?parsed.searchParams.get('v'):'';
    if(/^[A-Za-z0-9_-]{11}$/.test(video||'')) markup='<img loading="lazy" alt="" src="https://i.ytimg.com/vi/'+video+'/hqdefault.jpg">';
    else if(/\.(?:avif|gif|jpe?g|png|webp)$/i.test(parsed.pathname)) markup='<img loading="lazy" alt="'+esc(record.title)+'" src="'+external+'">';
    if(video) markup='<div class="inline-video"><iframe loading="lazy" title="'+esc(record.title)+'" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen src="https://www.youtube-nocookie.com/embed/'+video+'"></iframe></div>'; else if(markup) markup=markup;
  }
  if(drive&&photoSection&&thumbnail(record.media)&&!markup.includes('<img')) markup+='<img loading="lazy" alt="'+esc(record.title)+'" data-drive="'+esc(driveId(record.media))+'" src="'+esc(thumbnail(record.media))+'">';

  return markup;
}
// On-hover muted previews for desktop. Click starts normal playback in the same card.
function youtubeVideoId(value){
  try {
    const u=new URL(value);
    const host=u.hostname.toLowerCase();
    let id='';
    if(host==='youtu.be'||host==='www.youtu.be') id=u.pathname.split('/')[1]||'';
    else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(host)) {
      id=u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1]||'';
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id)?id:'';
  } catch {return '';}
}
function mountVideoPreviewFrames(){
  const canHover=window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.querySelectorAll('.temple-video-frame[data-video-id]').forEach(frame=>{
    const id=frame.dataset.videoId;
    const still=frame.innerHTML;
    let mode='still',delay;
    const embed=muted=>{
      frame.innerHTML='<iframe title="Temple video player" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="eager" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute='+(muted?'1':'0')+'&playsinline=1&rel=0"></iframe>';
      frame.dataset.playState=muted?'preview':'playing';
      mode=muted?'preview':'playing';
    };
    if(canHover){
      frame.addEventListener('mouseenter',()=>{if(mode!=='still')return;delay=setTimeout(()=>embed(true),400);});
      frame.addEventListener('mouseleave',()=>{clearTimeout(delay);if(mode==='preview'){frame.innerHTML=still;frame.dataset.playState='still';mode='still';}});
    }
    frame.addEventListener('click',event=>{if(mode==='playing')return;clearTimeout(delay);event.preventDefault();embed(false);});
    frame.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&mode!=='playing'){event.preventDefault();clearTimeout(delay);embed(false);}});
  });
}
let catalogPage=0;
let galleryViewerItems=[];
function gallerySrc(record) {
  const thumb=thumbnail(record.media);
  if(thumb) return thumb;
  const direct=url(record.url||'');
  if(!direct) return '';
  try {return /\.(?:avif|jpe?g|png|webp|gif)$/i.test(new URL(record.url).pathname)?new URL(record.url).href:'';}
  catch {return '';}
}
// Priest portraits are sourced ONLY from the dedicated priest folder.
// Name each Drive photograph after the corresponding priest (for example, "Sri Rama Sharma.jpg")
// or "priest-1.jpg" in the same order as the published priest profiles.
function priestPhoto(record,index,data){
  const photos=Array.isArray(data.drivePriests)?data.drivePriests:[];
  const normalize=value=>String(value||'').toLowerCase().normalize('NFKD')
    .replace(/\.(jpg|jpeg|png|webp|gif)$/i,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const wanted=normalize(record.title);
  const candidate=photos.find(photo=>photo.id && photo.id===driveId(record.media)) ||
    photos.find(photo=>wanted.length>2 && normalize(photo.title)===wanted) ||
    photos.find(photo=>wanted.length>4 && normalize(photo.title).length>4 && (normalize(photo.title).includes(wanted)||wanted.includes(normalize(photo.title)))) ||
    photos.find(photo=>new RegExp('^(?:priest|priest photo|portrait) '+(index+1)+'$','i').test(normalize(photo.title)));
  if(!candidate)return null;
  return {title:record.title||'Priest photograph',media:candidate.media,id:candidate.id};
}
function priestPicture(record,index,data){
  const photo=priestPhoto(record,index,data);
  if(!photo)return '<div class="priest-fallback" role="img" aria-label="Priest photograph not added">ॐ</div>';
  const source=thumbnail(photo.media);
  return '<img loading="lazy" alt="Portrait of '+esc(record.title||'temple priest')+'" src="'+esc(source)+'" data-drive="'+esc(photo.id)+'">';
}
function hydrateDriveImages(){
  document.querySelectorAll('#sections img[data-drive], #historyDialogPhoto img[data-drive], #heritagePreviewGrid img[data-drive]').forEach(img=>{
    const fallback=async()=>{
      const backup=img.dataset.drive?await getPhoto(img.dataset.drive):'';
      if(!img.isConnected)return;
      if(backup){img.addEventListener('error',()=>img.remove(),{once:true});img.src=backup;}
      else {img.classList.add('gallery-image-unavailable');img.alt='Image preview unavailable';}
    };
    img.addEventListener('error',fallback,{once:true});
    if(img.complete&&img.naturalWidth===0){img.removeEventListener('error',fallback);fallback();}
  });
}
// These image paths are illustrative editorial artwork; the committee's real Drive folders stay authoritative.
const heritageArt = Object.freeze({
  'HERITAGE-KEDARNATH-2026':'heritage-kedarnath.webp',
  'HERITAGE-RAMESWARAM-2026':'heritage-rameswaram.webp',
  'HERITAGE-MEENAKSHI-2026':'heritage-meenakshi.webp'
});
function historyImage(record){
  if(record.cover?.media)return thumbnail(record.cover.media);
  return heritageArt[record.id]||'';
}
function timingEmoji(title){
  const t=String(title||'').toLowerCase();
  if(/suprabhat|morning|prabhata/.test(t)) return '🌅';
  if(/abhishek|abhishekam|snanam/.test(t)) return '🪔';
  if(/archana|pooja|puja|worship/.test(t)) return '🙏';
  if(/harati|aarati|aarti|deeparadhana/.test(t)) return '🔥';
  if(/darshan|darsan/.test(t)) return '👁️';
  if(/annadanam|prasadam|naivedyam/.test(t)) return '🍲';
  if(/festival|utsav|kalyanam/.test(t)) return '🎉';
  return '🕘';
}
function decorateTimingTitle(title){
  const clean=String(title||'').trim();
  return clean ? timingEmoji(clean)+' '+clean : '🕘 Temple timing';
}
function splitTempleName(name){
  const clean=String(name||'Temple').replace(/\s+/g,' ').trim();
  const match=clean.match(/^(.*?)(\s+Swamy\s+Temple)$/i);
  if(match) return '<span class="line-main">'+esc(match[1])+'</span><span class="line-sub">'+esc(match[2].trim())+'</span>';
  const parts=clean.split(' ');
  if(parts.length>2){
    const cut=Math.ceil(parts.length/2);
    return '<span class="line-main">'+esc(parts.slice(0,cut).join(' '))+'</span><span class="line-sub">'+esc(parts.slice(cut).join(' '))+'</span>';
  }
  return '<span class="line-main">'+esc(clean)+'</span>';
}
function uniqueHistory(items){
  const seen=new Set();
  return (Array.isArray(items)?items:[]).filter(r=>{
    if(!r||!String(r.title||'').trim())return false;
    const key=String(r.id||r.title).trim().toLocaleLowerCase();
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}
function renderHeritagePreview(items){
 const box=$('heritagePreviewGrid');if(!box)return;
 const entries=[...items.filter(r=>r.id==='HERITAGE-KEDARNATH-2026'),...items.filter(r=>r.id==='HERITAGE-RAMESWARAM-2026'),...items.filter(r=>r.id==='HERITAGE-MEENAKSHI-2026')];
 const chosen=entries.length?entries.slice(0,3):items.slice(0,3);
 box.innerHTML=chosen.length?chosen.map(r=>{
  const i=historyState.records.indexOf(r), image=historyImage(r);
  return '<article class="heritage-preview-card">'+(image?'<div class="heritage-preview-image"><img src="'+esc(image)+'" alt="Illustrative artwork for '+esc(r.title)+'" loading="lazy"><span class="heritage-art-label">'+(heritageArt[r.id]?'Artistic illustration':'Temple photograph')+'</span></div>':'<div class="heritage-preview-image heritage-plain">🛕</div>')+'<div class="heritage-preview-content"><h3>'+esc(r.title)+'</h3><p>'+esc(r.shortText||'Explore this temple and its sacred traditions.')+'</p><button type="button" class="mini-button" data-history-index="'+i+'">Discover history ↗</button></div></article>';
 }).join(''):'<p class="muted">New temple stories will appear after publication in Google Sheets.</p>';
}
function render(data) {
  historyState.records=uniqueHistory(data.templeHistory);
  if($('templeExtras'))$('browse').before($('templeExtras'));
  stopInlineGallery();
  const sections=sorted(data.sections.filter(s=>!['carousel','events','shop'].includes(s.slug)));
  // Strict Gallery album: only the dedicated Gallery Drive folder populates photo cards.
  // Legacy Content records are preserved in Google Sheets but are not mixed into albums.
  const folderImages=(Array.isArray(data.driveGallery)?data.driveGallery:[]).map(record=>({
    ...record, title:record.title||record.name||'Temple photograph',
    media:record.media||(record.id?'https://drive.google.com/file/d/'+record.id+'/view':''),
    url:record.url||''
  }));
  const seenGallery=new Set();
  galleryViewerItems=folderImages.filter(record=>{
    const key=driveId(record.media)||record.id;
    if(!key||!gallerySrc(record)||seenGallery.has(key))return false;
    seenGallery.add(key);return true;
  });
  const needle=$('search').value.trim().toLowerCase(), filter=$('filter').value, sort=$('sort').value;
  $('nav').innerHTML='<a href="#home" '+(!filter?'aria-current="page"':'')+'>Home</a>'+sections.map(s=>'<a href="#'+esc(s.slug)+'" '+(filter===s.id?'aria-current="page"':'')+'>'+esc(({about:'About',timings:'Timings',sevas:'Sevas',priests:'Priests',gallery:'Gallery',videos:'Videos',articles:'Resources',donations:'Donations',contact:'Visit'}[s.slug]||s.title))+'</a>').join('')+'<a href="#templeExtras">Calendar &amp; Songs</a>';
  const byId=new Map(sections.map(s=>[s.id,s]));
  const pager=$('catalogPager');pager.replaceChildren();
  // Keep the calendar and music visible when navigating directly to any section.
  if(!filter&&!needle){
    const sectionBySlug=slug=>sections.find(s=>s.slug===slug);
    const sectionItems=slug=>{const section=sectionBySlug(slug);return section?sorted(data.content.filter(r=>r.section===section.id)):[];};
    const picture=r=>{if(!r)return '';const src=thumbnail(r.media)||(/\.(?:jpg|jpeg|png|webp)$/i.test(r.url||'')?url(r.url):'');return src?'<img loading="lazy" alt="'+esc(r.title)+'" src="'+esc(src)+'"'+(driveId(r.media)?' data-drive="'+esc(driveId(r.media))+'"':'')+'>':'';};
    const firstPhoto=slug=>sectionItems(slug).find(r=>thumbnail(r.media)||/\.(?:jpg|jpeg|png|webp)$/i.test(r.url||''));
    const block=(title,slug,inner,icon='✿')=>'<section class="temple-panel panel-'+esc(slug)+'" id="panel-'+esc(slug)+'"><div class="temple-panel-title"><span class="panel-icon">'+icon+'</span><h2>'+title+'</h2></div>'+inner+'</section>';
    const about=sectionItems('about');
    const intro=about[0];
    const aboutText=String(intro?.body||sectionBySlug('about')?.summary||'Discover the heritage and traditions of our sacred temple.').replace(/<[^>]*>/g,' ').replace(/\[\[rich-html\]\]/g,'').slice(0,250);
    const aboutPhoto=picture(firstPhoto('about'))||'<div class="panel-placeholder about-figure-placeholder">ॐ</div>';
    const aboutHtml='<div class="about-flex"><div class="about-figure">'+aboutPhoto+'</div><div><p>'+esc(aboutText)+'</p><a class="mini-button" href="#about">Read more ›</a></div></div>';
    const sevas=sectionItems('sevas');
    const sevasHtml='<p class="panel-intro">Explore sacred services and worship offerings.</p><div class="seva-list">'+(sevas.slice(0,5).map(r=>'<a href="#sevas">❯ &nbsp; '+esc(r.title)+' <span>›</span></a>').join('')||'<a href="#sevas">View available sevas →</a>')+'</div><a class="mini-button" href="#sevas">View all sevas ›</a>';
    const priests=sectionItems('priests');
    const priestsHtml='<div class="priest-preview">'+((data.drivePriests||[]).slice(0,2).map(photo=>'<a href="#priests"><span class="priest-preview-photo"><img loading="lazy" src="'+esc(thumbnail(photo.media))+'" data-drive="'+esc(photo.id)+'" alt="'+esc(photo.title)+'"><span class="priest-overlay-chip">🙏 Temple Priest</span></span><strong>'+esc(String(photo.title||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' '))+'</strong></a>').join('')||'<p>View temple priest details.</p>')+'</div><a class="mini-button" href="#priests">View all priests ›</a>';
    const timings=sectionItems('timings');
    const timingsHtml='<div class="timing-list">'+(timings.slice(0,6).map(r=>'<a href="#timings"><span>'+esc(decorateTimingTitle(r.title))+'</span><strong>'+esc(String(r.extra||'').slice(0,42))+'</strong></a>').join('')||'<a href="#timings">🕘 See daily pooja and darshan timings →</a>')+'</div>';
    const gallery=galleryViewerItems;
    const galleryHtml='<p class="panel-intro">🖼️ Photographs from the dedicated Temple Gallery folder. Carousel slides and temple-history photos are kept separate.</p>'+
      '<div class="gallery-preview gallery-preview-premium">'+gallery.slice(0,8).map((r,i)=>'<button type="button" class="gallery-tile" data-gallery-index="'+i+'" aria-label="Open '+esc(r.title)+' in gallery"><img loading="lazy" alt="'+esc(r.title)+'" src="'+esc(gallerySrc(r))+'"'+(driveId(r.media)?' data-drive="'+esc(driveId(r.media))+'"':'')+'></button>').join('')+'</div>'+
      (gallery.length?'<button type="button" class="mini-button" id="galleryOpenAll">⛶ View all '+gallery.length+' gallery photos</button>':'<p class="gallery-help">No photographs yet. Upload images into the Gallery Drive folder.</p>');
    const videos=sectionItems('videos');
    const video=videos.find(r=>url(r.url));
    const youtube=video?.url?.match(/(?:youtu\.be\/|[?&]v=)([\w-]{11})/)?.[1];
    const videoHtml=youtube?'<div class="video-preview"><iframe title="'+esc(video?.title||'Temple video')+'" loading="lazy" allowfullscreen allow="accelerometer; autoplay; encrypted-media; picture-in-picture" src="https://www.youtube-nocookie.com/embed/'+youtube+'"></iframe></div>':'<a class="video-preview" href="#videos">'+picture(firstPhoto('gallery'))+'<span class="video-play">▶</span></a>';
    const donationList=Array.isArray(data.finance)?data.finance.filter(r=>r.type==='Donation'):(Array.isArray(data.donations)?data.donations:[]);const donationTotal=donationList.reduce((n,r)=>n+Number(r.amountPaise||0),0);const donationsHtml='<div class="donate-panel"><span class="donate-symbol">♡</span><p>Transparent support for daily worship and temple care.</p><strong>₹'+(donationTotal/100).toLocaleString('en-IN',{maximumFractionDigits:2})+' donated</strong><a class="mini-button" href="#donations">Category-wise finances ›</a></div>';
    const visitHtml='<div class="visit-preview temple-live-map"><div><strong>⌖ Chidambareshwara Swamy Temple</strong><p>'+esc(config.place)+'</p><a class="mini-button" href="https://www.google.com/maps/search/?api=1&amp;query=19.1148733%2C84.6807024" target="_blank" rel="noopener noreferrer">Open Google Maps ↗</a></div><iframe loading="lazy" title="Live Google map of Chidambareshwara Swamy Temple, Ichchapuram" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=19.1148733%2C84.6807024&amp;z=17&amp;output=embed" allowfullscreen></iframe></div>';
    const historyRecords=historyState.records;
    // History cards are shown once in the dedicated Temple History section.
    const historyHtml='<div class="temple-history-cards">'+(historyRecords.slice(0,3).map((r,i)=>{
      const imageSrc=historyImage(r);
      const photo=imageSrc?'<img loading="lazy" src="'+esc(imageSrc)+'" '+(r.cover?.id?'data-drive="'+esc(r.cover.id)+'"':'')+' alt="'+esc(r.title)+'">':'<div class="history-image-placeholder">🛕</div>';
      return '<article class="temple-history-card">'+photo+'<div class="history-summary"><h3>'+esc(r.title)+'</h3><p>'+esc(r.shortText||'Learn about this sacred place and its heritage.')+'</p><button type="button" class="mini-button" data-history-index="'+i+'">More details →</button></div></article>';
    }).join('')||'<p class="muted">Temple history records will appear here when published.</p>')+'</div>'+(historyRecords.length>3?'<button type="button" class="history-see-more mini-button" id="historySeeMore" aria-expanded="false">See all '+historyRecords.length+' temples →</button>':'');
    $('sections').innerHTML='<div class="temple-dashboard">'+block('About the Temple','about',aboutHtml,'♜')+block('Sevas','sevas',sevasHtml,'✿')+block('Priests','priests',priestsHtml,'♙')+block('Pooja Timings','timings',timingsHtml,'◷')+block('Temple Gallery','gallery',galleryHtml,'▧')+block('Temple Video','videos',videoHtml,'▶')+block('Donations','donations',donationsHtml,'♡')+block('Temple History','history',historyHtml,'♜')+block('Visit & Contact','contact',visitHtml,'⌖')+'</div>';
    // The reference design places calendar and music immediately after the hero.
    $('templeExtras').hidden=false;
    $('resultCount').textContent='';
  } else {
    const selected=byId.get(filter);
    const items=sorted(data.content.filter(r=>byId.has(r.section)&&(!filter||r.section===filter)&&(!needle||[byId.get(r.section)?.title,r.title,r.body,r.extra].some(v=>String(v||'').toLowerCase().includes(needle)))));
    if(sort==='name')items.sort((a,b)=>a.title.localeCompare(b.title));
    if(sort==='recent')items.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const limit=8, pages=Math.max(1,Math.ceil(items.length/limit));
    catalogPage=Math.min(catalogPage,pages-1);
    const cards=items.slice(catalogPage*limit,(catalogPage+1)*limit).map(r=>{
      const section=byId.get(r.section);
      const text=r.body||'', formatted=TempleRich.html(text);
      const body=text.length>290||text.startsWith('[[rich-html]]')?'<details class="public-details"><summary>Read more</summary><div class="rich-text">'+formatted+'</div></details>':'<div class="rich-text">'+formatted+'</div>';
      return '<article class="card section-card section-'+esc(section.slug)+'-card"><h3>'+(section.slug==='timings'?esc(decorateTimingTitle(r.title)):esc(r.title))+'</h3>'+(r.date?'<time datetime="'+esc(r.date)+'">'+esc(r.date)+'</time>':'')+(r.extra?'<p class="card-meta">'+esc(r.extra)+'</p>':'')+'<div class="actions">'+media(r,['gallery','priests','about','articles'].includes(section.slug))+'</div>'+body+(section.slug==='sevas'&&$('request').href?'<a class="button compact secondary" href="'+esc($('request').href)+'">Request a seva ↗</a>':'')+'</article>';
    }).join('');
    if(selected?.slug==='about') {
      const aboutCards=items.map((r,index)=>{
        const fullText=String(r.body||'').replace(/^\[\[rich-html\]\]\s*/, '');
        const plain=fullText.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
        const introduction=plain.length>235?plain.slice(0,235).replace(/\s+\S*$/,'')+'…':plain;
        const isRich=String(r.body||'').startsWith('[[rich-html]]');
        const content=isRich?TempleRich.html(r.body):'<div class="about-reading-text">'+String(r.body||'').split(/\n\s*\n/).filter(Boolean).map(par=>'<p>'+esc(par.trim()).replace(/\n/g,'<br>')+'</p>').join('')+'</div>';
        const photo=media(r,true);
        return '<article class="about-story-card">'+
          '<h3>'+esc(r.title||'About the temple')+'</h3>'+
          (photo?'<div class="about-story-photo">'+photo+'</div>':'')+
          (introduction?'<p class="about-story-intro">'+esc(introduction)+'</p>':'')+
          (plain.length>235||isRich?'<details class="about-story-disclosure"><summary>Read complete details <span aria-hidden="true">⌄</span></summary><div class="about-story-body rich-text">'+content+'</div></details>':'')+
          '</article>';
      }).join('');
      $('sections').innerHTML='<section class="about-stories" aria-labelledby="about-stories-heading"><div class="about-stories-heading"><p class="gallery-overline">OUR SACRED HERITAGE</p><h2 id="about-stories-heading">About the Temple</h2><p>Discover the story, faith and traditions of Sri Chidambareshwara Swamy Temple.</p></div><div class="about-story-grid">'+(aboutCards||'<p>Temple information will appear here when published.</p>')+'</div></section>';
      $('resultCount').textContent='';hydrateDriveImages();return;
    }
    if(selected?.slug==='videos') {
      const records=sorted(data.content.filter(r=>r.section===selected.id));
      const cards=records.map(r=>{
        const id=youtubeVideoId(r.url||r.media||'');
        if(!id)return '<article class="temple-video-card"><div class="temple-video-frame video-empty">Video unavailable</div><div class="temple-video-details"><h3>'+esc(r.title||'Temple video')+'</h3></div></article>';
        return '<article class="temple-video-card"><div class="temple-video-frame" data-video-id="'+id+'" data-play-state="still" tabindex="0" role="button" aria-label="Play '+esc(r.title||'Temple video')+'"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg"><button type="button" class="temple-video-play" aria-label="Play '+esc(r.title||'Temple video')+'">▶</button></div><div class="temple-video-details"><h3>'+esc(r.title||'Temple video')+'</h3>'+(r.body?'<p>'+esc(String(r.body).replace(/<[^>]*>/g,' ').slice(0,125))+'</p>':'')+'</div></article>';
      }).join('');
      $('sections').innerHTML='<section class="temple-video-collection"><div class="video-collection-heading"><p class="gallery-overline">TEMPLE VIDEOS</p><h2>Videos</h2><p class="muted">Select a video to play on this page.</p></div><div class="temple-video-grid">'+(cards||'<p>No videos available.</p>')+'</div></section>';
      $('resultCount').textContent='';
      mountVideoPreviewFrames();return;
    }
    if(selected?.slug==='priests') {
      const sectionRecords=sorted(data.content.filter(r=>r.section===selected.id));
      const photos=Array.isArray(data.drivePriests)?data.drivePriests:[];
      const normalize=v=>String(v||'').normalize('NFKD').toLowerCase().replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
      const photoCards=photos.map(photo=>{
        const name=String(photo.title||'Temple priest').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
        const matched=sectionRecords.find(r=>normalize(r.title)===normalize(photo.title));
        const id=driveId(photo.media)||photo.id;
        return '<article class="priest-profile-card"><button type="button" class="priest-photo-open" data-priest-image><img loading="lazy" alt="'+esc(name)+'" src="'+esc(thumbnail(photo.media))+'" data-drive="'+esc(id)+'"><span class="priest-photo-veil"></span><span class="priest-photo-badge">🙏 Temple Priest</span></button><div class="priest-profile-info"><h3>'+esc(name)+'</h3>'+(matched?.extra?'<p>'+esc(matched.extra)+'</p>':'<p>Temple priest</p>')+'</div></article>';
      });
      const matchedNames=new Set(photos.map(p=>normalize(p.title)));
      const unpictured=sectionRecords.filter(r=>!matchedNames.has(normalize(r.title))).map(r=>'<article class="priest-profile-card"><div class="priest-photo-placeholder">ॐ</div><div class="priest-profile-info"><h3>'+esc(r.title)+'</h3><p>🙏 Portrait not yet matched</p></div></article>');
      $('sections').innerHTML='<section class="priest-directory"><div class="priest-directory-heading"><p class="gallery-overline">TEMPLE PRIESTS</p><h2>Our Priests</h2></div><div class="priest-directory-grid">'+([...photoCards,...unpictured].join('')||'<p>No priest photographs available.</p>')+'</div></section>';
      $('resultCount').textContent='';hydrateDriveImages();return;
    }
    if(selected?.slug==='gallery') {
      const galleryCards=galleryViewerItems.map((r,i)=>{
        const image=gallerySrc(r);
        return '<button type="button" class="gallery-explore-card" data-gallery-index="'+i+'" aria-label="Full view: '+esc(r.title)+'">'+
          '<span class="gallery-explore-image"><img loading="lazy" alt="'+esc(r.title)+'" src="'+esc(image)+'"'+(driveId(r.media)?' data-drive="'+esc(driveId(r.media))+'"':'')+'></span>'+
          '<span class="gallery-explore-meta"><strong>'+esc(r.title||'Temple photograph')+'</strong><span>⛶ Full view</span></span></button>';
      }).join('');
      const collectionActions=galleryViewerItems.length?'<div class="gallery-collection-actions"><button type="button" class="gallery-start-button" id="galleryOpenFirst">⛶ Open gallery viewer</button><button type="button" class="gallery-play-button" id="galleryStartSlideshow">▶ Start slideshow</button></div>':'';
      $('sections').innerHTML='<section class="devotee-gallery"><div class="gallery-explore-heading"><div><p class="gallery-overline">TEMPLE MOMENTS</p><h2>Photo Gallery</h2><p class="muted">Explore all photos from the temple Google Drive gallery. Select any photo to see it full-size and browse with slideshow controls.</p></div><span class="gallery-count-pill">'+galleryViewerItems.length+' photographs</span></div>'+collectionActions+
        (galleryCards?'<div class="gallery-explore-grid" aria-label="All temple photographs">'+galleryCards+'</div>':'<p class="gallery-empty-state">No Gallery images were returned from Google Drive. Check that the folder has photos and the current Apps Script deployment has Drive access.</p>')+'</section>';
      $('resultCount').textContent='';hydrateDriveImages();
      if($('galleryOpenFirst')) $('galleryOpenFirst').onclick=()=>openGalleryViewer(0);
      if($('galleryStartSlideshow')) $('galleryStartSlideshow').onclick=()=>{openGalleryViewer(0);$('viewerPlay').click();};
      return;
    }
    if(selected?.slug==='donations'&&(Array.isArray(data.finance)||Array.isArray(data.donations))){
      const finance=(Array.isArray(data.finance)?data.finance:data.donations.map(r=>({...r,type:'Donation'})))
        .filter(r=>r&&['Donation','Expense'].includes(r.type));
      const money=n=>'₹'+(Number(n||0)/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
      const categoryRoot=value=>String(value||'General').trim().split(/\s+\/\s+/)[0].trim()||'General';
      const categories=new Map();
      for(const r of finance){
        const name=categoryRoot(r.category);if(!categories.has(name))categories.set(name,{name,records:[],donations:0,expenses:0});
        const group=categories.get(name);group.records.push(r);
        if(r.type==='Donation')group.donations+=Number(r.amountPaise)||0;
        else group.expenses+=Number(r.amountPaise)||0;
      }
      const groups=[...categories.values()].sort((a,b)=>b.donations+b.expenses-a.donations-a.expenses||a.name.localeCompare(b.name));
      const media=Array.isArray(data.financeCategoryImages)?data.financeCategoryImages:[];
      const imageFor=group=>media.filter(p=>p.category===group.name||categoryRoot(p.category)===group.name);
      const publishedNames=new Map();
      for(const r of finance){if(r.type==='Donation'&&r.donorKey&&r.donorName){if(!publishedNames.has(r.donorKey))publishedNames.set(r.donorKey,[]);publishedNames.get(r.donorKey).push(r);}}
      const totals=finance.reduce((sum,r)=>{sum[r.type]+=Number(r.amountPaise)||0;return sum;},{Donation:0,Expense:0});
      $('sections').innerHTML=`<section class="public-donations finance-public"><div class="finance-heading"><div><p class="finance-kicker">TEMPLE FINANCIAL OVERVIEW</p><h2>Donations & Expenses</h2><p class="muted">Category-wise contributions, spending and balances.</p></div><span class="finance-readonly">🔒 Read-only public view</span></div>
        <div class="public-finance-stats"><div class="finance-stat-card donation"><span>🙏 Total donations</span><strong class="amount-donation">${money(totals.Donation)}</strong></div><div class="finance-stat-card expense"><span>🧾 Total expenses</span><strong class="amount-expense">${money(totals.Expense)}</strong></div><div class="finance-stat-card balance"><span>⚖️ Net balance</span><strong>${money(totals.Donation-totals.Expense)}</strong></div></div>
        <div class="finance-section-title"><div><p class="finance-kicker">FINANCES BY CATEGORY</p><h3>Category overview</h3></div></div>
        <div class="finance-public-toolbar"><label>Search categories<input id="donationSearch" type="search" placeholder="Search categories…"></label><label>Category<select id="donationCategory"><option value="">All categories</option>${groups.map(g=>'<option value="'+esc(g.name)+'">'+esc(g.name)+'</option>').join('')}</select></label></div>
        <div id="financeCategories" class="finance-category-grid finance-summary-grid"></div>
        <p class="finance-footnote">Donor identities and receipt documents appear only when separately approved for public display. Private information remains in the secure Admin portal.</p>
      </section><dialog id="financeDialog" class="finance-dialog" aria-labelledby="financeDialogTitle"><div class="finance-dialog-top"><h2 id="financeDialogTitle">Category details</h2><button type="button" id="financeDialogClose" aria-label="Close category details">✕</button></div><div id="financeDialogBody"></div></dialog>`;
      const dialog=$('financeDialog');$('financeDialogClose').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
      function openRecords(group,title){
        $('financeDialogTitle').textContent=title||group.name;
        const categoryPhotos=group.donorHistory?[]:imageFor(group);
        const currentPhoto=categoryPhotos[0];
        const popupCarousel=categoryPhotos.length?'<div class="finance-dialog-gallery" id="financeDialogGallery" data-position="0"><div class="finance-dialog-gallery-frame"><img alt="'+esc(group.name)+' category photo" src="'+esc(thumbnail(currentPhoto.media))+'" data-drive="'+esc(currentPhoto.id)+'" loading="lazy"></div>'+(categoryPhotos.length>1?'<div class="finance-dialog-gallery-controls"><button type="button" data-category-photo-move="-1" aria-label="Previous category photo">‹ Previous</button><span class="finance-dialog-slide-count">1 / '+categoryPhotos.length+'</span><button type="button" data-category-photo-move="1" aria-label="Next category photo">Next ›</button></div>':'')+'</div>':'';
        const donorCategoryTotals=new Map();
        if(group.donorHistory){
          for(const record of group.records){
            if(record.type!=='Donation')continue;
            const category=categoryRoot(record.category);
            const current=donorCategoryTotals.get(category)||{amount:0,count:0};
            current.amount+=Number(record.amountPaise)||0;
            current.count++;
            donorCategoryTotals.set(category,current);
          }
        }
        const donationSum=group.donorHistory?[...donorCategoryTotals.values()].reduce((sum,item)=>sum+item.amount,0):group.donations;
        const donorCategoryRows=[...donorCategoryTotals.entries()].sort((a,b)=>b[1].amount-a[1].amount||a[0].localeCompare(b[0]));
        const donorInfo=group.donorHistory
          ?'<div class="donor-overview-card"><span>🙏 Total donated to the temple (public records)</span><strong class="amount-donation">'+money(donationSum)+'</strong><small>'+group.records.filter(r=>r.type==='Donation').length+' donations across '+donorCategoryRows.length+' categories</small></div>'+
           '<section class="donor-category-summary" aria-label="Category-wise donations"><h3>Donations by category</h3><div class="donor-category-list">'+
           donorCategoryRows.map(([category,info])=>'<div class="donor-category-total"><div><strong>'+esc(category)+'</strong><small>'+info.count+' donation'+(info.count===1?'':'s')+'</small></div><strong class="amount-donation">'+money(info.amount)+'</strong></div>').join('')+
           '</div></section><p class="donor-history-privacy">Includes only donations approved for public display. Private donations are not included.</p>'
          :'';
        $('financeDialogBody').innerHTML=donorInfo+popupCarousel+(group.donorHistory?'':'<div class="finance-popup-summary finance-three-summary"><span>🙏 Donations <strong class="amount-donation">'+money(group.donations)+'</strong></span><span>🧾 Expenses <strong class="amount-expense">'+money(group.expenses)+'</strong></span><span>⚖️ Net <strong>'+money(group.donations-group.expenses)+'</strong></span></div>')+
        '<div class="finance-detail-controls"><label>Search transactions<input id="financeDetailSearch" type="search" placeholder="Search date, purpose, details…"></label><label>Order<select id="financeDetailSort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label></div>'+
        '<div class="finance-detail-scroll"><table class="finance-detail-table"><thead><tr><th>Date</th><th>'+(group.donorHistory?'Main Category':'Donor / Details')+'</th><th>Purpose (Subcategory)</th><th>Donations</th><th>Expenses</th><th>Receipt / Details</th></tr></thead><tbody id="financeDetailRows"></tbody></table></div><p id="financeDetailCount" class="finance-detail-count"></p>';
        hydrateDriveImages();
        const updateRows=()=>{
          const q=$('financeDetailSearch').value.trim().toLowerCase();
          const records=group.records.filter(r=>!q||[r.date,r.category,r.donorName,r.publicNote,r.type].some(x=>String(x||'').toLowerCase().includes(q)));
          records.sort((a,b)=>$('financeDetailSort').value==='oldest'?String(a.date||'').localeCompare(String(b.date||'')):String(b.date||'').localeCompare(String(a.date||'')));
          $('financeDetailRows').innerHTML=records.length?records.map(r=>{
            // The public API only supplies a donorName when publication is permitted.
            // A missing donorKey must not cause a permitted name to be anonymised;
            // the key is only needed to open that donor's cross-category history.
            const approvedName=String(r.donorName||'').trim();
            const donor=r.type!=='Donation'?'Temple expenditure':approvedName
              ?(r.donorKey?'<button class="finance-donor-link" type="button" data-donor="'+esc(r.donorKey)+'">'+esc(approvedName)+'</button>':'<span class="finance-donor-name">'+esc(approvedName)+'</span>')
              :'<span class="finance-donor-private" title="Donor name not approved for public display">Anonymous / private donor</span>';
            const category=String(r.category||'General');const purpose=category.includes(' / ')?category.split(' / ').slice(1).join(' / '):category;
            const attachment=r.receipt?.url?'<button type="button" class="mini-button finance-receipt-link" data-public-receipt="'+esc(r.receipt.url)+'">📎 View receipt</button>':(r.publicNote?'<span class="finance-detail-note">'+esc(r.publicNote)+'</span>':'—');
            return '<tr><td>'+esc(r.date||'—')+'</td><td>'+(group.donorHistory?'<strong class="finance-donor-main-category">'+esc(category.split(' / ')[0])+'</strong>':donor)+'</td><td>'+esc(purpose)+'</td><td class="finance-detail-amount amount-donation">'+(r.type==='Donation'?money(r.amountPaise):'—')+'</td><td class="finance-detail-amount amount-expense">'+(r.type==='Expense'?money(r.amountPaise):'—')+'</td><td>'+attachment+'</td></tr>';
          }).join(''):'<tr><td colspan="6">No matching transactions.</td></tr>';
          $('financeDetailCount').textContent=records.length+' transactions';
        };
        $('financeDetailSearch').oninput=updateRows;$('financeDetailSort').onchange=updateRows;updateRows();if(!dialog.open)dialog.showModal();
      }
      $('financeDialogBody').addEventListener('click',event=>{const receipt=event.target.closest('[data-public-receipt]');if(receipt){event.preventDefault();openPublicReceipt(receipt.dataset.publicReceipt);return;}const move=event.target.closest('[data-category-photo-move]');if(move){const current=$('financeDialogGallery');if(!current)return;const selected=groups.find(g=>g.name===$('financeDialogTitle').textContent);if(!selected)return;const photos=imageFor(selected);if(!photos.length)return;const index=((Number(current.dataset.position||0)+Number(move.dataset.categoryPhotoMove))%photos.length+photos.length)%photos.length;current.dataset.position=index;const picture=current.querySelector('img');picture.src=thumbnail(photos[index].media);picture.dataset.drive=photos[index].id;current.querySelector('.finance-dialog-slide-count').textContent=(index+1)+' / '+photos.length;hydrateDriveImages();return;}const b=event.target.closest('[data-donor]');if(!b)return;const records=publishedNames.get(b.dataset.donor);if(!records)return;const title=records[0].donorName+' · Donations across all categories';const total=records.reduce((n,r)=>n+Number(r.amountPaise||0),0);openRecords({name:title,records,donations:total,expenses:0,donorHistory:true},title);});
      const update=()=>{
        const q=$('donationSearch').value.trim().toLowerCase(),selected=$('donationCategory').value;
        const visible=groups.map((g,i)=>({...g,index:i})).filter(g=>(!q||g.name.toLowerCase().includes(q))&&(!selected||g.name===selected));
        $('financeCategories').innerHTML=visible.length?visible.map(g=>{
          const photos=imageFor(g),first=photos[0];
          return '<article class="finance-overview-card" data-group="'+g.index+'">'+
            '<div class="finance-category-image">'+(first?'<img src="'+esc(thumbnail(first.media))+'" data-drive="'+esc(first.id)+'" alt="'+esc(g.name)+' category photo" loading="lazy">':'<div class="finance-media-placeholder">🛕<small>Category photo</small></div>')+
            (photos.length>1?'<div class="finance-image-nav"><button type="button" data-photo-step="-1" aria-label="Previous category photo">‹</button><span class="finance-photo-index">1 / '+photos.length+'</span><button type="button" data-photo-step="1" aria-label="Next category photo">›</button></div>':'')+'</div>'+
            '<div class="finance-overview-info"><h3>'+esc(g.name)+'</h3><div class="finance-mini-totals"><span>🙏 Donations <strong class="amount-donation">'+money(g.donations)+'</strong></span><span>🧾 Expenses <strong class="amount-expense">'+money(g.expenses)+'</strong></span><span>⚖️ Net <strong>'+money(g.donations-g.expenses)+'</strong></span></div><button type="button" class="mini-button" data-open-category="'+g.index+'">View transactions ↗</button></div></article>';
        }).join(''):'<p class="empty">No matching categories.</p>';
        hydrateDriveImages();
      };
      $('financeCategories').onclick=e=>{
        const card=e.target.closest('[data-group]');if(!card)return;const group=groups[Number(card.dataset.group)];if(!group)return;
        const arrow=e.target.closest('[data-photo-step]');if(arrow){const photos=imageFor(group);if(!photos.length)return;const position=((Number(card.dataset.photoIndex||0)+Number(arrow.dataset.photoStep))%photos.length+photos.length)%photos.length;card.dataset.photoIndex=String(position);const photo=photos[position],img=card.querySelector('.finance-category-image img');if(img){img.src=thumbnail(photo.media);img.dataset.drive=photo.id;}card.querySelector('.finance-photo-index').textContent=(position+1)+' / '+photos.length;hydrateDriveImages();return;}
        if(e.target.closest('[data-open-category]'))openRecords(group);
      };
      $('donationSearch').oninput=update;$('donationCategory').onchange=update;update();return;
    }
    $('sections').innerHTML='<h2>'+esc(selected?.title||'Search results')+'</h2>'+(selected?.summary?'<p>'+esc(selected.summary)+'</p>':'')+(cards?'<div class="grid">'+cards+'</div>':'<p class="empty">No published items match this view.</p>');
    $('resultCount').textContent='';
    if(pages>1){
      for(const [label,d] of [['Previous',-1],['Next',1]]){
        const button=document.createElement('button');button.type='button';button.className='button secondary';button.textContent=label;button.disabled=catalogPage+d<0||catalogPage+d>=pages;
        button.onclick=()=>{catalogPage+=d;render(data);$('browse').scrollIntoView();};pager.append(button);
      }
      const count=document.createElement('span');count.textContent=(catalogPage+1)+' / '+pages;pager.insertBefore(count,pager.lastChild);
    }
  }
  hydrateDriveImages();
}
function renderAnnouncements(data) {
  const section=data.sections.find(s=>s.slug==='announcements');
  const bar=$('announcementBar'), ticker=$('announcementTicker');
  if(!section){bar.hidden=true;return;}
  const notices=sorted(data.content.filter(r=>r.section===section.id&&String(r.title||r.body||'').trim()));
  if(!notices.length){bar.hidden=true;return;}
  const texts=notices.map(r=>[r.title,r.extra].filter(Boolean).join(' — ')||String(r.body||'').replace(/<[^>]+>/g,' ').slice(0,180));
  ticker.replaceChildren();
  for(let i=0;i<2;i++)for(const text of texts){const span=document.createElement('span');span.textContent='✦  '+text;ticker.append(span);}
  ticker.style.setProperty('--ticker-seconds',Math.max(18,texts.join(' ').length*.16)+'s');
  bar.hidden=false;
  $('announcementPause').onclick=()=>{const paused=ticker.classList.toggle('paused');$('announcementPause').textContent=paused?'▶':'Ⅱ';$('announcementPause').setAttribute('aria-label',paused?'Resume announcements':'Pause announcements');};
}
// On-page gallery slideshow: accessible even before opening the fullscreen dialog.
let inlineGalleryTimer=null;
function stopInlineGallery(){
  clearInterval(inlineGalleryTimer);inlineGalleryTimer=null;
  if($('galleryInlinePlay')){$('galleryInlinePlay').textContent='▶ Start slideshow';$('galleryInlinePlay').setAttribute('aria-pressed','false');}
}
function initInlineGallery(){
  stopInlineGallery();
  if(!$('galleryInlineImage')||!galleryViewerItems.length)return;
  let current=0,serial=0;
  const image=$('galleryInlineImage'),counter=$('galleryInlineCounter');
  const thumbs=$('galleryInlineThumbnails');
  thumbs.innerHTML=galleryViewerItems.map((r,i)=>'<button type="button" data-inline-index="'+i+'" aria-label="Preview photo '+(i+1)+': '+esc(r.title||'Temple photo')+'"><img loading="lazy" alt="" src="'+esc(gallerySrc(r))+'"'+(driveId(r.media)?' data-drive="'+esc(driveId(r.media))+'"':'')+'></button>').join('');
  const draw=async index=>{
    current=(index+galleryViewerItems.length)%galleryViewerItems.length;
    const turn=++serial,record=galleryViewerItems[current];
    const fallbackId=driveId(record.media)||record.id||'';
    image.alt=record.title||'Temple photo';
    $('galleryInlineTitle').textContent=record.title||'Temple photo';
    counter.textContent=(current+1)+' / '+galleryViewerItems.length;
    image.onerror=async()=>{
      image.onerror=null;
      if(!fallbackId)return $('galleryInlineLoading').hidden=false;
      const photo=await getPhoto(fallbackId);
      if(serial!==turn)return;
      if(photo){image.onerror=()=>{$('galleryInlineLoading').hidden=false;};image.src=photo;}
      else $('galleryInlineLoading').hidden=false;
    };
    $('galleryInlineLoading').hidden=true;
    image.src=gallerySrc(record);
    [...thumbs.children].forEach((button,i)=>button.setAttribute('aria-current',String(i===current)));
    thumbs.children[current]?.scrollIntoView({inline:'nearest',block:'nearest'});
  };
  $('galleryInlinePrev').onclick=()=>draw(current-1);
  $('galleryInlineNext').onclick=()=>draw(current+1);
  $('galleryInlineFull').onclick=()=>openGalleryViewer(current);
  $('galleryInlinePlay').onclick=()=>{
    if(inlineGalleryTimer)return stopInlineGallery();
    $('galleryInlinePlay').textContent='Ⅱ Pause slideshow';$('galleryInlinePlay').setAttribute('aria-pressed','true');
    inlineGalleryTimer=setInterval(()=>{if(document.hidden||!image.isConnected)return stopInlineGallery();draw(current+1);},5000);
  };
  $('galleryInlinePreviews').onclick=()=>{
    const show=thumbs.hidden;thumbs.hidden=!show;
    $('galleryInlinePreviews').textContent=show?'▤ Hide previews':'▤ Show previews';
    $('galleryInlinePreviews').setAttribute('aria-pressed',String(show));
  };
  thumbs.onclick=event=>{const btn=event.target.closest('[data-inline-index]');if(btn)draw(Number(btn.dataset.inlineIndex));};
  let startX=0;
  $('galleryInlineImage').addEventListener('touchstart',event=>{startX=event.changedTouches[0]?.screenX||0;},{passive:true});
  $('galleryInlineImage').addEventListener('touchend',event=>{const dx=(event.changedTouches[0]?.screenX||0)-startX;if(Math.abs(dx)>50)draw(current+(dx>0?-1:1));},{passive:true});
  draw(0);
}
function carousel(data) {
  // STRICT ALBUM SEPARATION: hero slides only from Drive's dedicated carousel folder.
  // Do not borrow Gallery, About, History, or Priest photographs as fallbacks.
  const galleryIds=new Set((data.driveGallery||[]).map(r=>driveId(r.media)||r.id).filter(Boolean));
  const seen=new Set();
  const driveSlides=Array.isArray(data.driveCarousel)?data.driveCarousel:[];
  const slides=driveSlides.filter(r=>{
    const key=driveId(r.media)||r.id;
    if(!key||galleryIds.has(key)||seen.has(key))return false;
    seen.add(key);return true;
  }).slice(0,30);
  if(!slides.length){
    $('carousel').hidden=false;
    $('photoStatus').textContent='Add photos to the dedicated Carousel Drive folder';
    $('heroSlideCaption').textContent='Temple carousel · awaiting photographs';
    for(const id of ['photoPrev','photoNext','photoPause','photoFullscreen'])$(id).hidden=true;
    const retry=document.createElement('button');retry.type='button';retry.className='carousel-retry';retry.textContent='↻ Retry loading';
    retry.onclick=()=>location.reload();$('photoDots').replaceChildren(retry);
    return;
  }
  const hero=document.querySelector('.hero-media');
  const stage=$('heroImageStage');
  let current=0, serial=0, timer=null, paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dots=$('photoDots');
  const isVideo=slide=>/^video\//.test(String(slide.mime||''))||/\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(String(slide.title||''));
  const clearStage=()=>{stage.querySelectorAll('img,video,iframe,.hero-video-action').forEach(n=>n.remove());};
  const pauseButton=$('photoPause');
  const schedule=()=>{clearTimeout(timer);if(!paused&&slides.length>1&&!isVideo(slides[current]))timer=setTimeout(()=>draw(current+1),7000);};
  if(pauseButton){pauseButton.hidden=slides.length<2;pauseButton.onclick=()=>{paused=!paused;pauseButton.textContent=paused?'▶ Play':'Ⅱ Pause';pauseButton.setAttribute('aria-pressed',String(paused));schedule();};pauseButton.textContent=paused?'▶ Play':'Ⅱ Pause';}
  hero.addEventListener('mouseenter',()=>clearTimeout(timer));
  hero.addEventListener('mouseleave',schedule);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else schedule();});
  let startX=0;
  hero.addEventListener('touchstart',event=>{startX=event.changedTouches[0]?.screenX||0;},{passive:true});
  hero.addEventListener('touchend',event=>{const diff=(event.changedTouches[0]?.screenX||0)-startX;if(Math.abs(diff)>55)draw(current+(diff>0?-1:1));},{passive:true});
  slides.forEach((slide,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className='photo-dot';button.setAttribute('aria-label','Show photo '+(i+1));
    button.onclick=()=>draw(i);dots.append(button);
  });
  async function draw(index) {
    current=(index+slides.length)%slides.length;
    const turn=++serial, slide=slides[current];
    clearTimeout(timer);clearStage();
    if(isVideo(slide)){
      const fileId=driveId(slide.media)||slide.id;
      const wrap=document.createElement('div');wrap.className='hero-video-action';
      const frame=document.createElement('iframe');frame.title=slide.title||'Temple video';frame.src='https://drive.google.com/file/d/'+encodeURIComponent(fileId)+'/preview';frame.allow='autoplay; fullscreen';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';wrap.append(frame);stage.append(wrap);stage.classList.add('has-photo');
      $('heroSlideCaption').textContent=slide.title||'Temple video';$('photoStatus').textContent=(current+1)+' / '+slides.length+' · Video';
      $('photoFullscreen').onclick=()=>window.open('https://drive.google.com/file/d/'+encodeURIComponent(fileId)+'/view','_blank','noopener,noreferrer');
      [...dots.children].forEach((dot,i)=>dot.setAttribute('aria-current',i===current?'true':'false'));
      // Do not advance automatically while a devotee might be watching a video.
      return;
    }
    const image=new Image();image.alt='';
    const load=source=>new Promise(resolve=>{
      image.onload=()=>resolve(true);image.onerror=()=>resolve(false);
      if(source) image.src=source;else resolve(false);
    });
    const initial=thumbnail(slide.media)||slide.url;
    let ready=await load(initial);
    if(!ready&&driveId(slide.media)) ready=await load(await getPhoto(driveId(slide.media)));
    if(turn!==serial) return;
    if(ready){image.alt=slide.title||'Temple photograph';stage.querySelector('img')?.remove();stage.prepend(image);stage.classList.add('has-photo');$('photoFullscreen').onclick=()=>openImageViewer(image.src,slide.title);}else{stage.querySelector('img')?.remove();stage.classList.remove('has-photo');$('photoFullscreen').onclick=()=>{};}
    $('heroSlideCaption').textContent=slide.title||'Temple moments';
    $('photoStatus').textContent=(current+1)+' / '+slides.length+(ready?'':' · Unavailable');
    [...dots.children].forEach((dot,i)=>dot.setAttribute('aria-current',i===current?'true':'false'));
    schedule();
  }
  $('carousel').hidden=false;
  $('photoPrev').onclick=()=>draw(current-1);
  $('photoNext').onclick=()=>draw(current+1);
  $('carousel').onkeydown=event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();draw(current+(event.key==='ArrowLeft'?-1:1));
    }
  };
  draw(0);
}
async function loadTempleVisitCount(){
 const output=$('templeVisitCount');
 if(!output||!url(config.endpoint))return;
 const key='temple-visit-'+new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 let shouldCount=false;
 try{shouldCount=localStorage.getItem('temple-visit-day')!==key;}catch{}
 const endpoint=new URL(config.endpoint);
 endpoint.searchParams.set('view','visitors');
 if(shouldCount)endpoint.searchParams.set('hit','1');
 try{
  const response=await fetch(endpoint,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Visitor counter temporarily unavailable');
  const result=await response.json();
  if(!result?.ok||!Number.isFinite(Number(result.total)))throw Error('Visitor counter response unavailable');
  output.textContent=new Intl.NumberFormat('en-IN').format(Number(result.total));
  if(shouldCount)try{localStorage.setItem('temple-visit-day',key);}catch{}
 }catch(err){output.closest('.temple-visits')?.setAttribute('hidden','');console.warn('Visitor count:',err.message);}
}
(async()=>{
  $('brand').textContent=config.name;
  $('temple').innerHTML=splitTempleName(config.name);
  $('place').textContent=config.place;
  document.title=config.name;
  loadTempleVisitCount();
  // Hero pictures are exclusively controlled by the Carousel folder.
  if(!url(config.endpoint)) {
    $('notice').textContent='Temple listings will appear here when the site is connected to Google Sheets.';
    return;
  }
  for(const id of ['admin','request']) {
    const target=new URL(config.endpoint);
    target.searchParams.set('view',id);
    $(id).href=target.href;$(id).hidden=false;
  }
  $('notice').textContent='Loading temple information…';
  const fetchCatalog=async endpoint=>{
    const response=await fetch(endpoint,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(22000)});
    if(!response.ok) throw new Error('Catalog unavailable');
    const data=await response.json();
    if(!Array.isArray(data.sections)||!Array.isArray(data.content)) throw new Error('Unexpected catalog format');
    return data;
  };
  try {
    let data;
    try {data=await fetchCatalog(config.endpoint);$('notice').hidden=true;}
    catch {data=await fetchCatalog('./catalog.json');$('notice').textContent='Showing the last saved temple information. Live updates are temporarily unavailable.';}
    // Gallery/carousel folders are fetched independently when the catalog is stale
    // or a folder is temporarily unavailable. This avoids a blank slider on fallback.
    if(!(Array.isArray(data.driveCarousel)&&data.driveCarousel.length)||
       !(Array.isArray(data.driveGallery)&&data.driveGallery.length)) {
      try {
        const mediaUrl=new URL(config.endpoint);
        mediaUrl.searchParams.set('view','publicMedia');
        const response=await fetch(mediaUrl,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(16000)});
        if(!response.ok)throw new Error('Photo service unavailable');
        const albums=await response.json();
        if(Array.isArray(albums.driveCarousel)&&albums.driveCarousel.length)data.driveCarousel=albums.driveCarousel;
        if(Array.isArray(albums.driveGallery)&&albums.driveGallery.length)data.driveGallery=albums.driveGallery;
        if(Array.isArray(albums.drivePriests)&&albums.drivePriests.length)data.drivePriests=albums.drivePriests;
      } catch(error) {console.warn('Google Drive album lookup could not complete:',error.message);}
    }
    // Drive folder photos appear even if no Gallery catalog records were published.
    if(!data.sections.some(s=>s.slug==='gallery')){
      data.sections.push({id:'drive-gallery-section',slug:'gallery',title:'Gallery',summary:'Temple photographs',order:7,status:'Published'});
    }
    const sections=sorted(data.sections.filter(s=>!['carousel','events','shop'].includes(s.slug)));
    renderAnnouncements(data);
    for(const section of sections) $('filter').add(new Option(section.title,section.id));
    const published=new Set(sections.map(section=>section.slug));
    $('heroTimings').hidden=!published.has('timings');
    const route=()=>{
      // Restore horizontal navigation origin on every route; Home stays visible.
      const nav=$('nav');if(nav)nav.scrollLeft=0;
      const slug=location.hash.slice(1);
      $('filter').value=sections.find(s=>s.slug===slug)?.id||'';
      $('search').value='';catalogPage=0;render(data);
      const navToggle=$('mobileNavToggle');
      if(navToggle){navToggle.setAttribute('aria-expanded','false');document.querySelector('.strip')?.classList.remove('nav-open');}
      if(slug==='home'){window.scrollTo({top:0,behavior:'smooth'});return;}
      if(slug==='templeExtras'||slug==='templeLiveTV'){(slug==='templeLiveTV'?$('templeLiveTV'):$('templeExtras')).scrollIntoView({block:'start',behavior:'smooth'});return;}
      if(slug){const panel=$('sections').querySelector('#panel-'+CSS.escape(slug));(panel||$('browse')).scrollIntoView({block:'start',behavior:'smooth'});}
    };
    addEventListener('hashchange',route);
    $('nav').addEventListener('click',event=>{
      const link=event.target.closest('a');
      if(link?.hash===location.hash)route();
    });
    $('mobileNavToggle')?.addEventListener('click',()=>{
      const strip=document.querySelector('.strip'),opened=strip.classList.toggle('nav-open');
      $('mobileNavToggle').setAttribute('aria-expanded',String(opened));
    });
    $('search').addEventListener('input',()=>{catalogPage=0;render(data);});
    $('sort').addEventListener('change',()=>{catalogPage=0;render(data);});
    $('filter').addEventListener('change',()=>{
      const hash='#'+(sections.find(s=>s.id===$('filter').value)?.slug||'browse');
      history.replaceState(null,'',hash);catalogPage=0;render(data);
    });
    $('controls').hidden=true;
    // Initial load must preserve the hero position; only user navigation should scroll.
    const initialSlug=location.hash.slice(1);
    if(initialSlug && !['home','browse'].includes(initialSlug)) {route();}
    else { $('filter').value=''; render(data); requestAnimationFrame(()=>{window.scrollTo(0,0);if($('nav'))$('nav').scrollLeft=0;}); }
    try{carousel(data);}catch(error){console.warn('Carousel images unavailable:',error);}
    try{mountTempleExtras(data);}catch(error){console.error('Calendar/audio/channel loading issue:',error);}
  } catch(error) {console.error('Temple catalog initialisation:',error);$('notice').textContent='Temple information is temporarily unavailable. Please try refreshing.';}
})();

// Month navigation and weekday audio: data is maintained in the same Google Sheet.
const templeTZ='Asia/Kolkata';
const teluguWeek=['ఆది','సోమ','మంగళ','బుధ','గురు','శుక్ర','శని'];
let calendarAnchor=new Date(),extrasCatalog={festivals:[],audio:[]};
function templeToday(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:templeTZ,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const x=Object.fromEntries(p.map(z=>[z.type,z.value]));return x.year+'-'+x.month+'-'+x.day;}
function templeDateKey(y,m,d){return y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function drawTempleCalendar(){
 const y=calendarAnchor.getFullYear(),m=calendarAnchor.getMonth();
 $('calMonth').textContent=new Intl.DateTimeFormat('te-IN',{year:'numeric',month:'long'}).format(new Date(y,m,1));
 $('calWeekdays').innerHTML=teluguWeek.map(t=>'<span>'+t+'</span>').join('');
 const start=new Date(y,m,1).getDay(),length=new Date(y,m+1,0).getDate(),today=templeToday();
 const events=Array.isArray(extrasCatalog.festivals)?extrasCatalog.festivals:[];
 let days='';for(let n=0;n<start;n++)days+='<span class="calendar-blank"></span>';
 for(let d=1;d<=length;d++){
  const key=templeDateKey(y,m,d),hit=events.filter(e=>e.date===key),holiday=hit.some(e=>/^(holiday|public holiday)\s*[·:]/i.test(e.notes||''));
  days+='<button type="button" class="calendar-day'+(key===today?' is-today':'')+(hit.length?' has-festival':'')+(holiday?' is-holiday':'')+'" data-event-date="'+key+'" aria-label="'+esc(key+(hit.length?', '+hit.map(e=>e.title).join(', '):''))+'"><span>'+d+'</span>'+(hit.length?'<i aria-hidden="true"></i>':'')+'</button>';
 }
 $('calDays').innerHTML=days;
 const monthEvents=events.filter(e=>typeof e.date==='string'&&e.date.startsWith(y+'-'+String(m+1).padStart(2,'0')+'-')).sort((a,b)=>a.date.localeCompare(b.date));
 $('festivalMonthCount').textContent=monthEvents.length?monthEvents.length+' events this month':'No events this month';
 $('calEvents').innerHTML='<h3>ఈ నెల పండుగలు · Festivals & Holidays</h3>'+(monthEvents.length?monthEvents.map(e=>{
  const holiday=/^(holiday|public holiday)\s*[·:]/i.test(e.notes||''),label=holiday?'🇮🇳 Holiday':'🪔 Festival';
  return '<div class="festival-event"><time datetime="'+esc(e.date)+'">'+esc(e.date.slice(8))+'</time><div><strong>'+esc(e.title)+'</strong><span class="event-category'+(holiday?' holiday':'')+'">'+label+'</span>'+(e.notes?'<p>'+esc(e.notes.replace(/^(?:festival|holiday|public holiday)\s*[·:]\s*/i,''))+'</p>':'')+'</div></div>';
 }).join(''):'<p class="muted">No published observances for this month.</p>');
}
function mountTempleExtras(data){
 extrasCatalog={audio:Array.isArray(data.audio)?data.audio:[],festivals:Array.isArray(data.festivals)?data.festivals:[]};
 const today=templeToday(), parts=today.split('-').map(Number);calendarAnchor=new Date(parts[0],parts[1]-1,1);
 try{drawTempleCalendar();}catch(e){console.warn('Calendar display issue:',e);}
 const weekday=new Date(Date.UTC(parts[0],parts[1]-1,parts[2])).getUTCDay();
 try{initializeAudioGallery(extrasCatalog.audio,weekday);}catch(e){console.warn('Devotional song display issue:',e);}
 try{renderTempleLiveTV(data.liveTV||[]);}catch(e){console.warn('Live channels display issue:',e);}
}
// Devotional playlist: one featured track per weekday, plus unlimited other tracks (weekday=7).
const audioGallery={tracks:[],queue:[],current:-1,shuffle:false,repeat:false,mode:'daily',today:0};
const WEEK_NAMES=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
// A single Audio-sheet URL field supports either direct sound or YouTube video.
// YouTube channel and playlist links are intentionally excluded: each entry is one track.
function audioYouTubeId(record){return youtubeVideoId(String(record?.driveUrl||'').trim());}
function audioStreamURL(record){
 const source=String(record?.driveUrl||'').trim();
 if(!/^https:\/\//i.test(source)||audioYouTubeId(record))return '';
 try{
  const u=new URL(source);
  if(!['https:'].includes(u.protocol))return '';
  if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','www.youtu.be','youtube-nocookie.com','www.youtube-nocookie.com'].includes(u.hostname.toLowerCase()))return '';
 }catch{return '';}
 const drive=source.match(/(?:drive\.google\.com\/file\/d\/|[?&]id=)([A-Za-z0-9_-]+)/);
 return drive?'https://drive.google.com/uc?export=download&id='+encodeURIComponent(drive[1]):source;
}
let activeYouTubePlayer=null, audioLoadGeneration=0;
let youtubeApiPromise=null;
function loadAudioYouTubeApi(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 if(youtubeApiPromise)return youtubeApiPromise;
 youtubeApiPromise=new Promise((resolve,reject)=>{
  let done=false;const settle=(v,e)=>{if(done)return;done=true;clearTimeout(timer);if(e){youtubeApiPromise=null;reject(e);}else resolve(v);};
  const timer=setTimeout(()=>settle(null,new Error('YouTube API timeout')),8500);
  const previous=window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady=()=>{try{previous?.();}catch{}settle(window.YT);};
  if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
   const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;
   script.onerror=()=>settle(null,new Error('YouTube API failed'));document.head.append(script);
  }
 });
 return youtubeApiPromise;
}
function stopAudioPlayback(){
 audioLoadGeneration++;
 const audio=document.getElementById('templeAudioPlayer');if(audio){audio.pause();audio.removeAttribute('src');audio.load();}
 if(activeYouTubePlayer){try{activeYouTubePlayer.destroy();}catch{}activeYouTubePlayer=null;}
}
function audioPlayCurrent(){
 const audio=document.getElementById('templeAudioPlayer');
 if(audio){const promise=audio.play();promise?.catch?.(()=>{});return;}
 try{activeYouTubePlayer?.playVideo();}catch{}
}
function audioPauseCurrent(){
 document.getElementById('templeAudioPlayer')?.pause();
 try{activeYouTubePlayer?.pauseVideo();}catch{}
}
function audioListOrder(){return audioGallery.tracks.map((_,i)=>i);}
function audioShuffle(queue){
 const result=[...queue];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
 return result;
}
function audioQueueMode(mode,selected){
 audioGallery.mode=mode;
 let queue=audioListOrder();
 if(mode==='gallery')queue=queue.filter(i=>Number(audioGallery.tracks[i].weekday)===7);
 if(mode==='weekday')queue=queue.filter(i=>Number(audioGallery.tracks[i].weekday)<7);
 if(audioGallery.shuffle)queue=audioShuffle(queue);
 if(selected!=null&&queue.includes(selected))queue=[selected,...queue.filter(i=>i!==selected)];
 audioGallery.queue=queue;
 return queue.length?queue[0]:-1;
}
function audioSetTrack(index,autoplay){
 if(index<0||!audioGallery.tracks[index])return;
 stopAudioPlayback();
 const generation=audioLoadGeneration;
 audioGallery.current=index;
 const record=audioGallery.tracks[index];
 const container=$('weekdayAudio');
 const youtubeId=audioYouTubeId(record);
 const cover=record.imageUrl?'<img class="audio-cover" loading="lazy" src="'+esc(thumbnail(record.imageUrl))+'" alt="'+esc(record.title)+' cover">':'<div class="audio-cover audio-cover-placeholder">'+(youtubeId?'▶':'♫')+'</div>';
 const day=Number(record.weekday)===7?'Other songs':WEEK_NAMES[Number(record.weekday)];
 const format=youtubeId?'▶':'♫';
 const stream=audioStreamURL(record);
 const playerMarkup=youtubeId?'<div class="devotional-video-frame"><div id="templeYoutubePlayer" aria-label="YouTube video player"></div></div>':stream?'<audio id="templeAudioPlayer" controls preload="metadata" src="'+esc(stream)+'">Your browser does not support audio.</audio>':'<p class="audio-empty">⚠️ No playable URL has been entered. Add an MP3, Cloudinary or YouTube video link in Admin.</p>';
 container.innerHTML='<div class="audio-song-wrap '+(youtubeId?'audio-video-mode':'')+'">'+(youtubeId?'':cover)+'<div class="audio-song-details"><div class="audio-current-day">'+esc(day)+' · '+esc(format)+'</div><h3>'+esc(record.title)+'</h3>'+playerMarkup+'<p id="templeAudioError" class="audio-stream-error" role="status" hidden>Playback unavailable. Verify the link is public, embeddable, and supported by the provider.</p></div></div>';
 if(youtubeId){
  const fallback=()=>{if(generation!==audioLoadGeneration)return;const box=container.querySelector('.devotional-video-frame');if(box)box.innerHTML='<iframe title="'+esc(record.title)+'" src="https://www.youtube.com/embed/'+youtubeId+'?rel=0&playsinline=1" loading="eager" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';};
  loadAudioYouTubeApi().then(YT=>{
   if(generation!==audioLoadGeneration||!document.getElementById('templeYoutubePlayer'))return;
   activeYouTubePlayer=new YT.Player('templeYoutubePlayer',{
    videoId:youtubeId,
    playerVars:{playsinline:1,rel:0,enablejsapi:1,origin:location.origin},
    events:{
     onReady:event=>{if(generation===audioLoadGeneration&&autoplay){try{event.target.playVideo();}catch{}}},
     onStateChange:event=>{if(generation===audioLoadGeneration&&event.data===YT.PlayerState.ENDED)audioNext(true);},
     onError:()=>{if(generation===audioLoadGeneration){const msg=$('templeAudioError');if(msg)msg.hidden=false;}}
    }
   });
  }).catch(()=>{if(generation===audioLoadGeneration){
   fallback();
   // Standard YouTube iframe is sufficient when the API is unavailable.
  }});
 }else{
  const player=$('templeAudioPlayer');
  if(!player){renderAudioGallery();return;}
  player.addEventListener('ended',()=>audioNext(true));
  player.addEventListener('error',()=>{const msg=$('templeAudioError');if(msg)msg.hidden=false;});
  if(autoplay){const promise=player.play();promise?.catch?.(()=>{});}
 }
 renderAudioGallery();
}
function audioNext(autoplay){
 const q=audioGallery.queue;if(!q.length)return;
 const currentPos=q.indexOf(audioGallery.current);
 if(currentPos===q.length-1&&!audioGallery.repeat){audioPauseCurrent();$('audioPlaylistStatus').textContent='Playlist complete · Select Play all to listen again';return;}
 const next=q[(currentPos+1+q.length)%q.length];audioSetTrack(next,autoplay);
}
function audioPrev(){const q=audioGallery.queue;if(!q.length)return;const i=q.indexOf(audioGallery.current);audioSetTrack(q[(i-1+q.length)%q.length],true);}
function renderAudioGallery(){
 const ag=audioGallery,active=ag.current;
 $('audioWeek').innerHTML=WEEK_NAMES.map((day,n)=>{
  const index=ag.tracks.findIndex(t=>Number(t.weekday)===n);
  return '<button type="button" class="audio-week-chip'+(n===ag.today?' current':'')+(index===active?' is-selected':'')+'" data-audio-week="'+n+'" '+(index<0?'disabled':'')+'>'+esc(teluguWeek[n]+' · '+day)+'</button>';
 }).join('');
 const grid=$('audioGalleryTracks');
 grid.innerHTML=ag.tracks.length?ag.tracks.map((track,i)=>'<button type="button" class="audio-track'+(i===active?' active':'')+'" data-audio-index="'+i+'" aria-current="'+(i===active?'true':'false')+'"><span class="audio-track-icon">'+(i===active?'♫':'▶')+'</span><span><strong>'+esc(track.title)+'</strong><small>'+esc(Number(track.weekday)===7?'Audio gallery':WEEK_NAMES[Number(track.weekday)])+' · '+(audioYouTubeId(track)?'YouTube':'MP3 / audio')+'</small></span></button>').join(''):'<p class="muted">Add published tracks in the Audio sheet to see your playlist here.</p>';
 const status=$('audioPlaylistStatus');if(status)status.textContent=(active>=0?String(active+1)+' of '+ag.tracks.length+' songs':'No song selected')+(ag.shuffle?' · Shuffle on':'');
 const sh=$('audioShuffle');sh.setAttribute('aria-pressed',String(ag.shuffle));sh.textContent=ag.shuffle?'⇄ Shuffle on':'⇄ Shuffle';
 const rep=$('audioRepeat');rep.setAttribute('aria-pressed',String(ag.repeat));rep.textContent=ag.repeat?'↻ Repeat on':'↻ Repeat';
}
function initializeAudioGallery(records,today){
 const tracks=(Array.isArray(records)?records:[]).filter(r=>Number.isInteger(Number(r.weekday))&&Number(r.weekday)>=0&&Number(r.weekday)<=7);
 audioGallery.tracks=tracks;audioGallery.today=today;audioGallery.shuffle=false;audioGallery.repeat=false;
 const todayIndex=tracks.findIndex(r=>Number(r.weekday)===today);
 const selected=todayIndex>=0?todayIndex:(tracks.length?0:-1);
 audioQueueMode('all',selected);
 if(selected>=0)audioSetTrack(selected,false);
 else{$('weekdayAudio').innerHTML='<div class="audio-empty"><strong>No songs published</strong><p>Add weekday or gallery tracks in Admin → Daily audio.</p></div>';renderAudioGallery();}
}
$('audioWeek').addEventListener('click',event=>{
 const b=event.target.closest('[data-audio-week]');if(!b)return;
 const i=audioGallery.tracks.findIndex(t=>Number(t.weekday)===Number(b.dataset.audioWeek));
 if(i>=0){audioQueueMode('all',i);audioSetTrack(i,true);}
});
$('audioGalleryTracks').addEventListener('click',event=>{
 const b=event.target.closest('[data-audio-index]');if(!b)return;
 const i=Number(b.dataset.audioIndex);audioQueueMode('all',i);audioSetTrack(i,true);
});
$('audioPlayAll').addEventListener('click',()=>{const i=audioQueueMode('all');if(i>=0)audioSetTrack(i,true);});
$('audioPlayGallery').addEventListener('click',()=>{const i=audioQueueMode('gallery');if(i>=0)audioSetTrack(i,true);});
$('audioShuffle').addEventListener('click',()=>{
 audioGallery.shuffle=!audioGallery.shuffle;
 const i=audioQueueMode(audioGallery.mode,audioGallery.current);
 if(i>=0)renderAudioGallery();
});
$('audioRepeat').addEventListener('click',()=>{audioGallery.repeat=!audioGallery.repeat;renderAudioGallery();});
$('audioNext').addEventListener('click',()=>audioNext(true));
$('audioPrev').addEventListener('click',audioPrev);

// Full temple history, with image/video carousel and in-dialog link previews.
let historyState={records:[],index:0,slide:0};
function safeHistoryURL(input){
 try{const u=new URL(String(input||'').trim());return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
function historyIsImage(url){
 try{const u=new URL(url);return /\.(?:png|jpe?g|webp|gif|avif|svg)(?:$|[?#])/i.test(u.pathname)||/^(?:images\.openai\.com|upload\.wikimedia\.org|images\.unsplash\.com)$/i.test(u.hostname);}catch{return false;}
}
function historyIsMap(url){try{const h=new URL(url).hostname;return /(^|\.)(google\.[a-z.]+|google\.com|maps\.google\.com|openstreetmap\.org)$/.test(h)&&/maps|place|directions|search/i.test(url);}catch{return false;}}
function historyMapEmbed(url){
 const u=new URL(url),path=decodeURIComponent(u.pathname);
 if(/\/maps\/dir\//i.test(path)){
  const stops=path.split('/maps/dir/')[1].split('/').filter(Boolean);
  if(stops.length>=2)return 'https://maps.google.com/maps?output=embed&saddr='+encodeURIComponent(stops[0].replace(/\+/g,' '))+'&daddr='+encodeURIComponent(stops[stops.length-1].replace(/\+/g,' '));
 }
 const query=u.searchParams.get('query')||u.searchParams.get('q')||path.match(/\/maps\/(?:place|search)\/([^/]+)/)?.[1]||'Tirumala Tirupati';
 return 'https://maps.google.com/maps?output=embed&q='+encodeURIComponent(query.replace(/\+/g,' '));
}
function historyPreviewKind(url){
 if(historyIsImage(url))return 'image';
 if(historyIsMap(url))return 'map';
 if(/\.(?:pdf)(?:$|[?#])/i.test(url))return 'pdf';
 if(/(?:youtube\.com|youtu\.be)/i.test(new URL(url).hostname))return 'youtube';
 return 'website';
}
function historyYoutubeEmbed(url){
 const u=new URL(url),h=u.hostname.toLowerCase();
 let id='';
 if(h==='youtu.be'||h==='www.youtu.be')id=u.pathname.split('/')[1];
 else if(/(^|\.)youtube\.com$/.test(h))id=u.searchParams.get('v')||u.pathname.match(/^\/(?:live|shorts|embed)\/([a-zA-Z0-9_-]{11})/)?.[1];
 return /^[a-zA-Z0-9_-]{11}$/.test(id||'')?'https://www.youtube-nocookie.com/embed/'+id+'?rel=0':'';
}
function historyUrlIsImageLink(target){
 try {const u=new URL(target);return historyIsImage(target)||u.hostname==='images.openai.com'||u.hostname==='commons.wikimedia.org'&&/\/wiki\/File:/.test(u.pathname);}catch{return false;}
}
function historyImageSource(target){
 try {const u=new URL(target);if(u.hostname==='commons.wikimedia.org'&&/\/wiki\/File:/.test(u.pathname))return 'https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(decodeURIComponent(u.pathname.split('/').pop()).replace(/^File:/,''));return u.href;}catch{return '';}
}
function historyLinkedImage(label,target){
 const src=historyImageSource(target);
 return '<figure class="history-pasted-figure"><a href="'+esc(target)+'" data-history-preview="1" class="history-inline-image"><img src="'+esc(src)+'" alt="'+esc(label||'Temple photograph')+'" loading="lazy"><span>'+esc(label||'View temple photograph')+'</span></a></figure>';
}
function historyLinkedMap(label,target){
 const embed=historyMapEmbed(target);
 return '<figure class="history-map-card"><figcaption>📍 '+esc(label||'Map & directions')+'</figcaption><iframe loading="lazy" title="'+esc(label||'Temple location map')+'" src="'+esc(embed)+'" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><a href="'+esc(target)+'" class="history-content-link" data-history-preview="1">View full map in this popup ↗</a></figure>';
}
function historyInlineMarkdown(text,context){
 const tokens=[];
 const insert=(markup)=>{const key='HISTORYTOKEN'+tokens.length+'END';tokens.push(markup);return key;};
 let raw=String(text||'');
 // Links are escaped once, after detecting Markdown. A labelled image URL pasted from ChatGPT
 // becomes a real figure, rather than plain text that requires another click.
 raw=raw.replace(/!?\[([^\]]*)\]\((https:\/\/[^\s)]+)(?:\s+"[^"]*")?\)/g,(_whole,label,url)=>{
  const safe=safeHistoryURL(url.replace(/&amp;/g,'&'));
  if(!safe)return label;
  if(historyUrlIsImageLink(safe))return insert(historyLinkedImage(label,safe));
  if(historyIsMap(safe)&&context==='block')return insert(historyLinkedMap(label,safe));
  return insert('<a href="'+esc(safe)+'" data-history-preview="1" class="history-content-link">'+esc(label||safe)+'</a>');
 });
 // Convert bare HTTPS URLs too, without reprocessing URLs inside inserted HTML.
 raw=raw.replace(/(^|[\s(])(https:\/\/[^\s<>"'\])]+)(?=$|[\s)])/g,(_all,space,url)=>{
  const safe=safeHistoryURL(url);if(!safe)return space+url;
  if(historyUrlIsImageLink(safe)&&context==='block')return space+insert(historyLinkedImage('Temple photograph',safe));
  if(historyIsMap(safe)&&context==='block')return space+insert(historyLinkedMap('View route',safe));
  return space+insert('<a href="'+esc(safe)+'" data-history-preview="1" class="history-content-link">'+esc(safe)+'</a>');
 });
 let out=esc(raw).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,'<em>$1</em>');
 tokens.forEach((markup,i)=>{out=out.replace('HISTORYTOKEN'+i+'END',markup);});
 return out;
}
function historyIsDivider(line){return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);}
function historyTable(lines){
 const rows=lines.filter(line=>!historyIsDivider(line)).map(line=>line.trim().replace(/^\||\|$/g,'').split('|').map(cell=>cell.trim()));
 if(!rows.length)return '';
 const header=rows.shift();
 const cells=(row,tag)=>'<tr>'+row.map(cell=>'<'+tag+'>'+historyInlineMarkdown(cell)+'</'+tag+'>').join('')+'</tr>';
 return '<div class="history-table-wrap"><table class="history-pasted-table"><thead>'+cells(header,'th')+'</thead><tbody>'+rows.map(row=>cells(row,'td')).join('')+'</tbody></table></div>';
}
function formatTempleHistoryText(source){
 const value=String(source||'').trim();
 if(value.startsWith('[[rich-html]]')){
  // Markup from the Admin rich editor is sanitized; linked figures and tables are preserved.
  return TempleRich.html(value);
 }
 const lines=value.replace(/\r\n?/g,'\n').split('\n');
 const parts=[],paragraph=[];
 const flush=()=>{if(!paragraph.length)return;const text=paragraph.splice(0).join(' ').trim();if(!text)return;
  if(/^(?:!?\[[^\]]*\]\(https:\/\/[^\s)]+\)|https:\/\/\S+)$/.test(text)){
   parts.push('<div class="history-media-block">'+historyInlineMarkdown(text,'block')+'</div>');
  }else parts.push('<p>'+historyInlineMarkdown(text)+'</p>');
 };
 let i=0;
 while(i<lines.length){const raw=lines[i],line=raw.trim();
  if(!line){flush();i++;continue;}
  // Standard Markdown tables pasted from ChatGPT, including GFM separator rows.
  if(line.includes('|')&&i+1<lines.length&&historyIsDivider(lines[i+1])){
   flush();const table=[line,lines[i+1]];i+=2;
   while(i<lines.length&&lines[i].trim().includes('|'))table.push(lines[i++]);
   parts.push(historyTable(table));continue;
  }
  const heading=line.match(/^(#{1,5})\s+(.+)$/);
  if(heading){flush();const level=Math.min(4,heading[1].length+1);parts.push('<h'+level+'>'+historyInlineMarkdown(heading[2])+'</h'+level+'>');i++;continue;}
  if(/^[-*_]{3,}$/.test(line)){flush();parts.push('<hr>');i++;continue;}
  if(/^\s*[-*+]\s+/.test(raw)||/^\s*\d+[.)]\s+/.test(raw)){
   flush();const ordered=/^\s*\d+[.)]\s+/.test(raw),li=[];
   while(i<lines.length&&new RegExp(ordered?'^\\s*\\d+[.)]\\s+':'^\\s*[-*+]\\s+').test(lines[i])){
    li.push('<li>'+historyInlineMarkdown(lines[i].trim().replace(ordered?/^\d+[.)]\s+/:/^[-*+]\s+/,''))+'</li>');i++;
   }
   parts.push('<'+(ordered?'ol':'ul')+'>'+li.join('')+'</'+(ordered?'ol':'ul')+'>');continue;
  }
  if(/^(?:!\[[^\]]*\]|\[[^\]]+\])\(https:\/\/[^\s)]+\)$/.test(line)||/^https:\/\/\S+$/.test(line)){
   flush();parts.push('<div class="history-media-block">'+historyInlineMarkdown(line,'block')+'</div>');i++;continue;
  }
  paragraph.push(line);i++;
 }
 flush();return parts.join('\n');
}

function closeHistoryPreview(){
 const preview=$('historyPreview');if(!preview)return;
 preview.hidden=true;$('templeHistoryDialog').classList.remove('history-preview-active');
 $('historyPreviewMedia').replaceChildren();
 $('historyPreviewStatus').textContent='';
 $('historyPreviewTitle').textContent='Preview';
 $('historyDialogClose').focus({preventScroll:true});
}
function openHistoryPreview(input,title){
 const url=safeHistoryURL(input);if(!url)return;
 const kind=historyPreviewKind(url),body=$('historyPreviewMedia');
 const preview=$('historyPreview');preview.hidden=false;
 $('templeHistoryDialog').classList.add('history-preview-active');
 $('historyPreviewTitle').textContent=String(title||'Temple history link').slice(0,120);
 $('historyPreviewStatus').textContent='';
 body.replaceChildren();
 const external=$('historyPreviewExternal');external.href=url;
 // The fallback is deliberately inside the popup; normal click never leaves the website.
 external.hidden=kind==='image';
 if(kind==='image'){
  const img=document.createElement('img');img.alt=title||'Temple history image';img.src=historyImageSource(url);
  img.onerror=()=>{$('historyPreviewStatus').textContent='The image could not be loaded. Its host may block embedding.';external.hidden=false;};body.append(img);
 }else{
  const frame=document.createElement('iframe');frame.title=title||'Temple history preview';frame.loading='eager';frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.setAttribute('allow','fullscreen; autoplay; encrypted-media; picture-in-picture');
  frame.allowFullscreen=true;
  const embed=kind==='map'?historyMapEmbed(url):kind==='youtube'?historyYoutubeEmbed(url):/drive\.google\.com$/.test(new URL(url).hostname)?url.replace(/\/view(?:\?.*)?$/,'/preview'):url;
  if(!embed){$('historyPreviewStatus').textContent='This link cannot be embedded.';}else{frame.src=embed;body.append(frame);}
  $('historyPreviewStatus').textContent=kind==='website'?'Some websites disable embedded viewing. If the page stays blank, use the fallback link below.':kind==='map'?'Map preview. Directions and map controls depend on the provider.':'';
 }
 $('historyPreviewBack').focus({preventScroll:true});
}
function showTempleHistory(index){
 const record=historyState.records[index];if(!record)return;
 closeHistoryPreview();historyState.index=index;historyState.slide=0;
 $('historyDialogTitle').textContent=record.title;
 $('historyDialogText').innerHTML=formatTempleHistoryText(record.fullText||record.shortText||'');
 const previousX=window.scrollX,previousY=window.scrollY;
 paintTempleHistory();$('templeHistoryDialog').showModal();
 $('templeHistoryDialog').scrollTop=0;$('historyDialogText').scrollTop=0;
 window.scrollTo({left:previousX,top:previousY,behavior:'instant'});
 requestAnimationFrame(()=>window.scrollTo({left:previousX,top:previousY,behavior:'instant'}));
}
function paintTempleHistory(){
 const r=historyState.records[historyState.index];if(!r)return;
 const photos=r.photos||[],i=historyState.slide;
 $('historyDialogPhoto').innerHTML=photos.length?'<div class="history-large-photo"><img alt="'+esc(r.title)+'" src="'+esc(thumbnail(photos[i].media))+'" data-drive="'+esc(photos[i].id)+'"></div>'+(photos.length>1?'<div class="history-photo-controls"><button type="button" data-history-move="-1">← Previous</button><span>'+(i+1)+' / '+photos.length+'</span><button type="button" data-history-move="1">Next →</button></div>':''):(historyImage(r)?'<div class="history-large-photo"><img src="'+esc(historyImage(r))+'" alt="Illustrative artwork for '+esc(r.title)+'"><span class="heritage-art-label">Artistic illustration</span></div>':'<div class="history-image-placeholder">🛕</div>');
 hydrateDriveImages();
}
$('historyDialogClose').onclick=()=>{closeHistoryPreview();$('templeHistoryDialog').close();};
$('historyPreviewBack').onclick=closeHistoryPreview;
$('templeHistoryDialog').addEventListener('close',closeHistoryPreview);
$('templeHistoryDialog').addEventListener('cancel',e=>{if(!$('historyPreview').hidden){e.preventDefault();closeHistoryPreview();}});
$('templeHistoryDialog').addEventListener('click',e=>{
 if(e.target===$('templeHistoryDialog')){$('templeHistoryDialog').close();return;}
 const previewLink=e.target.closest('#historyDialogText a[href]');
 if(previewLink){e.preventDefault();openHistoryPreview(previewLink.href,previewLink.textContent.trim()||previewLink.querySelector('img')?.alt||'Temple history link');return;}
 const pasted=e.target.closest('#historyDialogText img');
 if(pasted&&!pasted.closest('a')){e.preventDefault();openHistoryPreview(pasted.currentSrc||pasted.src,pasted.alt||'Temple photograph');return;}
 const photo=e.target.closest('.history-large-photo img');
 if(photo && photo.closest('.history-large-photo')){const r=historyState.records[historyState.index],p=r.photos?.[historyState.slide];const target=p?.id?'https://drive.google.com/file/d/'+encodeURIComponent(p.id)+'/view':photo.currentSrc||photo.src;openHistoryPreview(target,r.title);return;}
 const b=e.target.closest('[data-history-move]');if(b){const r=historyState.records[historyState.index],len=r.photos.length;historyState.slide=(historyState.slide+Number(b.dataset.historyMove)+len)%len;paintTempleHistory();}
});
document.addEventListener('click',e=>{
 if(e.target.closest('#galleryOpenAll')){if(galleryViewerItems.length)openGalleryViewer(0);return;}
 const more=e.target.closest('#historySeeMore');
 if(more){const grid=document.querySelector('.temple-history-cards');if(!grid)return;const expanded=more.getAttribute('aria-expanded')==='true';if(expanded){grid.querySelectorAll('[data-history-extra]').forEach(n=>n.remove());more.textContent='See all '+historyState.records.length+' temples →';}else{historyState.records.slice(3).forEach((r,i)=>{const card=document.createElement('article');card.className='temple-history-card';card.dataset.historyExtra='true';const coverSrc=historyImage(r);const cover=coverSrc?'<img loading="lazy" src="'+esc(coverSrc)+'" alt="'+esc(r.title)+'">':'<div class="history-image-placeholder">🛕</div>';card.innerHTML=cover+'<div class="history-summary"><h3>'+esc(r.title)+'</h3><p>'+esc(r.shortText||'Learn about this sacred place.')+'</p><button type="button" class="mini-button" data-history-index="'+(i+3)+'">More details →</button></div>';grid.append(card);});more.textContent='Show fewer temples ↑';hydrateDriveImages();}more.setAttribute('aria-expanded',String(!expanded));return;}
 const b=e.target.closest('[data-history-index]');if(b){e.preventDefault();showTempleHistory(Number(b.dataset.historyIndex));}});
$('openPanchang').onclick=()=>{
 const date=templeToday();const events=(extrasCatalog.festivals||[]).filter(e=>e.date===date);
 $('panchangTodayBody').innerHTML='<p class="panchang-date">'+esc(new Intl.DateTimeFormat('te-IN',{timeZone:templeTZ,dateStyle:'full'}).format(new Date()))+'</p><h3>Today’s temple observances</h3>'+(events.length?events.map(e=>'<article><strong>'+esc(e.title)+'</strong><p>'+esc(e.notes||'')+'</p></article>').join(''):'<p>No temple festival has been published for today.</p>');
 $('panchangDialog').showModal();
};
$('panchangClose').onclick=()=>$('panchangDialog').close();
$('panchangDialog').addEventListener('click',e=>{if(e.target===$('panchangDialog'))$('panchangDialog').close();});
$('calPrev').onclick=()=>{calendarAnchor.setMonth(calendarAnchor.getMonth()-1);drawTempleCalendar();};
$('calNext').onclick=()=>{calendarAnchor.setMonth(calendarAnchor.getMonth()+1);drawTempleCalendar();};
$('calToday').onclick=()=>{const p=templeToday().split('-').map(Number);calendarAnchor=new Date(p[0],p[1]-1,1);drawTempleCalendar();};
$('calDays').onclick=event=>{const b=event.target.closest('[data-event-date]');if(!b)return;const matched=extrasCatalog.festivals.filter(e=>e.date===b.dataset.eventDate); if(matched.length){const festivalDetails=$('festivalDisclosure');if(festivalDetails)festivalDetails.open=true;} if(matched.length)$('calEvents').innerHTML='<h3>'+esc(b.dataset.eventDate)+'</h3>'+matched.map(e=>'<div class="festival-event"><strong>'+esc(e.title)+'</strong><p>'+esc(e.notes||'')+'</p></div>').join('');};
let festivalViewFilter='all';
function drawFestivalAgenda(){
 const records=(extrasCatalog.festivals||[]).filter(r=>r.date>='2026-11-01'&&r.date<='2027-12-31')
  .filter(r=>festivalViewFilter==='all'||(festivalViewFilter==='holiday'?/^(holiday|public holiday)\s*[·:]/i.test(r.notes||''):!/^(holiday|public holiday)\s*[·:]/i.test(r.notes||'')))
  .sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
 const groups=new Map();for(const r of records){const key=r.date.slice(0,7);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 $('festivalAgenda').innerHTML=[...groups.entries()].map(([month,list])=>{
  const parts=month.split('-').map(Number),label=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric'}).format(new Date(parts[0],parts[1]-1,1));
  return '<section class="festival-month-group"><h3>'+esc(label)+' · '+list.length+' events</h3><div class="festival-month-grid">'+list.map(r=>'<article class="festival-agenda-item"><time datetime="'+esc(r.date)+'">'+esc(r.date.slice(8))+'</time><div><strong>'+esc(r.title)+'</strong><small>'+esc(r.notes||'')+'</small></div></article>').join('')+'</div></section>';
 }).join('')||'<p class="muted">There are no published events for this filter.</p>';
 document.querySelectorAll('#festivalFilters button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.festivalFilter===festivalViewFilter)));
}
const festivalDialog=$('festivalDialog');
$('festivalShowAll').onclick=()=>{festivalViewFilter='all';drawFestivalAgenda();festivalDialog.showModal();};
$('festivalDialogClose').onclick=()=>festivalDialog.close();
$('festivalFilters').onclick=e=>{const btn=e.target.closest('[data-festival-filter]');if(btn){festivalViewFilter=btn.dataset.festivalFilter;drawFestivalAgenda();}};
festivalDialog.onclick=e=>{if(e.target===festivalDialog)festivalDialog.close();};
// Extras render after the content panels have loaded successfully.

// Accessible fullscreen photo viewer: galleries use the whole collection, not a single image.
let viewerPhotos=[],viewerIndex=0,viewerTimer=null,viewerPlaying=false,viewerFrameSerial=0;
const viewer=$('imageViewer');
function stopViewerSlideShow(){clearInterval(viewerTimer);viewerTimer=null;viewerPlaying=false;$('viewerPlay').textContent='▶ Start slideshow';$('viewerPlay').setAttribute('aria-pressed','false');}
function drawViewerFrame(){
  const record=viewerPhotos[viewerIndex];if(!record)return;
  const img=$('fullImage'), serial=++viewerFrameSerial;
  img.alt=record.title||'Temple photograph';
  $('viewerTitle').textContent=record.title||'Temple photograph';
  $('viewerCount').textContent=(viewerIndex+1)+' / '+viewerPhotos.length;
  $('viewerPrev').hidden=$('viewerNext').hidden=$('viewerPlay').hidden=viewerPhotos.length<2;
  const src=record.src||'';
  if(record.id){img.onerror=async()=>{
    const backup=await getPhoto(record.id);
    if(serial!==viewerFrameSerial||!backup)return;
    img.onerror=null;img.src=backup;
  };}else img.onerror=null;
  img.src=src;
  for(const button of $('viewerThumbnails').children){button.setAttribute('aria-current',String(Number(button.dataset.viewerIndex)===viewerIndex));}
  $('viewerThumbnails').children[viewerIndex]?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
}
function setViewerFrames(photos,index){
  if(!photos.length)return;
  stopViewerSlideShow();viewerPhotos=photos;viewerIndex=Math.max(0,Math.min(index,photos.length-1));
  $('viewerThumbnails').innerHTML=photos.length>1?photos.map((record,i)=>'<button type="button" data-viewer-index="'+i+'" aria-label="Show image '+(i+1)+': '+esc(record.title)+'"><img loading="lazy" src="'+esc(record.src)+'" alt=""></button>').join(''):'';
  $('viewerThumbnails').hidden=photos.length<2; $('viewerPreviews').hidden=photos.length<2; $('viewerPreviews').setAttribute('aria-pressed','true'); $('viewerPreviews').textContent='▤ Hide previews';
  if(!viewer.open)viewer.showModal();drawViewerFrame();
}
function openImageViewer(src,title){if(!src)return;setViewerFrames([{src,title:title||'Temple image',id:''}],0);}
function openGalleryViewer(index){const photos=galleryViewerItems.map(record=>({title:record.title||'Temple photograph',id:driveId(record.media),src:gallerySrc(record)}));setViewerFrames(photos,index);}
function moveViewer(delta){if(viewerPhotos.length<2)return;viewerIndex=(viewerIndex+delta+viewerPhotos.length)%viewerPhotos.length;drawViewerFrame();}
$('closeImageViewer').onclick=()=>viewer.close();
$('viewerPrev').onclick=()=>moveViewer(-1);
$('viewerNext').onclick=()=>moveViewer(1);
$('viewerPreviews').onclick=()=>{const previews=$('viewerThumbnails'),show=previews.hidden;previews.hidden=!show;$('viewerPreviews').setAttribute('aria-pressed',String(show));$('viewerPreviews').textContent=show?'▤ Hide previews':'▤ Show previews';};
$('viewerPlay').onclick=()=>{if(viewerPlaying){stopViewerSlideShow();return;}if(viewerPhotos.length<2)return;viewerPlaying=true;$('viewerPlay').textContent='Ⅱ Pause slideshow';$('viewerPlay').setAttribute('aria-pressed','true');viewerTimer=setInterval(()=>{if(!document.hidden)moveViewer(1);},5000);};
$('viewerThumbnails').onclick=event=>{const target=event.target.closest('[data-viewer-index]');if(target){viewerIndex=Number(target.dataset.viewerIndex);drawViewerFrame();}};
viewer.addEventListener('close',()=>{stopViewerSlideShow();viewerPhotos=[];$('fullImage').removeAttribute('src');});
viewer.addEventListener('click',event=>{if(event.target===viewer)viewer.close();});
viewer.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();moveViewer(event.key==='ArrowLeft'?-1:1);}});
let viewerStartX=0;
viewer.addEventListener('touchstart',event=>{viewerStartX=event.changedTouches[0]?.screenX||0;},{passive:true});
viewer.addEventListener('touchend',event=>{const distance=(event.changedTouches[0]?.screenX||0)-viewerStartX;if(Math.abs(distance)>55)moveViewer(distance>0?-1:1);},{passive:true});
document.addEventListener('click',event=>{
  const galleryButton=event.target.closest('[data-gallery-index]');
  if(galleryButton){event.preventDefault();openGalleryViewer(Number(galleryButton.dataset.galleryIndex));return;}
  const priestImage=event.target.closest('[data-priest-image]');
  if(priestImage){event.preventDefault();const img=priestImage.querySelector('img');if(img)openImageViewer(img.currentSrc||img.src,img.alt);return;}
  const img=event.target.closest('.about-flex img,.priest-preview img,.publicSection .card img');
  if(img){event.preventDefault();openImageViewer(img.currentSrc||img.src,img.alt);}
});


function templeLiveEmbed(link){
 try {
  const u=new URL(link);const host=u.hostname.toLowerCase().replace(/^www\./,'').replace(/^m\./,'');
  if(!['youtube.com','youtube-nocookie.com','youtu.be'].includes(host))return '';
  let id='';
  if(host==='youtu.be')id=u.pathname.split('/')[1]||'';
  else if(u.pathname==='/watch')id=u.searchParams.get('v')||'';
  else if(/^\/(?:live|shorts|embed)\//.test(u.pathname))id=u.pathname.split('/')[2]||'';
  if(/^[a-zA-Z0-9_-]{11}$/.test(id))return 'https://www.youtube-nocookie.com/embed/'+id+'?rel=0';
  const channel=u.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{22})\/?/);
  if(channel)return 'https://www.youtube.com/embed/live_stream?channel='+encodeURIComponent(channel[1]);
 }catch(_){}
 return '';
}
let liveTVFullList=[];
function templeLiveCard(record,modal){
 const source=templeLiveEmbed(record.youtubeUrl||'');
 const heading=esc(record.title||'Devotional channel');
 const frame=source?'<iframe title="'+heading+'" loading="lazy" src="'+esc(source)+'" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>':'<div class="temple-live-unavailable">This channel has no supported YouTube link.</div>';
 return '<article class="temple-live-card"><div class="temple-live-frame">'+frame+'</div><div class="temple-live-details"><h3>'+heading+'</h3>'+(record.description?'<p>'+esc(record.description)+'</p>':'')+'</div></article>';
}
function renderTempleLiveTV(records){
 const node=$('templeLiveTVGrid');if(!node)return;
 const published=Array.isArray(records)?records:[];
 const keys=new Set();liveTVFullList=published.filter(record=>{const k=youtubeVideoId(record.youtubeUrl||'')||String(record.youtubeUrl||'').trim();if(keys.has(k))return false;keys.add(k);return true;});
 const preview=liveTVFullList.slice(0,3);
 node.innerHTML=preview.length?preview.map(r=>templeLiveCard(r,false)).join(''):'<p class="muted">No published channels available.</p>';
 const more=$('liveTVSeeAll');if(more){more.hidden=liveTVFullList.length<=3;more.textContent='See All '+liveTVFullList.length+' Channels ↗';}
}
const liveDialog=$('liveTVDialog');
$('liveTVSeeAll').onclick=()=>{
 if(!liveTVFullList.length)return;
 $('liveTVDialogCount').textContent=liveTVFullList.length+' devotional channels';
 $('liveTVDialogGrid').innerHTML=liveTVFullList.map(r=>templeLiveCard(r,true)).join('');
 liveDialog.showModal();
};
function closeLiveDialog(){liveDialog.close();$('liveTVDialogGrid').replaceChildren();}
$('liveTVDialogClose').onclick=closeLiveDialog;
liveDialog.addEventListener('click',e=>{if(e.target===liveDialog)closeLiveDialog();});
liveDialog.addEventListener('close',()=>{$('liveTVDialogGrid').replaceChildren();});

// Reference-layout weekday badge (India Standard Time).
(()=>{const el=document.getElementById('todayDayChip');if(el)el.textContent=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long'}).format(new Date());})();

// Rebuild the selected player when expanded so YouTube embeds measure the visible panel.
// The devotional player is always visible; only the gallery controls collapse.


function openPublicReceipt(receiptUrl){
  const urlValue=String(receiptUrl||'');let parsed;
  try{parsed=new URL(urlValue,location.href);}catch{return;}
  if(parsed.protocol!=='https:')return;
  const allowed=['drive.google.com','docs.google.com'];
  if(!allowed.includes(parsed.hostname))return;
  const id=parsed.pathname.match(/\/d\/([\w-]+)/)?.[1]||parsed.searchParams.get('id');
  const preview=id&&/^[a-zA-Z0-9_-]+$/.test(id)?'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview':parsed.href;
  const dialog=document.getElementById('publicReceiptDialog');
  document.getElementById('publicReceiptFrame').src=preview;
  dialog.showModal();
}
function closePublicReceipt(){const d=document.getElementById('publicReceiptDialog');d.close();document.getElementById('publicReceiptFrame').src='about:blank';}
document.getElementById('publicReceiptClose').addEventListener('click',closePublicReceipt);
document.getElementById('publicReceiptDialog').addEventListener('click',event=>{if(event.target===event.currentTarget)closePublicReceipt();});
document.getElementById('publicReceiptDialog').addEventListener('close',()=>{document.getElementById('publicReceiptFrame').src='about:blank';});
