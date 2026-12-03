import { YoutubeTranscript } from 'youtube-transcript';
async function test() {
    try {
        const transcript = await YoutubeTranscript.fetchTranscript('dQw4w9WgXcQ');
        console.log("Transcript:", transcript.slice(0, 3));
    } catch(e) {
        console.error(e);
    }
}
test();
