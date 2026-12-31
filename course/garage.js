import * as T from './vendor/three.module.min.js';
import {attachController} from './controller.js?v=fld-route-003';
import {brandReady} from './vehicle-livery.js?v=fld-route-003';
import {createFleetVehicle} from './fleet.js?v=fld-route-003';
import {createCareer,CATALOG,PRICES} from './career.js?v=fld-route-003';
import {specs} from './powertrain.js?v=fld-route-003';
import {VEHICLE_SKINS,skinsFor,resolveSkin,createAppearance} from './vehicle-skins.js?v=fld-route-003';
import {setMasteryRims} from './mastery-rims.js?v=motor-club-3';
import {createChampionshipSave} from './championship/save.js';
import {studioEnvironment} from './vehicle-studio.js?v=fld-route-003';
const $=id=>document.getElementById(id),canvas=$('garage');
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'default'});}catch{$('unavailable').hidden=false;}
if(renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
  const scene=new T.Scene();scene.background=new T.Color('#11111b');scene.fog=new T.Fog('#11111b',12,55);let studio=studioEnvironment(renderer);scene.environment=studio.texture;
  const camera=new T.PerspectiveCamera(35,1,.05,60),target=new T.Vector3(0,.72,0);
  const hemi=new T.HemisphereLight('#dde2ff','#24212d',2.5);scene.add(hemi);
  const key=new T.DirectionalLight('#edf1ff',4.8);key.position.set(3,7,4);scene.add(key);
  const fill=new T.DirectionalLight('#c6afff',3.0);fill.position.set(-4,3,-2);scene.add(fill);
  const rim=new T.DirectionalLight('#d8efff',2.6);rim.position.set(1,3,-5);scene.add(rim);
  const floor=new T.Mesh(new T.PlaneGeometry(70,70),new T.MeshStandardMaterial({color:'#08090f',roughness:.91,metalness:0,envMapIntensity:.08}));floor.rotation.x=-Math.PI/2;floor.position.y=-.004;scene.add(floor);
  // A soft contact footprint complements the stock underbody shadow.
  const pad=document.createElement('canvas');
  pad.width=128;pad.height=256;
  const brush=pad.getContext('2d');
  const contact=brush.createImageData(pad.width,pad.height);
  for(let y=0;y<pad.height;y++)for(let x=0;x<pad.width;x++){
    const u=(x-63.5)/44,v=(y-127.5)/96;
    contact.data[(y*pad.width+x)*4+3]=240*Math.exp(-.65*(u**6+v**6));
  }
  brush.putImageData(contact,0,0);
  const shade=new T.Mesh(new T.PlaneGeometry(2.94,5.15),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(pad),depthWrite:false,transparent:true,opacity:.96
  }));
  shade.position.y=.005;shade.rotation.x=-Math.PI/2;scene.add(shade);
  // Painted inspection bay. Its asymmetric markings also orient the camera.
  const mark = new T.MeshBasicMaterial({color:'#726c7b'});
  const tape = new T.MeshBasicMaterial({color:'#d4ff4c'});
  const stripe = new T.PlaneGeometry(1,1);
  function stripeAt(x,z,w,h,material,angle=0) {
    const mesh = new T.Mesh(stripe,material);
    mesh.position.set(x,.001,z);
    mesh.rotation.set(-Math.PI/2,0,angle);
    mesh.scale.set(w,h,1);
    scene.add(mesh);
  }
  for(const side of [-1,1]) {
    stripeAt(side*1.58,0,.025,5.6,mark);
    for(const end of [-1,1]) stripeAt(side*1.27,end*2.8,.64,.035,mark);
  }
  for(let i=0;i<7;i++) stripeAt(-.57+i*.19,-2.8,.08,.28,tape,-.45);

  let storage;
  try {storage=localStorage;} catch {}
  const career=createCareer(storage),championship=createChampionshipSave(storage);
  let appearance=createAppearance(storage);
  const query=new URLSearchParams(location.search);
  const backToChampionship=query.get('retour')==='championnat';
  const requested=VEHICLE_SKINS.find(s=>s.id===query.get('skin'));
  const details={
    gt:{number:'01',kind:'fld',role:'COUPÉ / ORIGINE DOUTEUSE',dimensions:'4,12 × 2,08 m',copy:'Équilibrée en sortie de courbe. Livrée avec un certificat de naissance photocopié sur le capot.'},
    civil:{number:'02',role:'MUSCLE / VÉHICULE PARTICULIER',dimensions:'4,03 × 1,90 m',copy:'Sa pointe est la plus haute du lot. Anticipez le freinage. Ancien véhicule de courtoisie du service des retards.'},
    interceptor:{number:'03',kind:'cop',role:'BREAK / SORTIE DE SERVICE',dimensions:'4,16 × 2,08 m',copy:'Elle tourne court et freine fort. Les gyrophares sont condamnés. Le marquage a survécu à la radiation.'}
  };
  let model=requested ? (requested.kind==='cop'?'interceptor':'gt') : career.data.model;
  const skinFor=id=>resolveSkin(details[id].kind,appearance.data[details[id].kind]);
  let selected=requested||skinFor(model),preview=false,pending=false;
  const cars=new Map(),money=n=>n.toLocaleString('fr-FR')+' FL$';
  let angle=.83,pitch=.23,distance=7.9,goalAngle=angle,goalPitch=pitch,goalDistance=distance;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dirty=true;
  brandReady.then(()=>{dirty=true;});
  let rotating=!reduce,night=false,previous=0,contextLost=false;
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();contextLost=true;$('unavailable').hidden=false;
    $('receipt').close('cancel');$('photoDialog').close();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    if(!contextLost)return;
    const fresh=studioEnvironment(renderer);
    scene.environment=fresh.texture;studio.dispose();studio=fresh;
    contextLost=false;previous=0;$('unavailable').hidden=true;
    resize();requestAnimationFrame(frame);
  });
  $('rotate').setAttribute('aria-pressed',String(rotating));
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    dirty=true;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);resize();

  function showVehicle(paint) {
    dirty=true;
    const {kind}=details[model];
    const key=[model,kind?selected.id:'',paint].join('/');
    if(!cars.has(key)){
      const loadout={model,paint,...appearance.data};
      if(kind)loadout[kind]=selected.id;
      const car=createFleetVehicle(loadout);
      scene.add(car);cars.set(key,car);
    }
    for(const [id,car] of cars) car.visible=id===key;
    const car=cars.get(key);
    if(kind)setMasteryRims(car,championship.data.rims);
    canvas.dataset.vehicle=car.userData.skin;
    canvas.dataset.paint=paint?'copper':'original';
    target.y=model==='interceptor'?.88:.67;
    $('edition').textContent=details[model].number+' / 03';
    $('role').textContent=details[model].role;
  }

  function showLiveries() {
    const {kind}=details[model],saved=appearance.data;
    const raceQuery=new URLSearchParams({car:saved.fld,patrol:saved.cop});
    $('raceLink').href='../course.html?'+raceQuery;
    for(const a of document.querySelectorAll('.wordmark,.back,#unavailable a:first-of-type'))
      a.href=backToChampionship?'../championnat.html':$('raceLink').href;
    document.querySelector('.back').textContent=backToChampionship?'CHAMPIONNAT →':'COURSE →';
    $('liveries').hidden=!kind;
    if(!kind)return;
    const active=saved[kind]===selected.id;
    $('equip').textContent=active?'LIVRÉE ÉQUIPÉE':'ÉQUIPER CE STYLE';
    $('equip').disabled=active;
    $('mixed').hidden=kind!=='cop';
    $('mixed').setAttribute('aria-pressed',String(saved.cop==='mixed'));
    $('skinStatus').textContent=kind==='cop'?
      (saved.cop==='mixed'?'Patrouille aléatoire. La D-89 personnelle porte la livrée Brigade.':'La D-89 et la patrouille partagent la même livrée.') :
      'Pour la 89 GT. Les livrées sont gratuites.';
    $('liveryCopy').textContent=selected.name+' — '+selected.copy;
    const rims=$('masteryRims');
    rims.hidden=!championship.data.mastery;
    rims.setAttribute('aria-pressed',String(championship.data.rims));
    if($('skins').dataset.kind!==kind){
      $('skins').replaceChildren();$('skins').dataset.kind=kind;
      for(const skin of skinsFor(kind)){
        const button=document.createElement('button');
        button.dataset.skin=skin.id;button.style.setProperty('--swatch',skin.color);
        const dot=document.createElement('i');dot.setAttribute('aria-hidden','true');
        button.append(dot,document.createTextNode(skin.label));
        button.addEventListener('click',()=>{selected=skin;update();});$('skins').append(button);
      }
    }
    for(const b of $('skins').children)b.setAttribute('aria-pressed',String(b.dataset.skin===selected.id));
  }
  function metric(id,value,unit) {
    const small=document.createElement('small');small.textContent=unit;
    $(id).replaceChildren(value.toLocaleString('fr-FR',{maximumFractionDigits:2})+' ',small);
  }
  function update(message=''){
    const {cars:inventory,balance,model:active}=career.data;
    const owned=inventory[model],info=CATALOG[model],detail=details[model];
    const equipped=model===active,canSpend=career.persistent&&!pending;
    const stats=specs(model,owned?.level??0),stock=specs(model),short=specs(model,1);
    const paint=preview?!owned?.paint:!!owned?.paint;
    for(const b of document.querySelectorAll('[data-model]'))b.setAttribute('aria-pressed',String(b.dataset.model===model));
    $('balance').textContent=money(balance);
    $('saveMode').textContent=career.persistent?'LOCAL':'TEMPORAIRE';
    $('model').textContent=info.name;
    $('owner').textContent=equipped?'EN COURSE':owned?'AU GARAGE':'EN VENTE';
    $('mileage').textContent=owned?[
      (owned.metres/1000).toLocaleString('fr-FR',{maximumFractionDigits:2})+' km',
      owned.races+(owned.races===1?' course':' courses'),
      owned.wins+(owned.wins===1?' victoire':' victoires')
    ].join(' · '):'';
    metric('speed',Math.round(stats.speed*3.6),'km/h');
    metric('acceleration',stats.acceleration,'m/s²');
    metric('braking',stats.braking,'m/s²');
    $('drive').textContent=equipped?'PRENDRE LA ROUTE →':owned?'ÉQUIPER POUR LA COURSE':'ACHETER ET ÉQUIPER · '+money(info.price);
    $('drive').disabled=pending||(!equipped&&(!canSpend||(!owned&&balance<info.price)));
    $('status').textContent=message||(!career.persistent?'Stockage local indisponible. Achats suspendus.':
      !owned&&balance<info.price?'Encore '+money(info.price-balance)+' à gagner en poursuite.':'');
    $('copy').textContent=detail.copy;
    $('tuning').textContent='Accélération '+stock.acceleration.toLocaleString('fr-FR')+' → '+short.acceleration.toLocaleString('fr-FR')+' m/s². Pointe '+Math.round(stock.speed*3.6)+' → '+Math.round(short.speed*3.6)+' km/h.';
    $('upgrade').disabled=!owned||!canSpend||(!owned.gearOwned&&balance<PRICES.upgrade);
    $('upgrade').textContent=owned?.gearOwned?(owned.level?'REMETTRE LA BOÎTE D’ORIGINE':'MONTER LA BOÎTE COURTE'):'INSTALLER · '+money(PRICES.upgrade);
    $('paint').disabled=!owned||!canSpend||(!owned.paintOwned&&balance<PRICES.paint);
    $('paint').textContent=owned?.paintOwned?(owned.paint?'RETIRER LE VERNIS':'APPLIQUER LE VERNIS'):'APPLIQUER · '+money(PRICES.paint);
    $('preview').setAttribute('aria-pressed',String(preview));
    $('preview').textContent=preview?'ANNULER':owned?.paint?'ORIGINE':'APERÇU';
    $('document').textContent=owned?'SW / '+owned.id.slice(-8).toUpperCase()+' · '+career.data.username:'';
    $('dimensions').textContent='Gabarit de base '+detail.dimensions+(model==='civil'?' · Classic Muscle car, Alexus16, CC BY 4.0 (adaptation FLD).':' · FLD®');
    showVehicle(paint);showLiveries();
    if(detail.kind)query.set('skin',selected.id);
    else query.delete('skin');
    const currentQuery=query.toString();
    if(currentQuery!==location.search.slice(1)){
      try{history.replaceState(null,'',location.pathname+(currentQuery?'?'+currentQuery:''));}
      catch{/* The preview can remain usable if browser history is throttled. */}
    }
  }
  function choose(action,price,label){
    if(pending)return;
    const targetModel=model;
    async function apply(){
      pending=true;update();
      try{
        const result=await career.act(action,targetModel);
        if(result.ok)preview=false;
        pending=false;update(result.message);
        if(result.ok&&action==='buy')document.querySelector('.body').scrollTop=0;
      }catch{
        pending=false;career.refresh();update('Transaction interrompue. Vérifiez le solde avant de réessayer.');
      }
    }
    if(!price){apply();return;}
    const receipt=$('receipt');
    $('purchase').textContent=CATALOG[model].name+' / '+label;
    $('charge').textContent='Débit de '+money(price)+'. Solde après achat : '+money(career.data.balance-price)+'.';
    receipt.returnValue='';
    receipt.addEventListener('close',()=>{if(receipt.returnValue==='confirm')apply();},{once:true});
    receipt.showModal();
  }
  $('drive').addEventListener('click',()=>{
    if(career.data.model===model){location.assign($('raceLink').href);return;}
    if(career.data.cars[model])choose('equip');
    else choose('buy',CATALOG[model].price,'achat et sélection');
  });
  $('upgrade').addEventListener('click',()=>{
    if(career.data.cars[model]?.gearOwned)choose('gear');
    else choose('upgrade',PRICES.upgrade,'boîte courte');
  });
  $('paint').addEventListener('click',()=>{
    if(career.data.cars[model]?.paintOwned)choose('toggle');
    else choose('paint',PRICES.paint,'vernis cuivre');
  });
  $('preview').addEventListener('click',()=>{preview=!preview;update();});
  for(const button of document.querySelectorAll('[data-model]'))button.addEventListener('click',()=>{
    model=button.dataset.model;selected=skinFor(model);preview=false;update();
    document.querySelector('.body').scrollTop=0;
  });
  $('equip').addEventListener('click',()=>{appearance.update({[selected.kind]:selected.id});update();});
  $('mixed').addEventListener('click',()=>{appearance.update({cop:'mixed'});selected=skinFor(model);update();});
  $('masteryRims').addEventListener('click',()=>{championship.equipRims(!championship.data.rims);update();});
  function refresh(){
    career.refresh();championship.refresh();appearance=createAppearance(storage);
    preview=false;selected=skinFor(model);update();
  }
  addEventListener('pageshow',e=>{if(e.persisted)refresh();});
  addEventListener('storage',refresh);
  update();
  function stopRotation(){
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed','false');
    rotating=false;$('rotate').setAttribute('aria-pressed','false');}
  for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>{
    stopRotation();const a={front:.68,rear:Math.PI+.65,side:Math.PI/2}[button.dataset.view];
    goalAngle=angle+Math.atan2(Math.sin(a-angle),Math.cos(a-angle));goalPitch=button.dataset.view==='side'?.13:.23;
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b===button));
  });
  $('rotate').addEventListener('click',()=>{
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed','false');
    rotating=!rotating;$('rotate').setAttribute('aria-pressed',String(rotating));
  });
  $('lighting').addEventListener('click',()=>{
    dirty=true;night=!night;$('lighting').setAttribute('aria-pressed',String(night));$('lighting').textContent=night?'JOUR':'NUIT';
    hemi.intensity=night?1.05:2.5;key.intensity=night?1.2:4.8;fill.intensity=night?1.8:3;rim.intensity=night?1.7:2.6;renderer.toneMappingExposure=night?1.08:1.35;
  });
  $('inspect').addEventListener('click',()=>{const active=document.body.classList.toggle('inspect');$('inspect').setAttribute('aria-pressed',String(active));$('inspect').textContent=active?'RETOUR':'ZOOM';});
  const pointers=new Map();let pinch=0;
  canvas.addEventListener('pointerdown',e=>{stopRotation();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);pinch=0;});
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){const [a,b]=[...pointers.values()],span=Math.hypot(a.x-b.x,a.y-b.y);if(pinch)goalDistance=T.MathUtils.clamp(goalDistance*pinch/Math.max(span,1),5.4,14);pinch=span;}
    else{goalAngle-=dx*.009;goalPitch=T.MathUtils.clamp(goalPitch+dy*.005,-.025,.65);}
  });
  function release(e){pointers.delete(e.pointerId);pinch=0;}
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,release);
  addEventListener('blur',()=>{pointers.clear();pinch=0;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();goalDistance=T.MathUtils.clamp(goalDistance+e.deltaY*.006,5.4,14);},{passive:false});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(e.key))return;
    e.preventDefault();stopRotation();if(e.key==='ArrowLeft')goalAngle-=.15;if(e.key==='ArrowRight')goalAngle+=.15;
    if(e.key==='ArrowUp')goalPitch=Math.min(.65,goalPitch+.05);if(e.key==='ArrowDown')goalPitch=Math.max(-.025,goalPitch-.05);
    if(e.key==='+'||e.key==='=')goalDistance=Math.max(5.4,goalDistance-.4);if(e.key==='-')goalDistance=Math.min(12,goalDistance+.4);
  });
  document.addEventListener('visibilitychange',()=>{previous=0;dirty=true;pointers.clear();controller.clear();});
  // Capture the actual framebuffer immediately after the draw, before the
  // compositor clears it. No persistent drawing buffer or extra render pass.
  const photoDialog=$('photoDialog'),proof=$('proof'),download=$('download');
  let capture=false,serial=0,photoFile=null,photoURL=null;
  function releasePhoto(){
    serial++;capture=false;photoFile=null;
    proof.hidden=download.hidden=$('share').hidden=true;
    proof.removeAttribute('src');download.removeAttribute('href');
    if(photoURL)URL.revokeObjectURL(photoURL);
    photoURL=null;
  }
  $('photo').addEventListener('click',()=>{
    releasePhoto();
    $('photoTitle').textContent=CATALOG[model].name;
    $('photoStatus').textContent='Capture en cours…';
    photoDialog.showModal();
    capture=true;dirty=true;
  });
  photoDialog.addEventListener('close',releasePhoto);
  addEventListener('pagehide',()=>{
    if(photoDialog.open)photoDialog.close();
    releasePhoto();
  });
  function captureFrame(){
    capture=false;
    const token=serial,width=canvas.width,height=canvas.height;
    const name='FLD-'+model+'-'+Date.now()+'.png';
    function ready(blob){
      if(token!==serial||!photoDialog.open)return;
      if(!blob){
        $('photoStatus').textContent='Capture indisponible. Fermez puis réessayez.';
        return;
      }
      photoURL=URL.createObjectURL(blob);
      proof.src=download.href=photoURL;download.download=name;
      proof.hidden=download.hidden=false;
      $('photoStatus').textContent='PNG · '+width+' × '+height+' px';
      if(navigator.share&&navigator.canShare&&typeof File==='function'){
        try{
          photoFile=new File([blob],name,{type:'image/png'});
          $('share').hidden=!navigator.canShare({files:[photoFile]});
        }catch{/* Save remains available when native sharing is restricted. */}
      }
    }
    try{canvas.toBlob(ready,'image/png');}catch{ready(null);}
  }
  $('share').addEventListener('click',async()=>{
    if(!photoFile)return;
    const token=serial;
    try{await navigator.share({files:[photoFile]});}
    catch(error){
      if(token===serial&&error.name!=='AbortError')$('photoStatus').textContent='Partage indisponible. Utilisez Enregistrer.';
    }
  });

  let frameSeconds=0;
  const controller=attachController(()=>'GARAGE',()=>{},(x,y)=>{
    if(Math.hypot(x,y)<.18)return;
    if(rotating||document.querySelector('[data-view][aria-pressed=true]'))stopRotation();
    goalAngle+=x*frameSeconds*2.7;
    goalPitch=T.MathUtils.clamp(goalPitch-y*frameSeconds,-.025,.65);
  });
  function frame(now) {
    if(contextLost)return;
    requestAnimationFrame(frame);if(document.hidden){previous=0;return;}if(now-previous<32)return;
    const dt=previous?Math.min(.1,(now-previous)/1000):0;previous=now;
    frameSeconds=dt;
    controller.poll();
    if(photoDialog.open&&!capture&&!dirty)return;
    if(rotating&&!photoDialog.open)goalAngle+=dt*.12;
    if(!dirty&&!rotating&&Math.abs(goalAngle-angle)+Math.abs(goalPitch-pitch)+Math.abs(goalDistance-distance)<.0001)return;
    dirty=false;
    const mix=reduce?1:1-Math.exp(-dt*9);angle=T.MathUtils.lerp(angle,goalAngle,mix);pitch=T.MathUtils.lerp(pitch,goalPitch,mix);distance=T.MathUtils.lerp(distance,goalDistance,mix);
    const fittedDistance=distance*Math.max(.72,1.08/camera.aspect);
    camera.position.set(Math.sin(angle)*fittedDistance,Math.sin(pitch)*fittedDistance+.85,Math.cos(angle)*fittedDistance);
    camera.lookAt(target);
    renderer.render(scene,camera);
    if(capture)captureFrame();
  }
  requestAnimationFrame(frame);
}
