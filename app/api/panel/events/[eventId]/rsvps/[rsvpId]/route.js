import {passSeatBreakdown} from '@/lib/event-passes/seat-breakdown';
import { FieldValue } from "firebase-admin/firestore";
import { requireEventOwner } from "@/lib/auth/session";
import { apiError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { panelRsvpSchemaFor, ageCountFields } from "@/lib/rsvp/schema";
export const runtime = "nodejs";
export async function PATCH(request, { params }) { try { assertSameOrigin(request); const { eventId, rsvpId } = await params; const { ref, session, event: ownedEvent } = await requireEventOwner(eventId); const raw=await request.json(); const rsvpRef=ref.collection("rsvps").doc(rsvpId),current=await rsvpRef.get();if(!current.exists)throw new NotFoundError();let limits=null;
if(current.data().personalizedPass&&current.data().guestId){const guest=await ref.collection("guests").doc(current.data().guestId).get();if(guest.exists)limits=passSeatBreakdown(guest.data())}
const ageEvent=(limits||(current.data().personalizedPass&&Number.isInteger(current.data().adults)&&Number.isInteger(current.data().children)))?{...ownedEvent,templateKey:"ai-designed",settings:{...ownedEvent.settings,rsvp:{...ownedEvent.settings?.rsvp,askAgeCounts:true,maxCompanions:19}}}:ownedEvent;
const parsed=panelRsvpSchemaFor(ownedEvent.slug,ageEvent).safeParse(raw);if(!parsed.success)throw new ValidationError("Revisa los datos.",parsed.error.flatten().fieldErrors);const data=parsed.data;
if(limits&&data.attending==="yes"&&(data.adults>limits.adults||data.children>limits.children))throw new ValidationError("La confirmación supera los adultos o menores asignados al pase."); await rsvpRef.update({ ...ageCountFields(data, ageEvent), name: data.name, nameNormalized: data.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), attending: data.attending, companions: data.attending === "yes" ? data.companions : 0, totalPeople: data.attending === "yes" ? data.companions + 1 : 0, menuPreference: data.menuPreference || null, allergies: data.allergies, message: data.message, songSuggestion: data.songTitle || data.artist ? { title: data.songTitle, artist: data.artist } : null, updatedAt: FieldValue.serverTimestamp() }); await ref.firestore.collection("auditLogs").add({ actorUid: session.uid, eventId, action: "rsvp.updated_by_owner", createdAt: FieldValue.serverTimestamp(), metadata: { rsvpId } }); return Response.json({ ok: true }); } catch (error) { return apiError(error); } }
export async function DELETE(request, { params }) {
  try {
    assertSameOrigin(request);
    const { eventId, rsvpId } = await params;
    const { ref, session } = await requireEventOwner(eventId);
    const rsvpRef = ref.collection("rsvps").doc(rsvpId);
    if (!(await rsvpRef.get()).exists) throw new NotFoundError();
    await rsvpRef.delete();
    await ref.firestore.collection("auditLogs").add({
      actorUid: session.uid,
      eventId,
      action: "rsvp.deleted_by_owner",
      createdAt: FieldValue.serverTimestamp(),
      metadata: { rsvpId },
    });
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
