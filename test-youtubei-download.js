import { Innertube, UniversalCache } from 'youtubei.js';
import fs from 'fs';

async function test() {
  const yt = await Innertube.create({ cache: new UniversalCache(false) });
  
  try {
    const info = await yt.getInfo('K0pxo-dS9Hc');
    const format = info.chooseFormat({ type: 'audio', quality: 'best' });
    console.log("Format URL:", format.decipher(yt.session.player));
  } catch (err) {
    console.error("Error:", err);
  }
}
test();
