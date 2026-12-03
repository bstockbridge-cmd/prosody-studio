import { ApifyClient } from "apify-client";
async function test() {
    try {
        const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });
        console.log("Calling epicscrapers...");
        const run = await client.actor("epicscrapers/youtube-audio-downloader").call({
            videoUrls: ["https://www.youtube.com/watch?v=K0pxo-dS9Hc"]
        });
        console.log("Run finished. Dataset ID:", run.defaultDatasetId);
        const { items } = await client.dataset(run.defaultDatasetId).listItems();
        console.log("Items:", items);
    } catch(e) {
        console.error(e);
    }
}
test();
