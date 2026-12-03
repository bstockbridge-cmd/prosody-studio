import { getSubtitles } from 'youtube-captions-scraper';
async function test() {
    try {
        const captions = await getSubtitles({
            videoID: 'M7FIvfx5J10',
            lang: 'en'
        });
        console.log(captions.slice(0,3));
    } catch(e) {
        console.error(e);
    }
}
test();
