import {DeletionClient} from './account-deletion-client.js';
const client=new DeletionClient();
const preview=new URLSearchParams(location.search).get('preview')==='1';
const $=id=>document.getElementById(id), consent=$('understood'),start=$('start'),googleBox=$('google');
let catalogues={},language='en',locked=false,initialized=false,lastMessage='';
const t=key=>catalogues[language]?.[key]??key;
function message(key){lastMessage=key;$('status').textContent=t(key);}
function applyLanguage(code){
  language=catalogues[code]?code:'en';document.documentElement.lang=language;
  document.documentElement.dir=language==='ar'?'rtl':'ltr';$('language').value=language;
  for(const el of document.querySelectorAll('[data-key]'))el.textContent=t(el.dataset.key);
  if(lastMessage)message(lastMessage);
}
try {
  const response=await fetch('./account-deletion-locales.json',{cache:'no-store'});
  if(response.ok)catalogues=await response.json();
}catch{/* English stays readable; no user/session data is in this request. */}
applyLanguage(navigator.language.split('-')[0]);
$('language').onchange=()=>applyLanguage($('language').value);
consent.onchange=()=>{start.disabled=preview||!consent.checked||locked;googleBox.hidden=!consent.checked;};
if(preview){consent.disabled=true;message('Preview: account deletion is disabled.');}
async function loadGoogle(){
  if(window.google?.accounts?.id)return;
  await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';
    script.async=true;script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
}
function failed(error){
  message(error?.message==='ACCOUNT_NOT_FOUND'
    ?'No Stop This Planet account was found for that Google account.'
    :'Could not confirm the request. Try again or contact support.');
  locked=false;start.disabled=!consent.checked;
}
start.onclick=async()=>{
  if(preview||!consent.checked||locked)return;locked=true;start.disabled=true;
  try{
    const challenge=await client.start();
    if(challenge.accepted){message('Deletion request accepted.');googleBox.hidden=true;return;}
    await loadGoogle();
    if(!consent.checked){locked=false;start.disabled=true;return;}
    // One initialization per page. Reload for a new nonce after a cancelled or
    // expired flow; no One Tap, automatic sign-in, token storage or profile read.
    if(initialized){location.reload();return;}initialized=true;
    googleBox.hidden=false;
    window.google.accounts.id.initialize({
      client_id:'1009156723775-otihe0kggrco62tb5ijbk6p3ak4cveb4.apps.googleusercontent.com',
      nonce:challenge.nonce,auto_select:false,ux_mode:'popup',
      callback:async result=>{
        if(!consent.checked)return;
        try{
          await client.confirm(result.credential);
          googleBox.hidden=true;consent.disabled=true;
          // Web cannot claim to have erased files on an uninstalled phone.
          message('Deletion request accepted.');
        }catch(error){failed(error);}
      },
    });
    window.google.accounts.id.renderButton(googleBox,{theme:'outline',size:'large',width:Math.min(400,googleBox.clientWidth),locale:language});
  }catch(error){failed(error);}
};
