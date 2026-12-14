// Keep all fallback callbacks tied to the tap that started playback.
function createWordSpeaker(recordings,notify){
  const player=new Audio();
  let generation=0, timer, utterance;
  function stop(){
    generation++;clearTimeout(timer);
    player.onplaying=player.onerror=null;
    player.pause();
    if(utterance)utterance.onstart=utterance.onerror=utterance.onend=null;
    utterance=null;
    window.speechSynthesis?.cancel();
  }
  function speak(text){
    stop();
    const word=text.trim(),id=generation;
    if(!word)return;
    // Start media playback during the tap. Safari can reject play() after an async fallback.
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    const file=Object.hasOwn(recordings,word)?recordings[word]:
      (Object.hasOwn(recordings,word.toLowerCase())?recordings[word.toLowerCase()]:'');
    const methods=file?['recording','online','system']:['online','system'];
    function next(){
      if(id!==generation)return;
      clearTimeout(timer);
      const method=methods.shift();
      if(!method){notify('暂时无法播放发音，请检查网络和媒体音量后再点一下。');return}
      let active=true;
      function failed(){
        if(!active||id!==generation)return;
        active=false;clearTimeout(timer);
        if(method==='system'){
          if(utterance)utterance.onstart=utterance.onerror=utterance.onend=null;
          window.speechSynthesis?.cancel();utterance=null;
        }else{player.onplaying=player.onerror=null;player.pause()}
        next();
      }
      function started(){if(active&&id===generation)clearTimeout(timer)}
      timer=setTimeout(failed,3500);
      try{
        if(method==='system'){
          const synth=window.speechSynthesis;
          if(!synth){failed();return}
          utterance=new SpeechSynthesisUtterance(word);utterance.lang='en-US';utterance.rate=.86;
          const voice=synth.getVoices().find(v=>/^en[-_]US$/i.test(v.lang)&&v.localService);
          if(voice)utterance.voice=voice;
          utterance.onstart=started;utterance.onend=started;utterance.onerror=failed;
          if(synth.paused)synth.resume();
          synth.speak(utterance);
        }else{
          player.onerror=failed;player.onplaying=started;
          player.src=method==='recording'?file:'https://dict.youdao.com/dictvoice?type=2&audio='+encodeURIComponent(word);
          player.play().catch(failed);
        }
      }catch{failed()}
    }
    next();
  }
  return {speak,stop};
}

// Original learner-friendly glosses for common flashcards. Other words use the cited dictionary.
const learnerGlosses={
  curious:'Wanting to know or find out more about something.',
  tight:'Fitting closely, with very little space to move.',
  yard:'An area of ground beside a building. A yard is also a unit of length equal to three feet.',
  refrigerator:'A large appliance that keeps food and drinks cold.',
  'bathing suit':'Clothing you wear when you go swimming.',
  curtain:'A piece of fabric you can draw across a window.',
  ancient:'Belonging to a time very long ago.',
  castle:'A large, strong building once used to defend the people living inside.',
  pickles:'Vegetables, especially cucumbers, preserved in vinegar or salty water.',
  electricity:'Energy that can flow through wires and power lights and machines.',
  assignment:'A piece of work someone asks you to complete.',
  'turn in':'To give completed work to the person who asked for it.',
  allergy:'A reaction to a substance that most people can touch, eat or breathe without becoming ill.',
  scissors:'A tool with two blades that move against each other to cut things.',
  dishcloth:'A cloth used for washing dishes or wiping kitchen surfaces.',
  'flip-flops':'Flat sandals held on by a strap that goes between two toes.',
  fantastic:'Extremely good or enjoyable. It can also describe something imaginary.',
  blur:'To make something difficult to see clearly, or to become unclear.',
  truck:'A large road vehicle used to carry goods. In British English it is often called a lorry.',
  'tug of war':'A game in which two teams pull opposite ends of a rope.',
  director:'Someone who manages an organisation or decides how a film or play is made.',
  conceal:'To keep someone or something hidden from view or from discovery.',
  crosswalk:'A marked place where people can cross a road. In British English it is called a pedestrian crossing.'
};
function createFlashDefinition(panel, library){
  const text=panel.querySelector('p'),source=panel.querySelector('p ~ small'),link=panel.querySelector('a');
  const cache=new Map();let controller;
  const detail=panel.querySelector('.gloss-detail'), title=detail.querySelector('strong');
  const status=detail.querySelector('span'), action=detail.querySelector('button');
  const meanings=new Map();
  let selection=0, active=null;
  function refreshSaved(){
    if(!active)return;
    const saved=library.find(active);
    if(saved){
      status.textContent=saved.meaning;
      action.textContent='已收录';action.disabled=true;
    }
  }
  function renderGloss(gloss){
    const fragment=document.createDocumentFragment();
    for(const part of gloss.match(/[A-Za-z]+(?:[’'-][A-Za-z]+)*|[^A-Za-z]+/g)||[]){
      if(!/^[A-Za-z]/.test(part)){fragment.append(part);continue}
      const token=document.createElement('button');
      token.type='button';token.className='gloss-token';token.textContent=part;
      token.setAttribute('aria-pressed','false');fragment.append(token);
    }
    text.replaceChildren(fragment);
  }
  async function selectToken(token){
    const ticket=++selection;
    text.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
    token.setAttribute('aria-pressed','true');
    const key=token.textContent.toLowerCase().replaceAll('’',"'");
    active=key;detail.hidden=false;title.textContent=key;
    action.onclick=null;action.disabled=true;action.textContent='收进拾词';
    if(library.find(key)){refreshSaved();return}
    status.textContent='正在查中文…';
    try{
      const item=meanings.get(key)||await library.translate(key);
      meanings.set(key,item);
      if(ticket!==selection)return;
      status.textContent=item.meaning;action.disabled=false;
      action.onclick=()=>library.find(key)?refreshSaved():library.collect({...item,word:key});
    }catch{
      if(ticket!==selection)return;
      status.textContent='中文释义暂时没查到。';
      action.disabled=false;action.textContent='重试';action.onclick=()=>selectToken(token);
    }
  }
  text.onclick=event=>{
    const token=event.target.closest('.gloss-token');
    if(token)selectToken(token);
  };
  function clear(){controller?.abort();controller=null;selection++;active=null;detail.hidden=true;panel.hidden=true}
  async function show(word){
    clear();panel.hidden=false;
    const key=word.toLowerCase().trim();link.href='https://dictionary.cambridge.org/search/english/direct/?q='+encodeURIComponent(key);
    if(Object.hasOwn(learnerGlosses,key)){renderGloss(learnerGlosses[key]);source.textContent='拾词简明释义';return}
    function display(value){renderGloss(value);source.textContent='来源：Free Dictionary API'}
    if(cache.has(key)){display(cache.get(key));return}
    const job=new AbortController();controller=job;
    const timer=setTimeout(()=>job.abort(),6500);text.textContent='正在查英文释义…';source.textContent='';
    try{
      const response=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(key),{signal:job.signal});
      if(!response.ok)throw Error();
      const data=await response.json();
      const meaning=data.flatMap(entry=>entry.meanings||[]).find(m=>m.definitions?.[0]?.definition);
      if(!meaning)throw Error();
      const gloss=meaning.partOfSpeech+' · '+meaning.definitions[0].definition;
      cache.set(key,gloss);if(controller===job)display(gloss);
    }catch{if(controller===job)text.textContent='暂未取得英文释义，可以点下方查词。'}
    finally{clearTimeout(timer)}
  }
  return {clear,show,refreshSaved};
}
