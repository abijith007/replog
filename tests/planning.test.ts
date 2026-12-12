import { describe,it,expect } from 'vitest';
import { initialState,EXERCISES } from '../src/lib/exercises';
import { stateSchema,type AppState,type Workout } from '../src/lib/model';
import { addDays,applyWeeklyPlan,buildPlan,changeSession,nextPlannedSession,planningFor,resetSession,sessionId,weeklyRange } from '../src/lib/planning';
import { makeDraft,validateReferences } from '../src/lib/training';
const now=(date='2026-10-21')=>new Date(date+'T12:00:00');
function state():AppState{
 const s=initialState();[2,3,5,6].forEach((day,i)=>s.routines[i].days=[day]);
 s.planning={restDays:[1,4],carryForward:true,startsOn:'2026-10-19',exceptions:[]};return s;
}
function complete(s:AppState,routineId:string,date:string,plannedSessionId?:string){
 const d=makeDraft(s,routineId);const w:Workout={...d,plannedSessionId,id:crypto.randomUUID(),startedAt:date+'T12:00:00.000Z',completedAt:date+'T13:00:00.000Z',duration:3600,exercises:d.exercises.map(e=>({...e,sets:e.sets.map(x=>({...x,weight:40,done:true}))}))};s.workouts.push(w);return w;
}
const occurrence=(s:AppState,routineId:string,date:string,at=now())=>buildPlan(s,undefined,at).sessions.find(p=>p.id===sessionId(routineId,date))!;
describe('flexible training calendar',()=>{
 it("retains the next routine after three full days and restarts after four", () => {
   const s = state();
   s.planning!.rotationStartRoutineId = "upper-a";
   s.planning!.restartAfterBreak = true;
   const completed = complete(s, "lower-a", "2026-10-19", "lower-a@2026-10-19");
   expect(nextPlannedSession(s, now("2026-10-23"))?.routineId).toBe("upper-b");
   expect(nextPlannedSession(s, now("2026-10-24"))).toMatchObject({
     routineId: "upper-a",
     date: "2026-10-24",
   });
   expect(buildPlan(s, undefined, now("2026-10-24")).sessions.find(
     (session) => session.id === completed.plannedSessionId,
   )).toMatchObject({ status: "completed", date: "2026-10-19", workout: completed });

   const push = nextPlannedSession(s, now("2026-10-24"))!;
   complete(s, push.routineId, "2026-10-24", push.id);
   expect(nextPlannedSession(s, now("2026-10-24"))).toMatchObject({
     routineId: "lower-a",
     date: "2026-10-25",
   });
 });
 it("keeps a rotating split in order through rest days and extra workouts", () => {
   const s = state();
   const ids = ["Push","Pull","Legs","Upper","Lower"];
   s.routines = ids.map((name,i)=>({...s.routines[i%4], id:name, name, days:[[0,2,3,5,6][i]]}));
   complete(s,"Push","2026-10-19");
   complete(s,"Upper","2026-10-20");
   expect(nextPlannedSession(s,now("2026-10-28"))?.routineId).toBe("Pull");
   complete(s,"Pull","2026-10-28");
   expect(nextPlannedSession(s,now("2026-10-29"))?.routineId).toBe("Legs");
   s.planning!.rotationStartRoutineId = null;
   expect(planningFor(s).rotationStartRoutineId).toBeNull();
 });
 it('keeps Monday and Thursday clear of automatic training',()=>{const s=state();const p=buildPlan(s,undefined,now());expect(p.sessions.filter(x=>x.status==='planned').every(x=>![1,4].includes(new Date(x.date!+'T12:00:00').getDay()))).toBe(true);});
 it('moves a missed workout to today, with the remaining sequence following it',()=>{const s=state();expect(occurrence(s,'upper-a','2026-10-20').date).toBe('2026-10-21');expect(occurrence(s,'lower-a','2026-10-21').date).toBe('2026-10-23');expect(occurrence(s,'upper-b','2026-10-23').date).toBe('2026-10-24');expect(occurrence(s,'lower-b','2026-10-24').date).toBe('2026-10-25');});
 it('skips a rest day while catching up',()=>{const s=state();complete(s,'upper-a','2026-10-20');expect(occurrence(s,'lower-a','2026-10-21',now('2026-10-22')).date).toBe('2026-10-23');});
 it('does not mark a planned workout completed just because the day has passed',()=>{const s=state();expect(occurrence(s,'upper-a','2026-10-20').status).toBe('planned');expect(s.workouts).toHaveLength(0);});
 it('keeps manual catch-up off when requested',()=>{const s=state();s.planning!.carryForward=false;expect(occurrence(s,'upper-a','2026-10-20')).toMatchObject({date:'2026-10-20',status:'missed'});expect(occurrence(s,'lower-a','2026-10-21').date).toBe('2026-10-21');});
 it('allows a one-off workout on Thursday without changing the recurring week',()=>{const s=state();const original=structuredClone(s.routines);const moved=changeSession(s,occurrence(s,'upper-a','2026-10-20'),'2026-10-22');expect(occurrence(moved,'upper-a','2026-10-20')).toMatchObject({date:'2026-10-22',explicit:true});expect(moved.routines).toEqual(original);expect(moved.planning!.restDays).toContain(4);});
 it('pushes ordinary sessions out of an explicitly reserved day instead of stacking them',()=>{const s=state();complete(s,'upper-a','2026-10-20');const moved=changeSession(s,occurrence(s,'lower-a','2026-10-21'),'2026-10-23');expect(occurrence(moved,'lower-a','2026-10-21').date).toBe('2026-10-23');expect(occurrence(moved,'upper-b','2026-10-23').date).toBe('2026-10-24');});
 it('keeps stable occurrence identity when moving across weeks',()=>{const s=state();const entry=occurrence(s,'upper-a','2026-10-20');const moved=changeSession(s,entry,'2026-10-28');expect(occurrence(moved,'upper-a','2026-10-20')).toMatchObject({id:entry.id,date:'2026-10-28',originalDate:'2026-10-20'});expect(buildPlan(moved,undefined,now()).sessions.filter(x=>x.id===entry.id)).toHaveLength(1);});
 it('skips one session without deleting its routine, and supports undo',()=>{const s=state();const entry=occurrence(s,'upper-a','2026-10-20');const skipped=changeSession(s,entry,null);expect(occurrence(skipped,'upper-a','2026-10-20').status).toBe('skipped');expect(occurrence(skipped,'lower-a','2026-10-21').date).toBe('2026-10-21');expect(skipped.routines).toEqual(s.routines);expect(occurrence(resetSession(skipped,entry.id),'upper-a','2026-10-20').status).toBe('planned');});
 it('records a late workout on the actual day and fulfills its original session',()=>{const s=state();const id=sessionId('upper-a','2026-10-20');const w=complete(s,'upper-a','2026-10-21',id);expect(occurrence(s,'upper-a','2026-10-20')).toMatchObject({status:'completed',date:'2026-10-21',workout:w});expect(occurrence(s,'lower-a','2026-10-21').date).toBe('2026-10-23');expect(s.workouts[0].startedAt).toBe('2026-10-21T12:00:00.000Z');});
 it('can match an older workout with no plan linkage once, never once per duplicate occurrence',()=>{const s=state();complete(s,'upper-a','2026-10-21');const p=buildPlan(s,undefined,now());expect(p.sessions.filter(x=>x.status==='completed')).toHaveLength(1);expect(occurrence(s,'upper-a','2026-10-20').status).toBe('completed');expect(occurrence(s,'upper-a','2026-10-27').status).toBe('planned');});
 it('does not consume a future session for an unlinked early workout',()=>{const s=state();complete(s,'upper-b','2026-10-20');expect(occurrence(s,'upper-b','2026-10-23').status).toBe('planned');});
 it('ignores sample workouts when deciding whether a real planned session is done',()=>{const s=state();complete(s,'upper-a','2026-10-20').sample=true;expect(occurrence(s,'upper-a','2026-10-20').status).toBe('planned');});
 it('reserves an active session without treating it as a completed workout',()=>{const s=state();s.draft={...makeDraft(s,'upper-a'),plannedSessionId:sessionId('upper-a','2026-10-20'),startedAt:'2026-10-21T12:00:00.000Z'};expect(occurrence(s,'upper-a','2026-10-20')).toMatchObject({status:'active',date:'2026-10-21'});expect(occurrence(s,'lower-a','2026-10-21').date).toBe('2026-10-23');expect(s.workouts).toHaveLength(0);});
 it('never moves a completed or active session through the planning controls',()=>{const s=state();complete(s,'upper-a','2026-10-20');expect(changeSession(s,occurrence(s,'upper-a','2026-10-20'),null)).toBe(s);});
 it('does not retroactively generate missed workouts before planning starts',()=>{const s=state();s.planning!.startsOn='2026-10-21';expect(buildPlan(s,undefined,now()).sessions.some(x=>x.originalDate<'2026-10-21')).toBe(false);});
 it('preserves unfinished earlier sessions and active draft when the weekly template changes',()=>{const s=state();s.draft=makeDraft(s,'upper-a');s.draft.plannedSessionId=sessionId('upper-a','2026-10-20');const next=applyWeeklyPlan(s,s.routines.map(r=>({...r,days:[]})),[1,4],true,now());expect(next.draft).toEqual(s.draft);expect(next.planning!.startsOn).toBe('2026-10-21');expect(occurrence(next,'upper-a','2026-10-20').status).toBe('active');});
 it('preserves real workout history exactly when changing the weekly plan',()=>{const s=state();complete(s,'upper-a','2026-10-20');const history=structuredClone(s.workouts);const next=applyWeeklyPlan(s,s.routines,[1,4],false,now());expect(next.workouts).toEqual(history);expect(next.planning!.restDays).toEqual([1,4]);});
 it('handles missing deleted routines without crashing the calendar',()=>{const s=state();s.planning!.exceptions=[{id:'deleted@2026-10-20',routineId:'deleted',originalDate:'2026-10-20',date:'2026-10-21',explicit:true}];expect(buildPlan(s,undefined,now()).sessions.some(x=>x.routineId==='deleted')).toBe(false);expect(validateReferences(s,EXERCISES.map(e=>e.id))).toBe(false);});
 it('validates calendar fields and accepts backups made before calendar customization existed',()=>{expect(stateSchema.safeParse(initialState()).success).toBe(true);expect(stateSchema.safeParse(state()).success).toBe(true);const invalid=state();invalid.planning!.restDays=[1,1];expect(stateSchema.safeParse(invalid).success).toBe(false);const broken=state();broken.planning!.exceptions=[{id:'wrong',routineId:'upper-a',originalDate:'2026-10-20',date:null,explicit:false}];expect(stateSchema.safeParse(broken).success).toBe(false);});
 it('uses local calendar arithmetic across month and year boundaries',()=>{expect(addDays('2026-12-31',1)).toBe('2027-01-01');expect(addDays('2026-02-28',1)).toBe('2026-03-01');expect(weeklyRange(1,now('2026-10-21')).from).toBe('2026-10-25');});
 it('returns the next uncompleted session in catch-up order',()=>expect(nextPlannedSession(state(),now())?.id).toBe(sessionId('upper-a','2026-10-20')));
 it('restores a frozen earlier occurrence after skipping and undoing it',()=>{const s=state();const next=applyWeeklyPlan(s,s.routines,[1,4],true,now());const entry=occurrence(next,'upper-a','2026-10-20');const skipped=changeSession(next,entry,null);const restored=resetSession(skipped,entry.id);expect(occurrence(restored,'upper-a','2026-10-20').status).toBe('planned');});
 it('restores a one-off workout that was not in the repeating template',()=>{const s=state();const r=s.routines[0];const today='2026-10-21';const original={id:sessionId(r.id,today),routineId:r.id,routine:r,originalDate:today,requestedDate:today,date:today,explicit:true,status:'planned' as const};const added=changeSession(s,original,today);const skipped=changeSession(added,occurrence(added,r.id,today),null);const restored=resetSession(skipped,original.id);expect(occurrence(restored,r.id,today).status).toBe('planned');});
 it('reserves explicitly linked history before matching unlinked older workouts',()=>{const s=state();complete(s,'upper-a','2026-10-21');complete(s,'upper-a','2026-10-22',sessionId('upper-a','2026-10-20'));expect(occurrence(s,'upper-a','2026-10-20').date).toBe('2026-10-22');expect(buildPlan(s,undefined,now()).sessions.filter(x=>x.status==='completed')).toHaveLength(1);});
 it('serializes schedule exceptions and active occurrence linkage without losing either',()=>{const s=state();const moved=changeSession(s,occurrence(s,'upper-a','2026-10-20'),'2026-10-22');moved.draft={...makeDraft(moved,'upper-a'),plannedSessionId:sessionId('upper-a','2026-10-20')};const parsed=stateSchema.parse(JSON.parse(JSON.stringify(moved)));expect(parsed.planning).toEqual(moved.planning);expect(parsed.draft?.plannedSessionId).toBe(moved.draft.plannedSessionId);});
 it('keeps skip-and-undo information through backup serialization for a moved rest-day session',()=>{const s=state();const moved=changeSession(s,occurrence(s,'upper-a','2026-10-20'),'2026-10-22');const skipped=changeSession(moved,occurrence(moved,'upper-a','2026-10-20'),null);const restoredState=stateSchema.parse(JSON.parse(JSON.stringify(skipped)));expect(occurrence(restoredState,'upper-a','2026-10-20').skippedOn).toBe('2026-10-22');expect(occurrence(resetSession(restoredState,'upper-a@2026-10-20'),'upper-a','2026-10-20').date).toBe('2026-10-22');});
 it('keeps local dates intact around daylight-saving transitions',()=>{expect(addDays('2026-03-07',1)).toBe('2026-03-08');expect(addDays('2026-03-08',1)).toBe('2026-03-09');expect(addDays('2026-10-31',1)).toBe('2026-11-01');expect(addDays('2026-11-01',1)).toBe('2026-11-02');});
 it('supports occurrence IDs derived from the longest valid routine identity',()=>{const s=state();const r={...s.routines[0],id:'r'.repeat(100)};s.routines.push(r);s.planning!.exceptions.push({id:sessionId(r.id,'2026-10-21'),routineId:r.id,originalDate:'2026-10-21',date:'2026-10-22',explicit:true});s.draft={...makeDraft(s,r.id),plannedSessionId:sessionId(r.id,'2026-10-21')};expect(stateSchema.safeParse(s).success).toBe(true);});
 it('keeps sessions waiting when every day is a rest day, allowing a manual one-off',()=>{const s=state();s.planning!.restDays=[0,1,2,3,4,5,6];s.planning!.exceptions=[{id:'upper-a@2026-10-20',routineId:'upper-a',originalDate:'2026-10-20',date:'2026-10-20',explicit:false}];expect(occurrence(s,'upper-a','2026-10-20').status).toBe('waiting');const moved=changeSession(s,occurrence(s,'upper-a','2026-10-20'),'2026-10-22');expect(occurrence(moved,'upper-a','2026-10-20').date).toBe('2026-10-22');});
});
