// Psyche switches control optional retrieval, never delete evidence or disable Mirror.
export function psychePreferences(value){
 return {psycheEnabled:value?.psycheEnabled!==false,psycheMotifsEnabled:value?.psycheMotifsEnabled!==false,psycheResonanceEnabled:value?.psycheResonanceEnabled!==false};
}
