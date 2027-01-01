// One mechanical diversion per crossing. The form follows Express, even if
// the driver takes Service. No relocation of a pursuing car is required.
export const gate=920;
export const gateOpen=r=>r.s>=712&&r.s<gate;
export function declaration(r,oldS,dt){
  if(oldS<gate&&r.s>=gate&&!r.stamp){
    r.stamp='ordinary';
    if(r.phase==='DRIVE'&&r.lane===-1&&Math.abs(r.x+3.4)<1.25&&r.propulsion.mode==='collapse'){
      r.stamp='escaped';
      r.form={s:gate+7,x:-3.4,picks:[r.picks[0],1],age:0};
    }
    if(r.lane===-1)r.lane=0;
  }
  if(!r.form)return;
  const f=r.form;
  f.age+=dt;
  f.s+=dt*(f.age<1.6?88:52);
  const t=Math.min(1,f.age/1.65);
  f.x=-3.4+6.8*t*t*(3-2*t);
  if(f.age>=10.5)r.form=null;
}
export function declarationCue(r){
  if(r.form?.age<1.6)return 'LA DÉCLARATION S’ÉCHAPPE';
  if(!gateOpen(r))return '';
  if(r.lane!==-1)return r.s<845?'← RIEN À DÉCLARER':'';
  if(r.propulsion.mode==='collapse')return 'BORNE · '+Math.ceil(gate-r.s)+' M';
  if(r.propulsion.mode==='standard'&&r.propulsion.full&&r.propulsion.elapsed<.26)return 'ENCORE !';
  if(r.nitro<100)return 'BORNE · COLLAPSE REQUIS';
  return r.s>=813?'DOUBLE NITRO !':'GARDE LA JAUGE PLEINE';
}
