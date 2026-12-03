import { Innertube, UniversalCache } from 'youtubei.js';

async function test() {
  const yt = await Innertube.create({ cache: new UniversalCache(false) });
  
  try {
    const info = await yt.getInfo('dQw4w9WgXcQ');
    console.log("Got info, fetching transcript...");
    const transcript = await info.getTranscript();
    console.log("Transcript fetched!");
    console.log("Transcript chunks:", transcript.transcript.content.body.initial_segments.slice(0, 5).map(s => s.snippet.text));
  } catch (err) {
    console.error("Error:", err);
  }
}
test();
