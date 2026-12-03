import ytdl from '@distube/ytdl-core';
async function test() {
    try {
        console.log("Getting info...");
        const info = await ytdl.getInfo("https://www.youtube.com/watch?v=K0pxo-dS9Hc");
        console.log("Success!", info.videoDetails.title);
        const format = ytdl.chooseFormat(info.formats, { quality: 'highestaudio' });
        console.log("URL:", format.url);
    } catch(e) { console.error(e.message) }
}
test();
