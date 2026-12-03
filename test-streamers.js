import { ApifyClient } from "apify-client";
async function test() {
    try {
        const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });
        const start = Date.now();
        const run = await client.actor("streamers/youtube-scraper").call({
            downloadSubs: false,
            maxResults: 1,
            startUrls: [{ url: "https://www.youtube.com/watch?v=K0pxo-dS9Hc" }]
        });
        console.log("Run finished in", Date.now() - start);
        const { items } = await client.dataset(run.defaultDatasetId).listItems();
        console.log("Items:", items[0]);
    } catch(e) {
        console.error(e);
    }
}
test();
