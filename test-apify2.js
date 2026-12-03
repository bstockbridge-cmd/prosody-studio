import { ApifyClient } from "apify-client";
async function test() {
    const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });
    const actors = await client.actors().list();
    console.log(actors.items.map(a => a.name + " (" + a.username + ")").filter(a => a.toLowerCase().includes("transcript") || a.toLowerCase().includes("caption") || a.toLowerCase().includes("youtube")).slice(0, 20));
}
test();
