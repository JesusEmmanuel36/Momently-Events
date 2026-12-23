import {seatBreakdownSchema,passSeatBreakdown} from './seat-breakdown.js';
import "server-only";
import {tableNumberSchema} from "../wedding/guest-fields.js";
import { slugPattern } from "../wedding/slug.js";
import { supportsPersonalizedPasses } from "./config.js";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getAdminDb } from "../firebase/admin.js";
import { AppError, ForbiddenError, NotFoundError, ValidationError } from "../errors.js";
import { createSecureToken } from "../security/crypto.js";

export const personalizedPassSlug = "alejandra-y-david";
export const passTokenPattern = /^[A-Za-z0-9_-]{43}$/;
const detailsSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  allowedSeats: z.coerce.number().int().min(1).max(20),
  seatBreakdown:seatBreakdownSchema.nullable().optional(),
  phone: z.string().trim().max(30).default(""),
  tableNumber: tableNumberSchema,
  groupName: z.string().trim().max(100).default(""),
  notes: z.string().trim().max(500).default(""),
});
const answerSchema = z.object({ attending: z.enum(["yes", "no"]), totalPeople: z.number().int().min(0).max(20), adults:z.number().int().min(0).max(20).optional(),children:z.number().int().min(0).max(20).optional(), message: z.string().trim().max(1000).default("") });

export function requirePassEvent(event) {
  if (!supportsPersonalizedPasses(event)) throw new NotFoundError();
}
export function parsePassDetails(raw) {
  const parsed = detailsSchema.safeParse(raw);
  if (!parsed.success) {
    if(parsed.error.flatten().fieldErrors.tableNumber) throw new ValidationError("Ingresa un número de mesa entre 1 y 999999, o déjalo vacío.");
    throw new ValidationError("Escribe un nombre y asigna entre 1 y 20 lugares.");
  }
  if(parsed.data.seatBreakdown&&parsed.data.seatBreakdown.adults+parsed.data.seatBreakdown.children!==parsed.data.allowedSeats)throw new ValidationError("El total debe coincidir con la suma de adultos y menores.");
  return parsed.data;
}
export function passPath(token, eventOrSlug = personalizedPassSlug) { if (!supportsPersonalizedPasses(eventOrSlug)) throw new NotFoundError(); const slug=typeof eventOrSlug === "object" ? eventOrSlug.slug : eventOrSlug; return `/eventos/${slug}/pase/${token}`; }
export function passResponseId(guestId) { return `pass_${guestId}`; }

export async function publishedPassEvent({ db = getAdminDb(), slug: eventSlug = personalizedPassSlug } = {}) {
  if (!slugPattern.test(eventSlug)) throw new NotFoundError();
  const slug = await db.collection("slugs").doc(eventSlug).get();
  if (!slug.exists) throw new AppError("Primero activa este evento para crear y usar sus pases.", 503, "event_not_activated");
  const ref = db.collection("events").doc(slug.data().eventId);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.data().status !== "published") throw new NotFoundError();
  requirePassEvent(snapshot.data());
  if (snapshot.data().slug !== eventSlug) throw new NotFoundError();
  return { ref, event: snapshot.data() };
}

export async function createPass(context, raw) {
  requirePassEvent(context.event);
  const data = parsePassDetails(raw);
  const token = createSecureToken();
  const ref = context.ref.collection("guests").doc();
  await ref.create({ ...data, passToken: token, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  return { id: ref.id, ...data, passToken: token, path: passPath(token, context.event) };
}

export async function updatePass(context, guestId, raw) {
  requirePassEvent(context.event);
  const data = parsePassDetails(raw);
  const ref = context.ref.collection("guests").doc(guestId);
  const response = context.ref.collection("rsvps").doc(passResponseId(guestId));
  let token,tableNumber,seatBreakdown;
  await context.ref.firestore.runTransaction(async transaction => {
    const [guest, answer] = await Promise.all([transaction.get(ref), transaction.get(response)]);
    if (!guest.exists) throw new NotFoundError();
    if (answer.exists && answer.data().totalPeople > data.allowedSeats) throw new ValidationError("Este pase ya confirmó más personas. Ajusta primero su confirmación en el panel antes de reducir los lugares.");
    seatBreakdown=data.seatBreakdown===undefined?(guest.data().seatBreakdown??null):data.seatBreakdown;
    if(seatBreakdown&&seatBreakdown.adults+seatBreakdown.children!==data.allowedSeats)throw new ValidationError("Actualiza el desglose de adultos y menores para cambiar el total de este pase.");
    const counts=passSeatBreakdown({...data,seatBreakdown});
    if(answer.exists&&counts&&answer.data().attending==='yes'&&((answer.data().adults??0)>counts.adults||(answer.data().children??0)>counts.children))throw new ValidationError("El pase ya confirmó más adultos o menores. Ajusta primero su confirmación antes de reducir los lugares.");
    token = guest.data().passToken || createSecureToken();
    tableNumber = data.tableNumber ?? guest.data().tableNumber ?? "";
    transaction.update(ref, { ...data, tableNumber, passToken: token, updatedAt: FieldValue.serverTimestamp() });
    if (answer.exists) transaction.update(response, { name: data.displayName, nameNormalized: normalize(data.displayName), allowedSeats: data.allowedSeats, updatedAt: FieldValue.serverTimestamp() });
  });
  return { id: guestId, ...data, ...(seatBreakdown?{seatBreakdown}:{}), tableNumber, passToken: token, path: passPath(token, context.event) };
}

async function findPass(context, token) {
  requirePassEvent(context.event);
  if (!passTokenPattern.test(token)) throw new NotFoundError("Este pase no está disponible. Solicita tu enlace a los novios.");
  const matches = await context.ref.collection("guests").where("passToken", "==", token).limit(1).get();
  if (matches.empty) throw new NotFoundError("Este pase ya no está disponible. Solicita tu enlace a los novios.");
  return matches.docs[0];
}

export async function readPass(token, { context, slug = personalizedPassSlug } = {}) {
  context ||= await publishedPassEvent({ slug });
  const guest = await findPass(context, token);
  const response = await context.ref.collection("rsvps").doc(passResponseId(guest.id)).get();
  const data = guest.data(); const answer = response.data();
  const table=context.event.templateKey === "ai-designed" ? tableNumberSchema.safeParse(data.tableNumber) : null;
  return { displayName: data.displayName, allowedSeats: data.allowedSeats,
    ...(passSeatBreakdown(data)?{seatBreakdown:passSeatBreakdown(data)}:{}),
    ...(table?.success && table.data ? {tableNumber:table.data} : {}),
    response: response.exists ? { attending: answer.attending, totalPeople: answer.totalPeople, message: answer.message || "",...(Number.isInteger(answer.adults)&&Number.isInteger(answer.children)?{adults:answer.adults,children:answer.children}:{}) } : null,
  };
}
const normalize = name => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export async function confirmPass(token, raw, { context, slug = personalizedPassSlug, now = Date.now() } = {}) {
  if (["xv-nahomi", "xv-maria-jose", "carla-y-vicente"].includes(context?.event?.slug || slug)) throw new AppError("Confirma tu asistencia por WhatsApp desde el botón de tu pase.", 403, "whatsapp_confirmation_only");
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Revisa la asistencia y el número de personas.");
  context ||= await publishedPassEvent({ slug });
  const guest = await findPass(context, token);
  const responseRef = context.ref.collection("rsvps").doc(passResponseId(guest.id));
  let saved;
  await context.ref.firestore.runTransaction(async transaction => {
    const [currentGuest, currentEvent, existing] = await Promise.all([transaction.get(guest.ref), transaction.get(context.ref), transaction.get(responseRef)]);
    if (!currentGuest.exists || currentGuest.data().passToken !== token) throw new NotFoundError("Este pase ya no está disponible.");
    const event = currentEvent.data();
    if (!currentEvent.exists || event.status !== "published") throw new NotFoundError();
    requirePassEvent(event);
    const settings = event.settings?.rsvp;
    if (!settings?.enabled) throw new AppError("Las confirmaciones no están disponibles.", 403, "rsvp_disabled");
    const deadline = settings.deadline?.toDate?.() || (settings.deadline ? new Date(settings.deadline) : null);
    if (deadline && now > deadline.getTime()) throw new AppError("El periodo de confirmaciones ya terminó.", 403, "rsvp_closed");
    const details = currentGuest.data(); const answer = parsed.data;
    if (answer.attending === "yes" && (answer.totalPeople < 1 || answer.totalPeople > details.allowedSeats)) throw new ValidationError(`Tu pase permite hasta ${details.allowedSeats} personas en total, incluyendo a la persona titular.`);
    if (answer.attending === "no" && answer.totalPeople !== 0) throw new ValidationError("Si no asistirás, el número de personas debe ser cero.");
    if(event.templateKey === "ai-designed" && event.settings?.rsvp?.askMessage === false) answer.message = "";
    const limits=passSeatBreakdown(details);let counts={};
    if(limits&&(answer.adults!==undefined||answer.children!==undefined)){
      if(answer.adults===undefined||answer.children===undefined||(answer.attending==="yes"&&answer.adults<1)||answer.adults+answer.children!==answer.totalPeople||answer.adults>limits.adults||answer.children>limits.children)throw new ValidationError("Revisa los adultos y menores: deben coincidir con el total y respetar los lugares asignados.");
      counts={adults:answer.adults,children:answer.children};
    }
    saved = { ...counts, attending: answer.attending, totalPeople: answer.totalPeople, message: answer.message };
    const value = { name: details.displayName, nameNormalized: normalize(details.displayName), ...saved,
      companions: answer.attending === "yes" ? answer.totalPeople - 1 : 0, allowedSeats: details.allowedSeats, guestId: guest.id,
      menuPreference: null, allergies: "", songSuggestion: event.slug === "kristell-y-ricardo" ? (existing.data()?.songSuggestion || null) : null, source: "web", personalizedPass: true,
      ...(!Object.keys(counts).length&&(existing.data()?.adults!==undefined||existing.data()?.children!==undefined)?{adults:null,children:null}:{}),
      editTokenHash: null, updatedAt: FieldValue.serverTimestamp(),
      ...(!existing.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
    };
    transaction.set(responseRef, value, { merge: true });
  });
  return { ok: true, rsvpId: responseRef.id, response: saved };
}

export async function deletePass(context, guestId) {
  requirePassEvent(context.event);
  const ref = context.ref.collection("guests").doc(guestId);
  if (!(await ref.get()).exists) throw new NotFoundError();
  await ref.delete();
}

export function assertPassOrigin(request) {
  const url = new URL(request.url);
  const expected = `${url.protocol}//${request.headers.get("host") || url.host}`;
  if (request.headers.get("origin") !== expected) throw new ForbiddenError("Origen de solicitud no permitido.");
}

export async function suggestPassSong(token,raw,{context,slug}={}) {
 if((context?.event?.slug||slug)!=="kristell-y-ricardo")throw new NotFoundError();
 const parsed=z.object({songTitle:z.string().trim().min(1).max(120),artist:z.string().trim().min(1).max(120)}).safeParse(raw);
 if(!parsed.success)throw new ValidationError("Escribe la canción y el artista.");
 context ||= await publishedPassEvent({slug});
 const guest=await findPass(context,token),responseRef=context.ref.collection("rsvps").doc(passResponseId(guest.id));
 await context.ref.firestore.runTransaction(async tx=>{
  const [currentGuest,currentEvent,response]=await Promise.all([tx.get(guest.ref),tx.get(context.ref),tx.get(responseRef)]);
  if(!currentGuest.exists||currentGuest.data().passToken!==token||!currentEvent.exists||currentEvent.data().status!=="published")throw new NotFoundError();
  const event=currentEvent.data();requirePassEvent(event);
  if(!event.settings?.rsvp?.enabled||!event.settings.rsvp.askSongSuggestion)throw new AppError("Las sugerencias no están disponibles.",403,"songs_disabled");
  const deadline=event.settings.rsvp.deadline?.toDate?.()||(event.settings.rsvp.deadline?new Date(event.settings.rsvp.deadline):null);
  if(deadline&&Date.now()>deadline.getTime())throw new AppError("El periodo de confirmaciones terminó.",403,"rsvp_closed");
  if(!response.exists)throw new ValidationError("Primero confirma tu asistencia desde tu pase para agregar una canción.");
  tx.update(responseRef,{songSuggestion:{title:parsed.data.songTitle,artist:parsed.data.artist},updatedAt:FieldValue.serverTimestamp()});
 });
 return {ok:true};
}
