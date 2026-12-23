// Strict data-only theme import. Never accepts executable CSS, URLs or arbitrary properties.
const ranges={edgeFade:[0,36],edgeFadeTop:[0,80],edgeFadeBottom:[0,80],avatarSize:[28,96],gap:[4,24],fontWeight:[300,600],uiSize:[11,16],composerHeight:[36,80],chatAlpha:[0,100],size:[13,24],leading:[1.2,2.2],letter:[0,2],width:[420,1200],pad:[8,30],alpha:[0,100],blur:[0,24],panelBlur:[0,16],dim:[0,65],radius:[0,20],dropSize:[2,4.5]};
const fonts=['Georgia,serif','Times New Roman,serif','system-ui,sans-serif','monospace'];
const enums={mobilePortraitLayout:['header','center','side'],layout:['horizon','workspace'],theme:['dark','light'],font:fonts,ui:fonts,dropFont:fonts,backgroundPosition:['center','top','bottom','left','right'],backgroundScale:['cover','contain']};
export function normalizeTheme(input,defaults){
 const out={...defaults};if(!input||typeof input!=='object'||Array.isArray(input))return out;
 for(const [k,d] of Object.entries(defaults)){
  if(!Object.hasOwn(input,k)||typeof input[k]!==typeof d)continue;const v=input[k];
  if(typeof d==='boolean')out[k]=v;
  else if(ranges[k]&&Number.isFinite(v))out[k]=Math.max(ranges[k][0],Math.min(ranges[k][1],v));
  else if(enums[k]?.includes(v))out[k]=v;
  else if(['dropColor','textColor','accentColor','surfaceColor'].includes(k)&&/^#[0-9a-f]{6}$/i.test(v))out[k]=v;
  else if(k==='background'&&(['none','moonlight','forest','paper','nebula'].includes(v)||/^[a-f0-9]{64}$/.test(v)))out[k]=v;
 }
 // Replace only the old untouched glass defaults; preserve deliberately customized settings.
 if(defaults.alpha===38&&defaults.panelBlur===12&&input.alpha===86&&input.panelBlur===0){out.alpha=38;out.panelBlur=12}
 // Older themes used a single edgeFade. Migrate each missing side without overriding explicit values.
 if(typeof input.edgeFade==='number'&&Number.isFinite(input.edgeFade))for(const k of ['edgeFadeTop','edgeFadeBottom'])if(Object.hasOwn(defaults,k)&&!Object.hasOwn(input,k))out[k]=Math.max(0,Math.min(36,input.edgeFade));
 return out;
}
export const themeDocument=theme=>({schema:1,type:'starlight-theme',theme:{...theme}});

// Coordinated transparency presets, independent of font, palette and background image.
export const glassPresets={dense:{chatAlpha:75,dim:30,blur:2,alpha:75,panelBlur:12},balanced:{chatAlpha:45,dim:18,blur:0,alpha:48,panelBlur:8},airy:{chatAlpha:22,dim:8,blur:0,alpha:28,panelBlur:5},ethereal:{chatAlpha:5,dim:0,blur:0,alpha:15,panelBlur:2}};
