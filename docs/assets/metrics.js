(()=>{
  const endpoint="https://detal-stats.hmagev.workers.dev";
  if(!endpoint||location.protocol!=='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
  const key='detal:'+new URL('./',location.href).pathname+':';
  let active=false,current=null,memory={};
  function get(k){try{return localStorage.getItem(key+k)||memory[k]}catch{return memory[k]}}
  function set(k,v){memory[k]=v;try{if(v)localStorage.setItem(key+k,v);else localStorage.removeItem(key+k)}catch{}}
  function source(){
    try{
      const url=new URL(document.referrer);
      if(url.origin!==location.origin&&/^https?:$/.test(url.protocol))return url.hostname.slice(0,120);
    }catch{}
    return 'direct';
  }
  function send(kind,product=0){
    if(!active||get('choice')!=='yes')return;
    try{
      let visitor=get('visitor');
      if(!visitor)set('visitor',visitor=crypto.randomUUID());
      let sid=get('session');
      const now=Date.now();
      if(!sid||now-Number(get('last')||0)>=1800000){
        set('session',sid=crypto.randomUUID());set('source',source());
      }
      set('last',String(now));
      const body=JSON.stringify({eid:crypto.randomUUID(),visitor,sid,product,kind,source:get('source')||'direct',
        device:(navigator.userAgentData?.mobile||/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent))?'mobile':'desktop'});
      fetch(endpoint+'/collect',{method:'POST',body,credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,redirect:'error'}).catch(()=>{});
    }catch{}
  }
  function enable(){
    if(active)return;
    active=true;
    send('visit');
    if(current)send('view',current.id);
  }
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[data-channel]');
    if(link)send(link.dataset.channel,link.closest('dialog')?current?.id||0:0);
  },true);
  const box=document.createElement('aside');
  window.catalogView=(product,modal)=>{
    if(box.isConnected)(modal||document.body).append(box);
    current=product;if(product)send('view',product.id);
  };
  box.className='consent-box';
  box.textContent='Разрешить статистику? Сохраним в браузере случайный идентификатор. В Cloudflare передадим его, время визита, источник, тип устройства, просмотры товаров и нажатия на контакты.';
  const reset=document.createElement('button');
  reset.type='button';reset.className='consent-reset';reset.textContent='Настройки статистики';
  reset.onclick=()=>{active=false;for(const k of ['choice','visitor','session','source','last'])set(k,'');document.body.append(box)};
  document.body.append(reset);
  for(const [label,value] of [['Разрешить','yes'],['Отказаться','no']]){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.onclick=()=>{set('choice',value);box.remove();if(value==='yes')enable()};
    box.append(button);
  }
  if(get('choice')==='yes')enable();
  else if(get('choice')!=='no')document.body.append(box);
})();
