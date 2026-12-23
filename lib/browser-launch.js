// Open the local page only after the listening callback; never use a shell.
export function browserLaunch({platform,env={},args=[],url}){
 if(args.includes('--no-open')||env.STARLIGHT_NO_OPEN==='1')return null;
 const target=url+(args.includes('--mobile')?'/mobile':'');
 const termux=platform==='android'||(platform==='linux'&&(/(?:^|\/)com\.termux(?:\/|$)/.test(env.PREFIX??'')||!!env.TERMUX_VERSION));
 if(termux)return {command:'termux-open-url',args:[target]};
 if(platform==='win32'&&args.includes('--open'))return {command:'explorer.exe',args:[target]};
 return null;
}
