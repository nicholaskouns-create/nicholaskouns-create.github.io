// Independent temporal observations; no scheduling or governance.
export function begin(instrument,runId=crypto.randomUUID()){
 const start=performance.now(), utc=new Date().toISOString();let n=0;
 return (event,fields={})=>({schema:'city.temporal-event.v1',instrument,run_id:runId,event,sequence:++n,utc:new Date().toISOString(),started_utc:utc,elapsed_ns:Math.round((performance.now()-start)*1e6),clock_source:'browser performance.now',uncertainty_ns:null,logical_ticks:fields.logical_ticks??null,cycle:fields.logical_ticks==null?null:Math.floor(fields.logical_ticks/220),phase_tick:fields.logical_ticks==null?null:fields.logical_ticks%220,simulated_proper_time:fields.simulated_proper_time??null,quantum_phase_rad:fields.quantum_phase_rad??null,status:fields.status??null});
}
export function lamport(local,remote){return Math.max(local,remote)+1}
export function wave(x,t,f){return Math.cos(2*Math.PI*f*(x/299792458-t))}
export function properTime(t,beta){return t*Math.sqrt(1-beta*beta)}
export function qubit(t,omega){return (1+Math.cos(omega*t))/2}
