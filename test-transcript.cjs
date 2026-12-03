const { YoutubeTranscript } = require('youtube-transcript');
async function test() {
    try {
        const transcript = await YoutubeTranscript.fetchTranscript('K0pxo-dS9Hc');
        console.log("Got transcript:", transcript.length);
    } catch(e) {
        console.error(e.message);
    }
}
test();
