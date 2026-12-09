import {TEXT_MODEL_OPTIONS} from './text-models.js';
// Standard API rates in USD per million tokens, checked 2026-10-25.
// https://developers.openai.com/api/docs/pricing
const imageRates = {
  'gpt-image-2.5-sunburst': {text:5,image:8,output:30},
  'gpt-image-2.5-flare': {text:5,image:8,output:30},
  'gpt-image-2': {text:5,image:8,output:30},
};
const textRates = Object.fromEntries(TEXT_MODEL_OPTIONS.map(({id,input,cached,output})=>[id,{input,cached,output}]));
const tokens = value => Number.isFinite(value) && value >= 0 ? value : null;
function estimate(usd, exchangeRate, pricingDate='2026-10-25') {
  const rate = Number(exchangeRate);
  const mxnPerUsd = Number.isFinite(rate) && rate > 0 ? rate : 19;
  return {usd,mxn:usd*mxnPerUsd,mxnPerUsd,estimated:true,pricingDate};
}
export function imageUsageCost(model, usage, exchangeRate) {
  const rate = imageRates[model];
  const details = usage?.input_tokens_details;
  const text = tokens(details?.text_tokens), image = tokens(details?.image_tokens), output = tokens(usage?.output_tokens);
  if (!rate || text === null || image === null || output === null) return null;
  return estimate((text*rate.text+image*rate.image+output*rate.output)/1e6,exchangeRate);
}
export function textUsageCost(model, usage, exchangeRate) {
  const rate=textRates[model], input=tokens(usage?.input_tokens), output=tokens(usage?.output_tokens);
  const cached=tokens(usage?.input_tokens_details?.cached_tokens) ?? 0;
  if (!rate || input===null || output===null || cached>input) return null;
  return estimate(((input-cached)*rate.input+cached*rate.cached+output*rate.output)/1e6,exchangeRate,'2026-12-08');
}
