const ytdl = require('@distube/ytdl-core');
const fs = require('fs');

async function download() {
    try {
        console.log("Fetching info...");
        const info = await ytdl.getInfo("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
        console.log("Got info, downloading format...");
        const format = ytdl.chooseFormat(info.formats, { quality: 'highestaudio' });
        console.log("Format URL:", format.url);
    } catch(e) {
        console.error("Error:", e);
    }
}
download();
