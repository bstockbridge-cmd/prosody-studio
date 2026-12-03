const { YoutubeTranscript } = require('youtube-transcript');

async function test() {
    try {
        const transcript = await YoutubeTranscript.fetchTranscript('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
        console.log("Success! Got", transcript.length, "items.");
    } catch (e) {
        console.error(e);
    }
}
test();
