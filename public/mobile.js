const $=id=>document.getElementById(id);
let landscape=false,keyboard=false;
function layout(){
 let [w,h]=$('device').value.split(',').map(Number);if(landscape)[w,h]=[h,w];
 const keyboardHeight=keyboard?Math.min(220,Math.floor(h*.38)):0;
 $('keys').hidden=!keyboard;$('keys').style.height=keyboardHeight+'px';
 const frameH=h-keyboardHeight-(keyboard?7:0);
 $('app').style.width=w+'px';$('app').style.height=frameH+'px';
 const outerW=w+18,outerH=h+51;
 $('phone').style.width=outerW+'px';$('phone').style.height=outerH+'px';
 const scale=$('zoom').value==='fit'?Math.min(1,Math.max(.15,Math.min(($('stage').clientWidth-32)/outerW,($('stage').clientHeight-32)/outerH))):1;
 $('phone').style.transform='scale('+scale+')';$('slot').style.width=outerW*scale+'px';$('slot').style.height=outerH*scale+'px';
 $('dimensions').textContent=w+' × '+frameH+' CSS px · '+Math.round(scale*100)+'%'+(keyboard?' · клавиатура (макет)':'');
}
$('device').onchange=layout;$('zoom').onchange=layout;
$('rotate').onclick=()=>{landscape=!landscape;$('rotate').setAttribute('aria-pressed',String(landscape));layout()};
$('keyboard').onclick=()=>{keyboard=!keyboard;$('keyboard').setAttribute('aria-pressed',String(keyboard));layout()};
$('reload').onclick=()=>{$('app').contentWindow.location.reload()};
new ResizeObserver(layout).observe($('stage'));layout();
