// Shared schema for native Gemini safety policy. Keep defaults compatible with existing profiles.
export const geminiSafetyCategories=Object.freeze(['HARM_CATEGORY_HARASSMENT','HARM_CATEGORY_HATE_SPEECH','HARM_CATEGORY_SEXUALLY_EXPLICIT','HARM_CATEGORY_DANGEROUS_CONTENT']);
export const geminiSafetyThresholds=Object.freeze(['BLOCK_LOW_AND_ABOVE','BLOCK_MEDIUM_AND_ABOVE','BLOCK_ONLY_HIGH','OFF']);
export const geminiSafetyDefault='BLOCK_MEDIUM_AND_ABOVE';
export function geminiSafetySettings(value){
 return geminiSafetyCategories.map(category=>({category,threshold:geminiSafetyThresholds.includes(value?.[category])?value[category]:geminiSafetyDefault}));
}

export function geminiSafetyPolicy(value){return Object.fromEntries(geminiSafetySettings(value).map(({category,threshold})=>[category,threshold]));}
