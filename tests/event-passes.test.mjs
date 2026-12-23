import test from "node:test";
import assert from "node:assert/strict";
import { createPass, updatePass, deletePass, readPass, confirmPass, passTokenPattern, assertPassOrigin, publishedPassEvent, passPath, suggestPassSong } from "../lib/event-passes/server.js";

function fixture(slug = "alejandra-y-david") {
  const store = new Map(); let counter = 0; let queue = Promise.resolve();
  const snap = ref => ({ id: ref.id, ref, exists: store.has(ref.path), data: () => store.get(ref.path) });
  const doc = path => ({ id: path.split("/").at(-1), path, firestore: db,
    collection: name => collection(path + "/" + name),
    get: async () => snap(doc(path)), create: async value => { assert.ok(!store.has(path)); store.set(path, value); },
    delete: async () => { store.delete(path); },
  });
  const collection = path => ({ doc: id => doc(path + "/" + (id || `guest-${++counter}`)),
    where: (key, op, value) => { assert.equal(op, "=="); return { limit: count => ({ get: async () => {
      const docs = [...store.keys()].filter(item => item.startsWith(path + "/") && store.get(item)[key] === value).slice(0,count).map(item => snap(doc(item)));
      return { docs, empty: !docs.length };
    } }) }; },
  });
  const db = { collection, runTransaction: callback => {
    const run = queue.then(async () => {
      const writes = []; const result = await callback({ get: async ref => snap(ref),
        update: (ref, value) => writes.push([ref, value, true]), set: (ref, value, opts) => writes.push([ref, value, opts?.merge]),
      });
      writes.forEach(([ref, value, merge]) => store.set(ref.path, merge ? { ...store.get(ref.path), ...value } : value));return result;
    }); queue = run.catch(() => {}); return run;
  }};
  const event = { slug, status: "published", settings: { rsvp: { enabled: true, maxCompanions: 0, deadline: null } } };
  const ref = doc("events/test-event");store.set(ref.path,event);
  return { context: { event, ref }, store };
}
const details = { displayName: "Familia López", allowedSeats: 4, phone: "private-phone", notes: "private-notes" };

test("owner passes produce secure links; public pass omits private guest data", async () => {
  const { context } = fixture(); const created = await createPass(context, details);
  assert.match(created.passToken, passTokenPattern);assert.match(created.path,/\/eventos\/alejandra-y-david\/pase\//);
  const read = await readPass(created.passToken, { context });
  assert.deepEqual(read,{displayName:"Familia López",allowedSeats:4,response:null});
  for(const allowedSeats of [0,21,2.5]) await assert.rejects(createPass(context,{...details,allowedSeats}),e=>e.status===400);
  await assert.rejects(readPass("guess",{context}),e=>e.status===404);
  await assert.rejects(readPass("a".repeat(43),{context}),e=>e.status===404);
});

test("server enforces total seats and canonical name, ignoring forged extra fields", async () => {
  const { context,store }=fixture();const pass=await createPass(context,details);
  for(const totalPeople of [0,5,-1,2.5,"4"]) await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople},{context}),e=>e.status===400);
  const saved=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4,name:"Forged name",allowedSeats:999,companions:99},{context});
  const response=store.get(`events/test-event/rsvps/${saved.rsvpId}`);
  assert.equal(response.name,details.displayName);assert.equal(response.totalPeople,4);assert.equal(response.companions,3);assert.equal(response.allowedSeats,4);
  await assert.rejects(confirmPass(pass.passToken,{attending:"no",totalPeople:1},{context}),e=>e.status===400);
});

test("replies across devices and retries update one RSVP and preserve creation time", async () => {
  const { context,store }=fixture();const pass=await createPass(context,details);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context});
  const created=store.get(`events/test-event/rsvps/${first.rsvpId}`).createdAt;
  const results=await Promise.all([2,3,1].map(totalPeople=>confirmPass(pass.passToken,{attending:"yes",totalPeople},{context})));
  assert.ok(results.every(result=>result.rsvpId===first.rsvpId));assert.equal([...store.keys()].filter(k=>k.includes('/rsvps/')).length,1);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).createdAt,created);
  await confirmPass(pass.passToken,{attending:"no",totalPeople:0,message:"No podremos"},{context});
  assert.deepEqual((await readPass(pass.passToken,{context})).response,{attending:"no",totalPeople:0,message:"No podremos"});
});

test("editing keeps link stable and rejects reducing below confirmed seats; deleting revokes link", async () => {
  const { context,store }=fixture();const pass=await createPass(context,details);
  const answer=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3},{context});
  await assert.rejects(updatePass(context,pass.id,{...details,allowedSeats:2}),e=>e.status===400);
  const edited=await updatePass(context,pass.id,{...details,displayName:"Familia nueva",allowedSeats:5});assert.equal(edited.passToken,pass.passToken);
  assert.equal((await readPass(pass.passToken,{context})).displayName,"Familia nueva");assert.equal(store.get(`events/test-event/rsvps/${answer.rsvpId}`).name,"Familia nueva");
  await deletePass(context,pass.id);await assert.rejects(readPass(pass.passToken,{context}),e=>e.status===404);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:1},{context}),e=>e.status===404);
  assert.ok(store.has(`events/test-event/rsvps/${answer.rsvpId}`));
});

test("other events, disabled RSVP, closed deadlines and unpublished events cannot use pass confirmation", async () => {
  const other=fixture("caleb-y-ciriam");await assert.rejects(createPass(other.context,details),e=>e.status===404);
  const {context,store}=fixture();const pass=await createPass(context,details);
  const answer={attending:"yes",totalPeople:1};
  for(const event of [
    {...context.event,status:"draft"},
    {...context.event,settings:{rsvp:{enabled:false}}},
    {...context.event,settings:{rsvp:{enabled:true,deadline:"2020-01-01"}}},
  ]) { store.set(context.ref.path,event);await assert.rejects(confirmPass(pass.passToken,answer,{context}),e=>[403,404].includes(e.status)); }
  assert.equal([...store.keys()].filter(k=>k.includes('/rsvps/')).length,0);
});

test("public writes reject missing or foreign origins", () => {
  const input=origin=>new Request("https://example.com/api/pass",{headers:origin?{origin}:{}});
  assert.doesNotThrow(()=>assertPassOrigin(input("https://example.com")));
  for(const origin of [null,"https://evil.example"])assert.throws(()=>assertPassOrigin(input(origin)),e=>e.status===403);
});

test("Abigail's passes assign seats, update one panel RSVP and stay in her event", async () => {
  const {context,store}=fixture("xv-abigail");
  const created=await createPass(context,{...details,allowedSeats:2});
  assert.match(created.path,/^\/eventos\/xv-abigail\/pase\//);
  await assert.rejects(confirmPass(created.passToken,{attending:"yes",totalPeople:3},{context}),error=>error.status===400);
  const saved=await confirmPass(created.passToken,{attending:"yes",totalPeople:2,message:"¡Nos vemos!"},{context});
  const updated=await confirmPass(created.passToken,{attending:"yes",totalPeople:1},{context});
  assert.equal(saved.rsvpId,updated.rsvpId);
  const answer=store.get(`events/test-event/rsvps/${saved.rsvpId}`);
  assert.equal(answer.personalizedPass,true);assert.equal(answer.allowedSeats,2);assert.equal(answer.totalPeople,1);
  const other=fixture("alejandra-y-david");
  await assert.rejects(readPass(created.passToken,{context:other.context}),error=>error.status===404);
  assert.equal(other.store.size,1);
});

test("Nahomi keeps personalized names and seat limits with confirmation only by WhatsApp", async () => {
  const {context,store}=fixture('xv-nahomi');
  const first=await createPass(context,{...details,displayName:'Familia de Ana',allowedSeats:2});
  const second=await createPass(context,{...details,displayName:'Familia de Luis',allowedSeats:4});
  assert.match(first.path,/^\/eventos\/xv-nahomi\/pase\//);assert.notEqual(first.passToken,second.passToken);
  const changed=await updatePass(context,first.id,{...details,displayName:'Familia de Ana',allowedSeats:3});
  assert.equal(changed.passToken,first.passToken);
  assert.equal((await readPass(first.passToken,{context})).allowedSeats,3);
  assert.equal((await readPass(second.passToken,{context})).displayName,'Familia de Luis');
  for(const attending of ['yes','no']) await assert.rejects(confirmPass(first.passToken,{attending,totalPeople:attending==='yes'?3:0},{context}),error=>error.code==='whatsapp_confirmation_only');
  await assert.rejects(confirmPass(first.passToken,{attending:'yes',totalPeople:1},{slug:'xv-nahomi'}),error=>error.code==='whatsapp_confirmation_only');
  assert.equal([...store.keys()].filter(key=>key.includes('/rsvps/')).length,0);
  const other=fixture('xv-abigail');await assert.rejects(readPass(first.passToken,{context:other.context}),error=>error.status===404);
});

test("Claudia and Porfirio's passes enforce assigned places and update only their panel", async () => {
  const {context,store}=fixture("claudia-y-porfirio");
  const created=await createPass(context,{...details,displayName:"Familia de prueba",allowedSeats:4});
  assert.match(created.path,/^\/eventos\/claudia-y-porfirio\/pase\//);
  await assert.rejects(confirmPass(created.passToken,{attending:"yes",totalPeople:5},{context}),error=>error.status===400);
  const first=await confirmPass(created.passToken,{attending:"yes",totalPeople:4},{context});
  const updated=await confirmPass(created.passToken,{attending:"yes",totalPeople:2},{context});
  assert.equal(first.rsvpId,updated.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,2);
  assert.equal([...store.keys()].filter(key=>key.includes("/rsvps/")).length,1);
  const other=fixture("xv-abigail");
  await assert.rejects(readPass(created.passToken,{context:other.context}),error=>error.status===404);
  assert.equal(other.store.size,1);
});

test("Narciso and Maritza family passes enforce assigned places and update the same panel response", async () => {
  const {context,store}=fixture("narciso-y-maritza");
  const pass=await createPass(context,details);
  assert.match(pass.path,/\/eventos\/narciso-y-maritza\/pase\//);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:5},{context}),e=>e.status===400);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context});
  const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context});
  assert.equal(first.rsvpId,second.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia López");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,2);
  const other=fixture("xv-abigail");
  await assert.rejects(readPass(pass.passToken,{context:other.context}),e=>e.status===404);
});

test("Debanhi passes enforce assigned people and stay in her panel", async () => {
  const {context,store}=fixture("xv-debanhi-betel");
  const pass=await createPass(context,{...details,displayName:"Familia Torres",allowedSeats:3});
  assert.match(pass.path,/\/eventos\/xv-debanhi-betel\/pase\//);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context}),e=>e.status===400);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3},{context});
  const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context});
  assert.equal(first.rsvpId,second.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia Torres");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,2);
  const other=fixture("narciso-y-maritza");
  await assert.rejects(readPass(pass.passToken,{context:other.context}),e=>e.status===404);
});

test("Gabriel baptism passes use assigned seats, preserve prior RSVPs and stay in the same event", async () => {
  const {context,store}=fixture("bautizo-gabriel");
  const previous={name:"Confirmación anterior",attending:"yes",totalPeople:2};
  store.set("events/test-event/rsvps/legacy-response",previous);
  const pass=await createPass(context,{...details,displayName:"Familia Robledo",allowedSeats:4});
  assert.match(pass.path,/^\/eventos\/bautizo-gabriel\/pase\//);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:5},{context}),e=>e.status===400);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4,message:"Nos vemos"},{context});
  const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3},{context});
  assert.equal(first.rsvpId,second.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia Robledo");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,3);
  assert.equal(store.get("events/test-event/rsvps/legacy-response"),previous);
  assert.equal([...store.keys()].filter(key=>key.includes("/rsvps/")).length,2);
  const renamed=await updatePass(context,pass.id,{...details,displayName:"Familia García",allowedSeats:4});
  assert.equal(renamed.passToken,pass.passToken);
  const publicPass=await readPass(pass.passToken,{context});
  assert.equal(publicPass.displayName,"Familia García");
  assert.equal(publicPass.allowedSeats,4);
  assert.equal(publicPass.phone,undefined);
  const other=fixture("xv-debanhi-betel");
  await assert.rejects(readPass(pass.passToken,{context:other.context}),e=>e.status===404);
});

test("Karla Michelle passes use assigned seats, preserve prior RSVPs and stay in the same event", async () => {
  const {context,store}=fixture("xv-karla-michelle");
  const previous={name:"Confirmación anterior",attending:"yes",totalPeople:2};
  store.set("events/test-event/rsvps/legacy-response",previous);
  const pass=await createPass(context,{...details,displayName:"Familia Michelle",allowedSeats:4});
  assert.match(pass.path,/^\/eventos\/xv-karla-michelle\/pase\//);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:5},{context}),e=>e.status===400);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4,message:"Nos vemos"},{context});
  const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3},{context});
  assert.equal(first.rsvpId,second.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia Michelle");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,3);
  assert.equal(store.get("events/test-event/rsvps/legacy-response"),previous);
  assert.equal([...store.keys()].filter(key=>key.includes("/rsvps/")).length,2);
  const renamed=await updatePass(context,pass.id,{...details,displayName:"Familia García",allowedSeats:4});
  assert.equal(renamed.passToken,pass.passToken);
  const publicPass=await readPass(pass.passToken,{context});
  assert.equal(publicPass.displayName,"Familia García");
  assert.equal(publicPass.allowedSeats,4);
  assert.equal(publicPass.phone,undefined);
  const other=fixture("xv-debanhi-betel");
  await assert.rejects(readPass(pass.passToken,{context:other.context}),e=>e.status===404);
});

test("Tere Moreno passes use assigned seats, preserve prior RSVPs and stay in the same event", async () => {
  const {context,store}=fixture("tere-moreno");
  const previous={name:"Confirmación anterior",attending:"yes",totalPeople:2};
  store.set("events/test-event/rsvps/legacy-response",previous);
  const pass=await createPass(context,{...details,displayName:"Familia de Tere",allowedSeats:4});
  assert.match(pass.path,/^\/eventos\/tere-moreno\/pase\//);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:5},{context}),e=>e.status===400);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4,message:"Nos vemos"},{context});
  const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3},{context});
  assert.equal(first.rsvpId,second.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia de Tere");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,3);
  assert.equal(store.get("events/test-event/rsvps/legacy-response"),previous);
  assert.equal([...store.keys()].filter(key=>key.includes("/rsvps/")).length,2);
  const renamed=await updatePass(context,pass.id,{...details,displayName:"Familia García",allowedSeats:4});
  assert.equal(renamed.passToken,pass.passToken);
  const publicPass=await readPass(pass.passToken,{context});
  assert.equal(publicPass.displayName,"Familia García");
  assert.equal(publicPass.allowedSeats,4);
  assert.equal(publicPass.phone,undefined);
  const other=fixture("xv-debanhi-betel");
  await assert.rejects(readPass(pass.passToken,{context:other.context}),e=>e.status===404);
});

test("Montserrat and Andrei passes enforce seats, names, the inclusive December 6 deadline and event isolation", async () => {
  const {context,store}=fixture("montserrat-y-andrei");
  context.event.settings.rsvp.deadline="2026-12-06T23:59:59.999-06:00";
  const previous={name:"Confirmación anterior",attending:"yes",totalPeople:2};
  store.set("events/test-event/rsvps/legacy-response",previous);
  const pass=await createPass(context,{...details,displayName:"Familia Reyes Arenas",allowedSeats:4});
  assert.match(pass.path,/^\/eventos\/montserrat-y-andrei\/pase\//);
  const before=Date.parse("2026-12-06T23:59:59.998-06:00");
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:5},{context,now:before}),e=>e.status===400);
  const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4,displayName:"Nombre alterado"},{context,now:before});
  const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3},{context,now:before});
  assert.equal(first.rsvpId,second.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia Reyes Arenas");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,3);
  const after=Date.parse("2026-12-07T00:00:00-06:00");
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context,now:after}),e=>e.status===403&&e.code==="rsvp_closed");
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,3);
  const declined=await confirmPass(pass.passToken,{attending:"no",totalPeople:0},{context,now:before});
  assert.equal(declined.rsvpId,first.rsvpId);
  assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,0);
  assert.equal(store.get("events/test-event/rsvps/legacy-response"),previous);
  const publicPass=await readPass(pass.passToken,{context});
  assert.equal(publicPass.displayName,"Familia Reyes Arenas");assert.equal(publicPass.allowedSeats,4);assert.equal(publicPass.phone,undefined);
  await assert.rejects(readPass(pass.passToken,{context:fixture("xv-debanhi-betel").context}),e=>e.status===404);
});

test("Fabiola and César passes confirm assigned places without an open RSVP form", async()=>{
 const {context,store}=fixture("fabiola-y-cesar");
 const pass=await createPass(context,{...details,displayName:"Familia de prueba",allowedSeats:3});
 assert.match(pass.path,/^\/eventos\/fabiola-y-cesar\/pase\//);
 await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context}),e=>e.status===400);
 const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3,name:"Nombre alterado"},{context});
 const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context});
 assert.equal(first.rsvpId,second.rsvpId);
 assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia de prueba");
 assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,2);
});

test("creator passes use saved opt-in for either template and respect publication and disablement",async()=>{
 for(const templateKey of ["flexible-celebration","brown-romance"]){
  const {context,store}=fixture("creator-test-invitation");context.event.templateKey=templateKey;context.event.settings.personalizedPasses={enabled:true};
  store.set("slugs/creator-test-invitation",{eventId:"test-event"});
  const resolved=await publishedPassEvent({db:context.ref.firestore,slug:context.event.slug});assert.equal(resolved.event.templateKey,templateKey);
  const pass=await createPass(resolved,{...details,allowedSeats:3});assert.match(pass.path,/^\/eventos\/creator-test-invitation\/pase\//);
  await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context:resolved}),e=>e.status===400);
  const result=await confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context:resolved});assert.equal(store.get(`events/test-event/rsvps/${result.rsvpId}`).totalPeople,2);
  const other=fixture("another-created-event");other.context.event.templateKey=templateKey;other.context.event.settings.personalizedPasses={enabled:true};await assert.rejects(readPass(pass.passToken,{context:other.context}),e=>e.status===404);
  context.event.settings.personalizedPasses.enabled=false;await assert.rejects(readPass(pass.passToken,{context}),e=>e.status===404);await assert.rejects(publishedPassEvent({db:context.ref.firestore,slug:context.event.slug}),e=>e.status===404);
  context.event.settings.personalizedPasses.enabled=true;context.event.status="draft";await assert.rejects(publishedPassEvent({db:context.ref.firestore,slug:context.event.slug}),e=>e.status===404);
 }
 assert.throws(()=>passPath("token","creator-test-invitation"),e=>e.status===404);
});


test("María José keeps personalized names and seat limits with confirmation only by WhatsApp", async () => {
  const {context,store}=fixture('xv-maria-jose');
  const first=await createPass(context,{...details,displayName:'Familia de Ana',allowedSeats:2});
  const second=await createPass(context,{...details,displayName:'Familia de Luis',allowedSeats:4});
  assert.match(first.path,/^\/eventos\/xv-maria-jose\/pase\//);assert.notEqual(first.passToken,second.passToken);
  const changed=await updatePass(context,first.id,{...details,displayName:'Familia de Ana',allowedSeats:3});
  assert.equal(changed.passToken,first.passToken);
  assert.equal((await readPass(first.passToken,{context})).allowedSeats,3);
  assert.equal((await readPass(second.passToken,{context})).displayName,'Familia de Luis');
  for(const attending of ['yes','no']) await assert.rejects(confirmPass(first.passToken,{attending,totalPeople:attending==='yes'?3:0},{context}),error=>error.code==='whatsapp_confirmation_only');
  await assert.rejects(confirmPass(first.passToken,{attending:'yes',totalPeople:1},{slug:'xv-maria-jose'}),error=>error.code==='whatsapp_confirmation_only');
  assert.equal([...store.keys()].filter(key=>key.includes('/rsvps/')).length,0);
  const other=fixture('xv-abigail');await assert.rejects(readPass(first.passToken,{context:other.context}),error=>error.status===404);
});

 test("Yamileth no longer accepts personalized passes",async()=>{const {context}=fixture("xv-yamileth");await assert.rejects(createPass(context,details),e=>e.status===404);assert.throws(()=>passPath("token","xv-yamileth"),e=>e.status===404);});


test("Carla y Vicente keeps personalized names and seat limits with confirmation only by WhatsApp", async () => {
  const {context,store}=fixture('carla-y-vicente');
  const first=await createPass(context,{...details,displayName:'Familia de Ana',allowedSeats:2});
  const second=await createPass(context,{...details,displayName:'Familia de Luis',allowedSeats:4});
  assert.match(first.path,/^\/eventos\/carla-y-vicente\/pase\//);assert.notEqual(first.passToken,second.passToken);
  const changed=await updatePass(context,first.id,{...details,displayName:'Familia de Ana',allowedSeats:3});
  assert.equal(changed.passToken,first.passToken);
  assert.equal((await readPass(first.passToken,{context})).allowedSeats,3);
  assert.equal((await readPass(second.passToken,{context})).displayName,'Familia de Luis');
  for(const attending of ['yes','no']) await assert.rejects(confirmPass(first.passToken,{attending,totalPeople:attending==='yes'?3:0},{context}),error=>error.code==='whatsapp_confirmation_only');
  await assert.rejects(confirmPass(first.passToken,{attending:'yes',totalPeople:1},{slug:'carla-y-vicente'}),error=>error.code==='whatsapp_confirmation_only');
  assert.equal([...store.keys()].filter(key=>key.includes('/rsvps/')).length,0);
  const other=fixture('xv-abigail');await assert.rejects(readPass(first.passToken,{context:other.context}),error=>error.status===404);
});

test("Kristell passes preserve assigned seats and song suggestions in one RSVP",async()=>{
 const {context,store}=fixture("kristell-y-ricardo");context.event.settings.rsvp.askSongSuggestion=true;
 const pass=await createPass(context,{...details,allowedSeats:3});
 assert.match(pass.path,/\/eventos\/kristell-y-ricardo\/pase\//);
 await assert.rejects(suggestPassSong(pass.passToken,{songTitle:"Perfect",artist:"Ed Sheeran"},{context}),e=>e.status===400);
 await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context}),e=>e.status===400);
 const result=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3,message:"Felicidades"},{context});
 await suggestPassSong(pass.passToken,{songTitle:"Perfect",artist:"Ed Sheeran",totalPeople:20},{context});
 const path=`events/test-event/rsvps/${result.rsvpId}`;
 assert.equal(store.get(path).totalPeople,3);assert.equal(store.get(path).message,"Felicidades");assert.deepEqual(store.get(path).songSuggestion,{title:"Perfect",artist:"Ed Sheeran"});
 await confirmPass(pass.passToken,{attending:"yes",totalPeople:2,message:"Nos vemos"},{context});
 assert.deepEqual(store.get(path).songSuggestion,{title:"Perfect",artist:"Ed Sheeran"});
 assert.equal([...store.keys()].filter(k=>k.startsWith("events/test-event/rsvps/")).length,1);
 await assert.rejects(suggestPassSong(pass.passToken,{songTitle:" ",artist:"Ed Sheeran"},{context}),e=>e.status===400);
});

test("Luis and Erika passes keep assigned places and update one confirmation",async()=>{
 const {context,store}=fixture("luis-y-erika");
 const pass=await createPass(context,{...details,displayName:"Familia de prueba",allowedSeats:4});
 assert.match(pass.path,/^\/eventos\/luis-y-erika\/pase\//);
 assert.equal((await readPass(pass.passToken,{context})).allowedSeats,4);
 await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:5},{context}),e=>e.status===400);
 const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:4,message:"Nos vemos en la calenda"},{context});
 const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3,message:"Allá estaremos"},{context});
 assert.equal(first.rsvpId,second.rsvpId);assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,3);
 const another=fixture("kristell-y-ricardo");await assert.rejects(readPass(pass.passToken,{context:another.context}),e=>e.status===404);
});

test("AI passes keep assigned seats and ignore disabled message fields on the server",async()=>{
 const {context,store}=fixture('evento-nuevo-ia');context.event.templateKey='ai-designed';context.event.settings.personalizedPasses={enabled:true};context.event.settings.rsvp.askMessage=false;
 const pass=await createPass(context,{displayName:'Familia Ejemplo',allowedSeats:3});
 const saved=await confirmPass(pass.passToken,{attending:'yes',totalPeople:2,message:'Campo desactivado'},{context});
 assert.equal(store.get(`events/test-event/rsvps/${saved.rsvpId}`).message,'');
 assert.equal(store.get(`events/test-event/rsvps/${saved.rsvpId}`).totalPeople,2);
 await assert.rejects(confirmPass(pass.passToken,{attending:'yes',totalPeople:4},{context}),error=>error.status===400);
});

test("Fabiola and Juan Pablo passes enforce places and update one confirmation", async()=>{
 const {context,store}=fixture("fabiola-y-juan-pablo");
 const pass=await createPass(context,{...details,displayName:"Familia de prueba",allowedSeats:3});
 assert.match(pass.path,/^\/eventos\/fabiola-y-juan-pablo\/pase\//);
 await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context}),e=>e.status===400);
 const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3,name:"Nombre alterado"},{context});
 const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context});
 assert.equal(first.rsvpId,second.rsvpId);
 assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia de prueba");
 assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,2);
});

test("Hortensia and Guadalupe passes enforce places and update one confirmation", async()=>{
 const {context,store}=fixture("hortensia-y-guadalupe");
 const pass=await createPass(context,{...details,displayName:"Familia de prueba",allowedSeats:3});
 assert.match(pass.path,/^\/eventos\/hortensia-y-guadalupe\/pase\//);
 await assert.rejects(confirmPass(pass.passToken,{attending:"yes",totalPeople:4},{context}),e=>e.status===400);
 const first=await confirmPass(pass.passToken,{attending:"yes",totalPeople:3,name:"Nombre alterado"},{context});
 const second=await confirmPass(pass.passToken,{attending:"yes",totalPeople:2},{context});
 assert.equal(first.rsvpId,second.rsvpId);
 assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).name,"Familia de prueba");
 assert.equal(store.get(`events/test-event/rsvps/${first.rsvpId}`).totalPeople,2);
});


test("optional table assignment survives edits and link generation, can be cleared and stays private", async()=>{
 const {context,store}=fixture("luis-y-erika");
 const pass=await createPass(context,{...details,tableNumber:"8"});
 const key=`events/test-event/guests/${pass.id}`;
 assert.equal(store.get(key).tableNumber,"8");
 const changed=await updatePass(context,pass.id,{...details,tableNumber:12});
 assert.equal(changed.tableNumber,"12");assert.equal(changed.passToken,pass.passToken);
 const legacy=await updatePass(context,pass.id,details);
 assert.equal(legacy.tableNumber,"12");assert.equal(store.get(key).tableNumber,"12");
 await confirmPass(pass.passToken,{attending:"yes",totalPeople:2,tableNumber:"999"},{context});
 assert.equal(store.get(key).tableNumber,"12");
 assert.equal((await readPass(pass.passToken,{context})).tableNumber,undefined);
 await updatePass(context,pass.id,{...details,tableNumber:""});assert.equal(store.get(key).tableNumber,"");
 const old=await createPass(context,details);assert.equal(old.tableNumber,undefined);
 for(const tableNumber of ["0","-1","1.5","mesa uno","1000000","<script>",false])await assert.rejects(createPass(context,{...details,tableNumber}),e=>e.status===400);
});

test('AI passes expose an assigned table only to that pass; empty tables are omitted and guests cannot change them',async()=>{
 const {context,store}=fixture('evento-mesas-ia');context.event.templateKey='ai-designed';context.event.settings.personalizedPasses={enabled:true};
 const first=await createPass(context,{...details,tableNumber:' 12 '});
 const second=await createPass(context,{...details,displayName:'Otra familia',tableNumber:'7'});
 const initial=await readPass(first.passToken,{context});assert.equal(initial.tableNumber,'12');assert.equal(initial.phone,undefined);assert.equal(initial.notes,undefined);
 assert.equal((await readPass(second.passToken,{context})).tableNumber,'7');
 await confirmPass(first.passToken,{attending:'yes',totalPeople:2,tableNumber:'999'},{context});
 assert.equal((await readPass(first.passToken,{context})).tableNumber,'12');
 await updatePass(context,first.id,{...details,tableNumber:'20'});assert.equal((await readPass(first.passToken,{context})).tableNumber,'20');
 await updatePass(context,first.id,{...details,tableNumber:''});assert.equal((await readPass(first.passToken,{context})).tableNumber,undefined);
 const noTable=await createPass(context,details);assert.equal((await readPass(noTable.passToken,{context})).tableNumber,undefined);
 // Existing malformed legacy values never reach the public UI.
 const key=`events/test-event/guests/${noTable.id}`;store.set(key,{...store.get(key),tableNumber:'<script>bad</script>'});assert.equal((await readPass(noTable.passToken,{context})).tableNumber,undefined);
});

test('optional adult/minor allocations keep legacy passes unchanged and survive edits',async()=>{
 const {context}=fixture();
 const pass=await createPass(context,{...details,seatBreakdown:{adults:2,children:2}});
 assert.deepEqual((await readPass(pass.passToken,{context})).seatBreakdown,{adults:2,children:2});
 const edited=await updatePass(context,pass.id,{...details,displayName:'Familia Pérez'});
 assert.equal(edited.passToken,pass.passToken);assert.deepEqual(edited.seatBreakdown,{adults:2,children:2});
 await assert.rejects(updatePass(context,pass.id,{...details,allowedSeats:3}),e=>e.status===400);
 for(const seatBreakdown of [{adults:1,children:1},{adults:-1,children:5},{adults:2.5,children:1.5},{adults:0,children:4}])await assert.rejects(createPass(context,{...details,seatBreakdown}),e=>e.status===400);
 await updatePass(context,pass.id,{...details,seatBreakdown:null});
 assert.equal((await readPass(pass.passToken,{context})).seatBreakdown,undefined);
});
test('split confirmations enforce each allocation and preserve totals, token and response identity',async()=>{
 const {context,store}=fixture();const pass=await createPass(context,{...details,seatBreakdown:{adults:2,children:2}});
 for(const answer of [{adults:0,children:1,totalPeople:1},{adults:3,children:0,totalPeople:3},{adults:1,children:3,totalPeople:4},{adults:2,children:1,totalPeople:4},{adults:2,totalPeople:2}])await assert.rejects(confirmPass(pass.passToken,{attending:'yes',...answer},{context}),e=>e.status===400);
 const result=await confirmPass(pass.passToken,{attending:'yes',totalPeople:3,adults:2,children:1},{context});
 assert.deepEqual(result.response,{attending:'yes',totalPeople:3,adults:2,children:1,message:''});
 assert.equal(store.get(`events/test-event/rsvps/${result.rsvpId}`).companions,2);
 await assert.rejects(updatePass(context,pass.id,{...details,seatBreakdown:{adults:1,children:3}}),e=>e.status===400);
 await confirmPass(pass.passToken,{attending:'no',totalPeople:0,adults:0,children:0},{context});
 assert.equal((await readPass(pass.passToken,{context})).response.children,0);
 // A legacy client can still confirm a total; stale age counts must not survive.
 await confirmPass(pass.passToken,{attending:'yes',totalPeople:2},{context});
 assert.equal((await readPass(pass.passToken,{context})).response.adults,undefined);
 assert.equal([...store.keys()].filter(k=>k.includes('/rsvps/')).length,1);
});
