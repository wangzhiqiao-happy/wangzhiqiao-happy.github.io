// The files are IPA Dictionary's US English transcription of CMUdict.
const lookupPronunciation=(()=>{
  const loads=new Map();
  async function entry(word){
    const index=word.codePointAt(0)%8;
    if(!loads.has(index)){
      const load=fetch('./ipa-us-'+index+'.bin').then(async response=>{
        if(!response.ok)throw Error('Dictionary unavailable');
        const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
        const rows=(await new Response(stream).text()).split('\n');
        return new Map(rows.map(row=>row.split('\t')));
      }).catch(error=>{loads.delete(index);throw error});
      loads.set(index,load);
    }
    return (await loads.get(index)).get(word)?.split(', ')[0]||'';
  }
  return async text=>{
    const word=text.trim().toLowerCase().replaceAll('’',"'");
    if(!word)return '';
    try{
      const direct=await entry(word);
      if(direct)return direct;
      const parts=word.split(/[\s-]+/).filter(Boolean);
      if(parts.length<2)return '';
      const sounds=await Promise.all(parts.map(entry));
      return sounds.every(Boolean)?'/'+sounds.map(s=>s.slice(1,-1)).join(' ')+'/':'';
    }catch{return ''}
  };
})();
customElements.define('word-ipa',class extends HTMLElement{
  async connectedCallback(){
    if(this.textContent)return;
    this.textContent='…';
    this.textContent=await lookupPronunciation(this.dataset.word)||'音标待补充';
  }
});
