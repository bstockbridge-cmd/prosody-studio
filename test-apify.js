import { ApifyClient } from "apify-client";
async function test() {
    const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });
    const actors = await client.actors().list();
    console.log(actors.items.map(a => a.name + " (" + a.username + ")").slice(0, 10));
}
test();
