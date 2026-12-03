import play from 'play-dl';
async function test() {
    try {
        const stream = await play.stream('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
        console.log("Got stream:", stream.url);
    } catch(e) {
        console.error(e);
    }
}
test();
