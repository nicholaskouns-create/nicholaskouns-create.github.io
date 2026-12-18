"""Independent temporal receipt adapter; no scheduler."""
import time, uuid, datetime
def begin(instrument, run_id=None):
    start=time.monotonic_ns()
    run_id=run_id or str(uuid.uuid4())
    n=0
    def emit(event, *, logical_ticks=None, status=None, simulated_proper_time=None, quantum_phase_rad=None):
        nonlocal n
        n+=1
        return dict(schema="city.temporal-event.v1",instrument=instrument,run_id=run_id,event=event,sequence=n,utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),elapsed_ns=time.monotonic_ns()-start,clock_source="time.monotonic_ns",uncertainty_ns=None,logical_ticks=logical_ticks,cycle=None if logical_ticks is None else logical_ticks//220,phase_tick=None if logical_ticks is None else logical_ticks%220,status=status,simulated_proper_time=simulated_proper_time,quantum_phase_rad=quantum_phase_rad)
    return emit
def lamport(local, remote):
    return max(local,remote)+1
