// Compare readings at the same position so that one bad line cannot discard a page.
function screenshotChoices(readings) {
  const accepted = [];
  const normalize = text => text.toLowerCase().replace(/[’‘]/g, "'")
    .replace(/^[“"‘(]+|[.,!?;:”“"’)]+$/g, '');
  const candidates = readings.flatMap((reading, pass) => (reading.lines || []).flatMap((line, lineIndex) =>
    (line.words || []).map((word, index) => ({
      text: normalize(word.text.trim()), confidence: word.confidence,
      box: word.bbox, lineId: pass + '-' + lineIndex, index
    }))
  )).filter(w => w.box && w.confidence >= 45 && /^[a-z]+(?:[-'][a-z]+)*$/.test(w.text)
    && (w.text.length > 1 || ['a','i'].includes(w.text)) && w.text !== 'duolingo');
  candidates.sort((a,b) => b.confidence - a.confidence);
  function overlaps(a,b) {
    const width = Math.max(0, Math.min(a.x1,b.x1) - Math.max(a.x0,b.x0));
    const height = Math.max(0, Math.min(a.y1,b.y1) - Math.max(a.y0,b.y0));
    return width * height > .55 * Math.min((a.x1-a.x0)*(a.y1-a.y0),(b.x1-b.x0)*(b.y1-b.y0));
  }
  const winners = new Map();
  for (const word of candidates) {
    let best = accepted.find(existing => overlaps(existing.box, word.box));
    if (!best) { best = word; accepted.push(word); }
    winners.set(word, best);
  }
  const phrases = new Set();
  const lines = new Map();
  for (const word of candidates) {
    if (!lines.has(word.lineId)) lines.set(word.lineId, []);
    lines.get(word.lineId).push(word);
  }
  for (const words of lines.values()) {
    words.sort((a,b) => a.index - b.index);
    let group = [];
    function finish() {
      if (group.length >= 2 && group.length <= 8) phrases.add(group.map(w => winners.get(w).text).join(' '));
      group = [];
    }
    for (const w of words) {
      const prev = group[group.length-1];
      if (prev && (prev.index + 1 !== w.index || w.box.x0-prev.box.x1 > 1.5*(w.box.y1-w.box.y0))) finish();
      group.push(w);
    }
    finish();
  }
  accepted.sort((a,b) => a.box.y0-b.box.y0 || a.box.x0-b.box.x0);
  return [...new Set([...accepted.map(w => w.text), ...phrases])];
}

async function readScreenshot(worker, canvas) {
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  try {
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    const original = (await worker.recognize(canvas)).data;
    const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
    for (let i=0; i<pixels.data.length; i+=4) {
      // Pale gray lettering needs contrast. Saturated pen marks should fade into the paper.
      const r=pixels.data[i], g=pixels.data[i+1], b=pixels.data[i+2];
      const high=Math.max(r,g,b), low=Math.min(r,g,b);
      const gray = high-low > 85 && high > 170 ? 255 : .299*r+.587*g+.114*b;
      const ink = Math.max(0, Math.min(255,(gray-245)*4+255));
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=ink;
    }
    ctx.putImageData(pixels,0,0);
    try {
      const enhanced = (await worker.recognize(canvas)).data;
      return screenshotChoices([original, enhanced]);
    } catch (error) {
      const items = screenshotChoices([original]);
      if (!items.length) throw error;
      return items;
    }
  } finally {canvas.width=canvas.height=1;}
}
