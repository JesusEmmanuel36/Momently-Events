import {z} from 'zod';
// Standard short-context USD per million tokens; verified 2026-12-08.
export const TEXT_MODEL_OPTIONS=[
 {id:'gpt-6.1-sol',label:'Sol · Modelo actual · 0% de ahorro',input:2,cached:0.1,output:10},
 {id:'gpt-6.1-terra',label:'Terra · 50% de ahorro estimado',input:1,cached:0.05,output:5},
 {id:'gpt-6-luna',label:'Luna · 95% de ahorro estimado',input:0.1,cached:0.01,output:0.5},
];
export const DEFAULT_TEXT_MODEL='gpt-6.1-sol';
export const textModelSchema=z.enum(TEXT_MODEL_OPTIONS.map(model=>model.id));
export function normalizeTextModel(value){const parsed=textModelSchema.safeParse(value);return parsed.success?parsed.data:DEFAULT_TEXT_MODEL}
export function resolveTextModel(value,env=process.env){return value===undefined?(env.OPENAI_TEXT_MODEL||DEFAULT_TEXT_MODEL):textModelSchema.parse(value)}
